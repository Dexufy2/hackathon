import { config } from '../config/env.js';

// Settings other layers need, read here because only services may import config.

/** Limits on AI work: the cost cap per run, the app-wide AI budget, and how many AI calls run at once. */
export const runLimits = { costCapUsd: config.runCostCapUsd, spendLimitUsd: config.spendLimitUsd, aiConcurrency: config.aiConcurrency } as const;

/** Where the server listens and which web origin may call it. */
export const serverSettings = {
  webBundle: config.webBundle, serveWeb: config.serveWeb,
  port: config.apiPort, host: config.host, origins: config.origins, local: config.authMode === 'local',
} as const;
