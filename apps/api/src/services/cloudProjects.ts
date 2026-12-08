import { randomUUID } from 'node:crypto';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { fail, ok, type Project } from '@civic/core';
import { failFromError } from '../utils/errorParser.js';
import { db, item, key, partition, readObject, TableName, writeObject } from './awsStorage.js';
import type { ProjectRepository, ProjectSummary } from './projectStore.js';

const projectKey = (id: string) => `PROJECT#${id}`;
const missing = () => fail('This project no longer exists.', 'not_found');

async function projectBody(record: { body?: string; path?: string }) {
  if (record.body) return JSON.parse(record.body) as Project;
  if (!record.path) throw new Error('Missing project snapshot');
  return JSON.parse(await readObject(record.path)) as Project;
}

async function visibleProject(record: Parameters<typeof projectBody>[0]) {
  const project = await projectBody(record);
  if (project.runs.some((run) => run.status === 'running')) {
    const lock = await item(`LOCK#${project.id}`);
    for (const run of project.runs) {
      if (run.status === 'running' && (run.jobId !== lock?.id || !lock || lock.deadline < Date.now() / 1000)) {
        run.status = 'incomplete';
        run.stopReason = 'The worker stopped. Press Resume to start from the saved project.';
      }
    }
  }
  return project;
}

async function persist(project: Project, previous?: string) {
  const revision = randomUUID();
  const { id, name, createdAt, isExample } = project;
  const path = `projects/${id}/${revision}.json`;
  const body = JSON.stringify(project);
  const large = Buffer.byteLength(body) > 300_000;
  if (large) await writeObject(path, project);
  await db.send(new PutCommand({
    TableName,
    Item: {
      ...key(projectKey(id)), revision, ...(large ? { path } : { body }),
      ...(project.deletedAt ? { deletedAt: project.deletedAt } : { summary: { id, name, createdAt, isExample } }),
    },
    ConditionExpression: previous ? 'revision = :previous' : 'attribute_not_exists(pk)',
    ...(previous && { ExpressionAttributeValues: { ':previous': previous } }),
  }));
}

export const cloudProjects: ProjectRepository = {
  async loadProject(id) {
    try {
      const record = await item(projectKey(id));
      return record && !record.deletedAt ? ok(await visibleProject(record)) : missing();
    } catch (cause) { return failFromError(cause); }
  },
  async saveProject(project) {
    try {
      const record = await item(projectKey(project.id));
      if (record?.deletedAt) return missing();
      await persist(project, record?.revision);
      return ok(true);
    } catch (cause) { return failFromError(cause); }
  },
  async updateProject(id, change) {
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const record = await item(projectKey(id));
        if (!record || record.deletedAt) return missing();
        const updated = change(await visibleProject(record));
        if (updated.ok) await persist(updated.data, record.revision);
        return updated;
      } catch (cause) {
        if (!(cause instanceof Error && cause.name === 'ConditionalCheckFailedException')) return failFromError(cause);
      }
    }
    return fail('The project changed concurrently. Please retry.', 'conflict');
  },
  async listProjects() {
    try {
      const records = (await partition('PROJECT#', 'summary')).flatMap((r) => r.summary ? [r.summary as ProjectSummary] : []);
      return ok(records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (cause) { return failFromError(cause); }
  },
};
