import { userSpend } from '../../services/cloudSpend.js';
import { durable } from '../../services/durableJobs.js';
import { Hono } from 'hono';
import { runLimits } from '../../services/appSettings.js';
import { spentSoFar } from '../../services/spendLedger.js';

// Spend route: read-only, the app's estimated AI spend so far against its limit (CIVIC_SPEND_LIMIT_USD).

export const spendRoutes = new Hono();

spendRoutes.get('/', async (c) => {
  if (durable) return c.json(await userSpend());
  const spent = await spentSoFar();
  return spent.ok ? c.json({ spentUsd: spent.data, limitUsd: runLimits.spendLimitUsd }) : c.json({ error: spent.error }, 500);
});
