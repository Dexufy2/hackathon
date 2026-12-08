import { readFileSync } from 'node:fs';
import {
  applyIssueOutcomes, compareVersions, computeImpactDelta, groupIssues, resolveIssueOutcomes, runJourney,
  runStatisticalMicrosimulation,
  type AmendmentDraft, type DataPack, type PolicyModel, type PolicyRule, type PolicyVersion, type Project, type RetestResult,
} from '@civic/core';

// The batch remediation loop of the SKAS 2026 example, as the e2e mock serves it with no AI: a fixed coordinated draft
// for the critical issues (clauses 3 and 7 add an appeal, clause 9 adds a phone line), and an approval that applies
// it as the next version and retests it with @civic/core's own replay, issue verdicts and 10,000-profile microsimulation
// on the committed data pack, exactly as the API's approval job does.

export const AMEND_JOB = 'job-e2e-amend';
export const APPROVE_JOB = 'job-e2e-approve';
const DATA_PACK = new URL('../apps/api/data/datapack-my.json', import.meta.url);
const AT = '2026-12-06T10:00:00.000Z';

const PROPOSED: Record<string, { text: string; rationale: string }> = {
  '3': {
    text: '3. Recipients are determined from Sumbangan Tunai Rahmah (STR) 2026 recipient data. Individuals who meet the SKAS criteria but are not listed may submit a written appeal to the Welfare Department of Sarawak within 30 days of the list being published.',
    rationale: 'Adds a written appeal for people who qualify but are missing from the STR list, while keeping STR data as the main source of recipients.',
  },
  '7': {
    text: '7. No new applications are opened for SKAS 2026. A person whose name is not listed may appeal as clause 3 sets out.',
    rationale: 'Keeps clause 7 consistent with the new appeal in clause 3, so the policy no longer says appeals are refused.',
  },
  '9': {
    text: 'To claim, the recipient must register and activate their SKAS claim through the S Pay Global app, in person at an authorised counter of the Welfare Department of Sarawak or a Talikhidmat Centre, or by calling the Talikhidmat phone line. No one may activate on the recipient\'s behalf.',
    rationale: 'Adds a phone line for people who can neither use the app nor reach a counter. Identity checks and the no-proxy rule stay as they are.',
  },
};

/** The draft the mock's amendment job saves: one amendment per clause, for the issues on clauses 3 and 9. */
export function buildDraft(project: Project, issueIds: string[]): AmendmentDraft {
  const base = project.versions.filter((version) => version.confirmedAt).at(-1)!;
  const asked = project.issues.filter((issue) => issueIds.includes(issue.id));
  const onClause = (clauseId: string) => asked.filter((issue) => issue.clauseId === clauseId).map((issue) => issue.id);
  const addresses: Record<string, string[]> = { '3': onClause('3'), '7': onClause('3'), '9': onClause('9') };
  const amendments = Object.entries(PROPOSED).flatMap(([clauseId, proposal]) => {
    const clause = base.model.clauses.find((candidate) => candidate.id === clauseId);
    const ids = addresses[clauseId] ?? [];
    return clause && ids.length > 0 ? [{ clauseId, originalText: clause.text, newText: proposal.text, addressesIssueIds: ids, rationale: proposal.rationale }] : [];
  });
  const addressed = new Set(amendments.flatMap((amendment) => amendment.addressesIssueIds));
  return {
    baseVersion: base.number, issueIds, amendments, intents: ['add_route'],
    unaddressedIssueIds: issueIds.filter((id) => !addressed.has(id)), at: AT,
  };
}

/** Reads an amended clause's rules the way the AI reader would: an appeal opens the list, a phone line is a channel. */
function rereadRule(rule: PolicyRule, text: string): PolicyRule {
  if (rule.kind === 'list_required' && /appeal/i.test(text) && !/no new applications or appeals/i.test(text)) return { ...rule, appealAvailable: true };
  if (rule.kind === 'step' && /phone/i.test(text) && !rule.channels.includes('phone')) return { ...rule, channels: [...rule.channels, 'phone'] };
  return rule;
}

/** Applies the approved wording to a copy of the base model, rereading only the edited clauses' rules. */
function amendModel(model: PolicyModel, edits: { clauseId: string; newText: string }[]): PolicyModel {
  const wording = new Map(edits.map((edit) => [edit.clauseId, edit.newText]));
  return {
    ...model,
    clauses: model.clauses.map((clause) => ({ ...clause, text: wording.get(clause.id) ?? clause.text })),
    rules: model.rules.map((rule) => {
      const text = wording.get(rule.clauseId);
      return text ? rereadRule(rule, text) : rule;
    }),
  };
}

/** Saves the approved amendments as the next confirmed version and retests it, as the API's approval job does. */
export function approveDraft(project: Project, edits: { clauseId: string; newText: string }[]): Project {
  const draft = project.amendmentDraft!;
  const base = project.versions.filter((version) => version.confirmedAt).at(-1)!;
  const baseline = project.versions.find((version) => version.confirmedAt)!;
  const amendments = edits.map((edit) => {
    const proposed = draft.amendments.find((amendment) => amendment.clauseId === edit.clauseId)!;
    return { clauseId: edit.clauseId, addressesIssueIds: proposed.addressesIssueIds, rationale: proposed.rationale, edited: edit.newText !== proposed.newText };
  });
  const next: PolicyVersion = {
    number: base.number + 1, model: amendModel(base.model, edits), editedClauseIds: edits.map((edit) => edit.clauseId),
    intent: draft.intents, confirmedAt: AT, amendments, ...(amendments.every((a) => !a.edited) ? { aiSuggested: true as const } : {}),
  };
  const before = project.suite.map((citizen) => runJourney(base.model, base.number, citizen));
  const after = project.suite.map((citizen) => runJourney(next.model, next.number, citizen));
  const compared = compareVersions({ before, after, intents: draft.intents });
  const regrouped = groupIssues({ journeys: after, model: next.model, version: next.number, previous: project.issues });
  const issueOutcomes = resolveIssueOutcomes({ issues: regrouped, previous: project.issues, result: compared, model: next.model });
  const pack = JSON.parse(readFileSync(DATA_PACK, 'utf8')) as DataPack;
  const states = project.population?.mode === 'public' ? project.population.states : [];
  const model = (version: PolicyVersion) => runStatisticalMicrosimulation({ model: version.model, dataPack: pack, states, seed: `${project.id}:microsim`, version: version.number })!;
  const [baselineImpact, beforeImpact, afterImpact] = [model(baseline), model(base), model(next)];
  const result: RetestResult = {
    ...compared, issueOutcomes,
    impactDelta: computeImpactDelta(beforeImpact, afterImpact, base.number, next.number),
    impacts: {
      baseline: { version: baseline.number, impact: baselineImpact },
      before: { version: base.number, impact: beforeImpact },
      after: { version: next.number, impact: afterImpact },
    },
  };
  const { amendmentDraft: _used, ...rest } = project;
  return {
    ...rest,
    versions: [...project.versions, next],
    issues: applyIssueOutcomes(regrouped, issueOutcomes, next.number),
    retests: [...project.retests, result],
    approvals: [...project.approvals, { at: AT, what: `Confirmed the reading of version ${next.number}` }],
  };
}

/** The approval job's events: one progress line per real stage, then done. */
export function approvalEvents(version: number): unknown[] {
  const stages: [string, string][] = [
    ['save', 'Saving the revised policy version.'], ['validate', `Checking the amended rules of version ${version}.`],
    ['replay', 'Replaying the original test citizens and synthetic population.'], ['issues', 'Checking the issues found before.'],
    ['regressions', 'Looking for new barriers and regressions.'], ['impact', 'Calculating the before-and-after impact.'],
  ];
  return [
    ...stages.map(([stage, message]) => ({ type: 'progress', message, data: { stage } })),
    { type: 'done', data: { version, needsAnswers: false } },
  ];
}
