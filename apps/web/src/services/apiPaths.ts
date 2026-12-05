// API paths for the feature services. Every id is URL-encoded, so a stray character in one can't change the route.

/** Builds a project path such as projectPath('p1', 'issues', 'CZ-001') → '/api/projects/p1/issues/CZ-001'. */
export function projectPath(projectId: string, ...parts: (string | number)[]): string {
  return ['/api/projects', projectId, ...parts].map((part, index) => (index === 0 ? part : encodeURIComponent(part))).join('/');
}
