// One ESLint config for the whole monorepo. It enforces the layer boundaries
// (coding-structure Law 1), sibling-feature isolation (Law 5) and a pure core.
// Zone paths are relative to the repo root; `except` paths are relative to `from`.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';

const CORE = './packages/core/src';
const API = './apps/api/src';
const WEB = './apps/web/src';

const API_FEATURES = ['projects', 'policy', 'population', 'testRuns', 'issues', 'revisions', 'reports', 'jobs', 'spend'];
const WEB_FEATURES = ['shell', 'home', 'prepare', 'population', 'testRun', 'issues', 'revisions', 'report', 'policyWorld'];

/** Builds one zone per feature folder so no feature can import a sibling feature. */
function featureZones(root, names) {
  return names.map((name) => ({
    target: `${root}/features/${name}`,
    from: `${root}/features`,
    except: [`./${name}`],
    message: 'A feature never imports a sibling feature. Move shared work into a service or @civic/core.',
  }));
}

const coreZones = [
  { target: `${CORE}/types`, from: `${CORE}/utils`, message: 'Core types depend on nothing.' },
];

const apiZones = [
  { target: `${API}/features`, from: [`${API}/config`], message: 'Only services read config.' },
  { target: `${API}/services`, from: [`${API}/features`], message: 'Services never import features.' },
  { target: `${API}/utils`, from: API, except: ['./utils'], message: 'Utils are pure helpers.' },
  { target: `${API}/config`, from: API, except: ['./config'], message: 'Config imports nothing.' },
  ...featureZones(API, API_FEATURES),
];

const webZones = [
  { target: `${WEB}/features`, from: [`${WEB}/navigation`, `${WEB}/config`] },
  { target: `${WEB}/hooks`, from: [`${WEB}/features`, `${WEB}/components`, `${WEB}/navigation`, `${WEB}/config`] },
  { target: `${WEB}/components`, from: [`${WEB}/features`, `${WEB}/services`, `${WEB}/hooks`, `${WEB}/navigation`, `${WEB}/config`] },
  { target: `${WEB}/services`, from: [`${WEB}/features`, `${WEB}/components`, `${WEB}/hooks`, `${WEB}/navigation`] },
  { target: `${WEB}/navigation`, from: WEB, except: ['./navigation', './features'] },
  { target: `${WEB}/utils`, from: WEB, except: ['./utils', './constants', './types'] },
  { target: `${WEB}/config`, from: WEB, except: ['./config'] },
  { target: `${WEB}/constants`, from: WEB, except: ['./constants'] },
  { target: `${WEB}/types`, from: WEB, except: ['./types'] },
  ...featureZones(WEB, WEB_FEATURES),
];

export default defineConfig([
  globalIgnores(['**/dist', '.aws-sam', 'infra/runtime', '**/node_modules', '**/coverage', 'apps/api/.data', '.superpowers', '.kiro', 'test-results', 'playwright-report']),

  // Every TypeScript and JavaScript file
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    plugins: { import: importPlugin },
    languageOptions: { globals: globals.node },
    settings: {
      'import/resolver': {
        typescript: {
          project: ['packages/core/tsconfig.json', 'apps/api/tsconfig.json', 'apps/web/tsconfig.app.json'],
          noWarnOnMultipleProjects: true,
        },
        node: true,
      },
    },
    rules: {
      'import/no-restricted-paths': ['error', { zones: [...coreZones, ...apiZones, ...webZones] }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },

  // @civic/core is pure: no Node built-ins, no AI SDK, no server, no UI
  {
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'import/no-nodejs-modules': 'error',
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['@aws-sdk/*', 'hono', 'hono/*', 'react', 'react-dom', 'react/*'], message: 'Core is pure TypeScript: no AI, no I/O, no UI.' }],
      }],
    },
  },

  // API: enter a feature through its index.ts only
  {
    files: ['apps/api/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['**/features/*/*', '!**/features/*/index.js'], message: 'Import a feature through its index.ts.' }],
      }],
    },
  },

  // Web: browser globals, React rules, layer aliases, feature doors
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@features/*/*'], message: 'Import a feature through its index.ts.' },
          { group: ['@/*'], message: 'Use a layer alias such as @components/ui/button or @utils/cn.' },
        ],
      }],
    },
  },

  // shadcn primitives export variants beside components
  {
    files: ['apps/web/src/components/ui/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
]);
