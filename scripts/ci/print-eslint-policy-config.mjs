// scripts/ci/print-eslint-policy-config.mjs
//
// Resolves the effective flat-config for a fixed set of representative source paths and
// prints one JSON blob to stdout. Consumed by tests/unit/config/eslint-policy.test.ts via a
// single child_process spawn (issue #165).
//
// WHY A CHILD PROCESS: jest.config.ts runs CJS Jest with no --experimental-vm-modules, and
// ESLint v9 loads the flat `eslint.config.mjs` via a native dynamic import() that fails inside
// Jest's vm context. Resolving the config in a plain `node` process here sidesteps that
// entirely; the test only parses this blob and asserts on it.
import { ESLint } from 'eslint';

// One representative real path per load-bearing override scope in eslint.config.mjs,
// including the hook EXEMPTION so a config edit that accidentally applies the no-static gate
// (issue #100) to hooks also goes red.
const SAMPLES = [
  'src/platform/lib/https-client/fetch-https-client.ts', // non-hook logic .ts — no-static gate (#100)
  'src/modules/user/features/auth/components/auth-switcher/index.tsx', // component
  'src/modules/user/types/user/sign-in-dto.ts', // type-only file — type-purity gate (#88)
  'src/modules/user/features/auth/stores/use-auth-state.ts', // hook — must stay EXEMPT from #100
  'tests/e2e/modules/back-to-main.spec.ts', // Playwright spec — test-liveness gates (#167, #118, #144)
  'src/routes/route-composer.tsx', // route shell carve-out — TB-1 route block (#332)
  'src/platform/lib/locale-formatter/locale-formatter-core.ts', // sanctioned Intl boundary (#155, #332)
  'src/platform/config/env/raw-env.ts', // process.env boundary (#112, #332)
  'src/modules/user/lib/apollo/apollo-link-factory.ts', // restricted-library adapter (#130, #332)
  'src/platform/hooks/use-page-title.ts',
  'src/platform/components/ui-button/index.tsx',
  'src/platform/components/ui-button/ui-button.stories.tsx',
  'src/platform/types/https-client/https-client.ts',
  'src/platform/features/session/stores/session-store.ts',
  'src/platform/features/session/utils/session-expiry-handler.ts',
  'src/platform/features/session/transformers/access-token-expiry-parser.ts',
];

const eslint = new ESLint({ cwd: process.cwd() });
const entries = await Promise.all(
  SAMPLES.map(async (file) => [file, await eslint.calculateConfigForFile(file)])
);
process.stdout.write(JSON.stringify(Object.fromEntries(entries)));
