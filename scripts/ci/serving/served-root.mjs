/**
 * Turns a production bundle into the image root of the cluster image (issue #417): the served
 * files, their compressed copies, /version.json, the retention manifest beside the root and the
 * server configuration. Every input is an argument, and bad input throws.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

import { parseManifest, planRetention } from './retention.mjs';
import { buildServingConfig } from './serving-config.mjs';

const RUNTIME_CONFIG = '/runtime-config.js';
const SHELL = '/index.html';
const STATIC_PREFIX = '/static/';
const COPIES = ['.br', '.gz'];
const COMPRESSIBLE = new Set(['.css', '.html', '.js', '.json', '.svg', '.txt', '.webmanifest']);
const COMMIT = /^[0-9a-f]{40}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
/** The block of public/index.html; an HTML minifier may drop the quotes. */
const CONFIG_BLOCK = /<script\b(?=[^>]*\bid="?app-runtime-config\b)/;

const isCopy = (file) => COPIES.includes(path.posix.extname(file));

/** Every file below `dir` as a sorted path from it. Links and devices are refused. */
export function listFiles(dir) {
  const walk = (relative) =>
    fs.readdirSync(path.join(dir, relative), { withFileTypes: true }).flatMap((entry) => {
      const child = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) return walk(child);
      if (entry.isFile()) return [child];
      throw new Error(`served-root: ${child} is neither a file nor a directory`);
    });

  return walk('/').sort();
}

function writeFile(root, file, contents) {
  const target = path.join(root, file);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
}

function assertServable(files) {
  const refused = files.find(
    (file) => file.endsWith('.map') || isCopy(file) || path.posix.basename(file).startsWith('.')
  );

  if (refused !== undefined) throw new Error(`served-root: ${refused} must not be in the bundle`);
  for (const required of [SHELL, RUNTIME_CONFIG]) {
    if (!files.includes(required)) throw new Error(`served-root: the bundle has no ${required}`);
  }
}

/** Marks the block so that the app refuses to start without the settings of the environment. */
export function requireRuntimeConfig(html, keys) {
  if (html.split(CONFIG_BLOCK).length !== 2) {
    throw new Error('served-root: index.html must hold exactly one #app-runtime-config block');
  }
  if (!html.includes(`src="${RUNTIME_CONFIG}"`)) {
    throw new Error(`served-root: index.html does not load ${RUNTIME_CONFIG}`);
  }

  return html.replace(CONFIG_BLOCK, (tag) => `${tag} data-required="${keys.join(' ')}"`);
}

export function compress(contents) {
  return {
    '.br': brotliCompressSync(contents, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
        [constants.BROTLI_PARAM_SIZE_HINT]: contents.length,
      },
    }),
    '.gz': gzipSync(contents, { level: constants.Z_BEST_COMPRESSION }),
  };
}

function writeCopies(root, file) {
  if (!COMPRESSIBLE.has(path.posix.extname(file))) return;

  const contents = fs.readFileSync(path.join(root, file));
  for (const [suffix, copy] of Object.entries(compress(contents))) {
    if (copy.length < contents.length) writeFile(root, `${file}${suffix}`, copy);
  }
}

function releaseOf(commit, shell) {
  if (COMMIT.test(commit)) return commit;
  if (commit !== 'unknown') {
    throw new Error('COMMIT_SHA must be "unknown" or a 40-character lowercase commit SHA');
  }

  return `unknown-${createHash('sha256').update(shell).digest('hex').slice(0, 16)}`;
}

/** Fails closed: a predecessor that cannot be read would silently drop the files of open pages. */
function readPredecessor(dir, digest) {
  const manifest = path.join(dir, 'srv/crm/retention-manifest.json');
  const supplied = fs.existsSync(dir) && fs.readdirSync(dir).length > 0;

  if (!supplied && digest === '') return { entries: [], site: null };
  if (!supplied) throw new Error('PREDECESSOR_DIGEST is set, but no predecessor image is supplied');
  if (!DIGEST.test(digest)) {
    throw new Error('PREDECESSOR_DIGEST must be the sha256 digest of the predecessor image');
  }
  if (!fs.existsSync(manifest)) throw new Error('the predecessor image has no retention manifest');

  return {
    entries: parseManifest(JSON.parse(fs.readFileSync(manifest, 'utf8'))),
    site: path.join(dir, 'srv/crm/site'),
  };
}

/**
 * The bytes of a file that the predecessor lists. One handle serves the check and the read, so the
 * file cannot change between them. A link is not followed, and a pipe does not block the build.
 */
function readRetained(from, file) {
  const problem = `the predecessor image lists ${file}, but does not hold it`;
  const { O_NOFOLLOW, O_NONBLOCK, O_RDONLY } = fs.constants;
  let handle;

  try {
    handle = fs.openSync(path.join(from, file), O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  } catch (cause) {
    throw new Error(problem, { cause });
  }

  try {
    if (!fs.fstatSync(handle).isFile()) throw new Error(problem);

    return fs.readFileSync(handle);
  } finally {
    fs.closeSync(handle);
  }
}

function copyRetained(entries, from, root) {
  for (const file of new Set(entries.flatMap(({ chunkIndex }) => chunkIndex))) {
    if (!fs.existsSync(path.join(root, file))) writeFile(root, file, readRetained(from, file));
  }
}

// A lost release cannot be brought back from this predecessor, so the build says it and goes on.
function servingWarnings({ entries }, servingRelease) {
  if (servingRelease === '' || entries.some(({ release }) => release === servingRelease)) return [];

  return [
    `prod serves ${servingRelease}, whose files the predecessor image does not hold: an open page ` +
      'of that release can miss a script once this image serves',
  ];
}

// The server runs as another user than the build, so nothing may depend on the umask or a checkout.
function makeReadable(dir) {
  fs.chmodSync(dir, 0o755);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) makeReadable(child);
    else fs.chmodSync(child, 0o644);
  }
}

/**
 * @param {object} input
 * @param {string} input.dist the production bundle, without source maps
 * @param {string} input.predecessor file system of the previous image, or an empty directory
 * @param {string} input.output directory that becomes /srv/crm
 * @param {string} input.serverConfig path of the server configuration to write
 * @param {object} input.policy config/serving-policy.json
 * @param {object} input.headers config/security-headers.json
 * @param {string} input.version version of package.json
 * @param {string} input.commit COMMIT_SHA
 * @param {string} input.date ISO-8601 instant of the build
 * @param {string} input.predecessorDigest
 * @param {boolean} input.predecessorAborted
 * @param {string} input.servingRelease
 */
export function buildServedRoot(input) {
  const { dist, output, policy } = input;
  const site = path.join(output, 'site');
  const bundle = listFiles(dist);

  assertServable(bundle);
  if (fs.existsSync(output)) throw new Error(`served-root: ${output} exists already`);

  const shell = requireRuntimeConfig(
    fs.readFileSync(path.join(dist, SHELL), 'utf8'),
    policy.requiredRuntimeConfig
  );
  const { entries, site: previousSite } = readPredecessor(
    input.predecessor,
    input.predecessorDigest
  );
  const { manifest, expired } = planRetention({
    current: {
      release: releaseOf(input.commit, shell),
      releaseDate: input.date,
      chunkIndex: bundle.filter((file) => file.startsWith(STATIC_PREFIX)),
    },
    previous: entries,
    predecessorDigest: input.predecessorDigest || null,
    aborted: input.predecessorAborted,
    servingRelease: input.servingRelease || null,
    now: input.date,
  });

  for (const file of bundle.filter((name) => name !== RUNTIME_CONFIG && name !== SHELL)) {
    writeFile(site, file, fs.readFileSync(path.join(dist, file)));
  }
  writeFile(site, SHELL, shell);
  const version = { version: input.version, commit: input.commit, builtAt: input.date };
  writeFile(site, '/version.json', `${JSON.stringify(version)}\n`);
  copyRetained(manifest.entries.slice(0, -1), previousSite, site);

  const files = listFiles(site);
  files.forEach((file) => writeCopies(site, file));
  writeFile(output, 'retention-manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
  makeReadable(output);
  writeFile(
    path.dirname(input.serverConfig),
    path.basename(input.serverConfig),
    buildServingConfig({ policy, headers: input.headers, files })
  );
  makeReadable(path.dirname(input.serverConfig));

  return {
    files,
    expired,
    retained: manifest.entries.length - 1,
    warnings: servingWarnings(manifest, input.servingRelease),
  };
}
