#!/usr/bin/env node
/**
 * The `served-root` stage of the Dockerfile (issue #417). The Dockerfile ARGs arrive as environment
 * variables; the directories are fixed, because this runs only inside that build.
 */

import fs from 'node:fs';
import { createRequire } from 'node:module';

import { buildServedRoot } from './served-root.mjs';

const { loadPolicy } = createRequire(import.meta.url)('../../security-headers.js');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const { env } = process;

try {
  const { files, retained, expired, warnings } = buildServedRoot({
    dist: 'dist',
    predecessor: '/predecessor',
    output: '/srv/crm',
    serverConfig: '/etc/static-web-server/static-web-server.toml',
    policy: readJson('config/serving-policy.json'),
    headers: loadPolicy(),
    version: readJson('package.json').version,
    commit: env.COMMIT_SHA || 'unknown',
    date: env.SOURCE_DATE || new Date().toISOString(),
    predecessorDigest: env.PREDECESSOR_DIGEST ?? '',
    predecessorAborted: env.PREDECESSOR_ABORTED === '1',
    servingRelease: env.SERVING_RELEASE ?? '',
  });

  console.log(
    `served root ready: ${files.length} files, ${retained} earlier release(s) kept, ` +
      `expired: ${expired.join(', ') || 'none'}`
  );
  for (const warning of warnings) console.warn(`::warning::${warning}`);
} catch (error) {
  console.error(`build-served-root: ${error.message}`);
  process.exit(1);
}
