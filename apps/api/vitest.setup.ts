import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';

// Runs before each test file. config reads CIVIC_DATA_DIR on first import, so pointing it at a fresh temp folder here
// means no test, not even one that only fakes a Bedrock reply and so records its spend, writes into apps/api/.data.
// A test that stubs CIVIC_DATA_DIR itself still wins.
const dataDir = mkdtempSync(join(tmpdir(), 'civic-test-'));
process.env.CIVIC_DATA_DIR = dataDir;

afterAll(() => rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 }));
