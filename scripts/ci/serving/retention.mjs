/**
 * Which hashed files of earlier releases stay in the next cluster image (issue #417).
 *
 * A page that was opened before a release still loads its lazy chunks afterwards, so the image keeps
 * them. The rules and the manifest format are those of the website image:
 *  - the window counts from the END OF SERVICE of a release, never from its release date;
 *  - no build knows that end. The first build on a predecessor sees that every release before the
 *    predecessor was replaced, and records its own time plus ROLLOUT_MARGIN_DAYS. The predecessor
 *    still serves, so it has no end and does not expire;
 *  - the two previous releases that served last are always kept. A release that was aborted before
 *    any user reached it does not count as one of them;
 *  - the release that production serves (`servingRelease`) is kept in addition to those two, when it
 *    is known and the predecessor still holds it.
 */

/**
 * @typedef {object} ReleaseEntry
 * @property {string} release
 * @property {string} releaseDate
 * @property {string | null} endOfService
 * @property {boolean} abortedBeforeUserWeight
 * @property {string[]} chunkIndex
 */

export const MANIFEST_SCHEMA = 1;
export const WINDOW_DAYS = 14;
export const MIN_PREVIOUS = 2;
export const ROLLOUT_MARGIN_DAYS = 7;

const DAY_MS = 86_400_000;
const HASHED_FILE = /^\/static(?!.*\/\.)\/[A-Za-z0-9._~@/-]+$/;

const isObject = (value) =>
  value !== null && typeof value === 'object' && Array.isArray(value) === false;

function instant(value, label) {
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;

  if (Number.isNaN(parsed)) throw new Error(`${label} is not a date: ${JSON.stringify(value)}`);

  return parsed;
}

function parseEntry(entry, label) {
  if (!isObject(entry)) throw new Error(`${label} must be an object`);
  if (typeof entry.release !== 'string' || entry.release === '') {
    throw new Error(`${label}.release must be a non-empty string`);
  }
  instant(entry.releaseDate, `${label}.releaseDate`);
  if (entry.endOfService !== null) instant(entry.endOfService, `${label}.endOfService`);
  if (typeof entry.abortedBeforeUserWeight !== 'boolean') {
    throw new Error(`${label}.abortedBeforeUserWeight must be a boolean`);
  }
  const files = entry.chunkIndex;
  if (!Array.isArray(files) || files.some((path) => !HASHED_FILE.test(path))) {
    throw new Error(`${label}.chunkIndex must list paths below /static/`);
  }

  return {
    release: entry.release,
    releaseDate: entry.releaseDate,
    endOfService: entry.endOfService,
    abortedBeforeUserWeight: entry.abortedBeforeUserWeight,
    chunkIndex: [...new Set(files)].sort(),
  };
}

/**
 * Checks a manifest that was read from an image and returns its entries, oldest first.
 *
 * @returns {ReleaseEntry[]}
 */
export function parseManifest(manifest) {
  if (!isObject(manifest) || manifest.schema !== MANIFEST_SCHEMA) {
    throw new Error(`the retention manifest must have schema ${MANIFEST_SCHEMA}`);
  }
  if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) {
    throw new Error('the retention manifest has no entries');
  }
  const entries = manifest.entries.map((entry, i) => parseEntry(entry, `entries[${i}]`));

  if (new Set(entries.map(({ release }) => release)).size !== entries.length) {
    throw new Error('the retention manifest holds a release twice');
  }

  return entries;
}

function closeReplaced(entries, aborted, nowMs) {
  const predecessor = entries.at(-1);

  if (aborted && predecessor?.endOfService !== null) {
    throw new Error('the predecessor manifest has no open entry to mark as aborted');
  }
  const endOfService = new Date(nowMs + ROLLOUT_MARGIN_DAYS * DAY_MS).toISOString();

  return entries.map((entry) => {
    if (entry === predecessor) {
      return { ...entry, abortedBeforeUserWeight: entry.abortedBeforeUserWeight || aborted };
    }

    return entry.endOfService === null ? { ...entry, endOfService } : entry;
  });
}

// An entry without an end still serves, so it ranks as the most recent one.
const endOf = (entry) =>
  entry.endOfService === null ? Number.MAX_SAFE_INTEGER : Date.parse(entry.endOfService);

function mostRecent(entries) {
  return entries
    .filter((entry) => !entry.abortedBeforeUserWeight)
    .sort((a, b) => endOf(b) - endOf(a) || Date.parse(b.releaseDate) - Date.parse(a.releaseDate))
    .slice(0, MIN_PREVIOUS);
}

/**
 * Plans one build: the manifest of the new image and the releases that left it. The files to copy
 * from the predecessor are the `chunkIndex` of every entry but the last.
 *
 * @param {object} input
 * @param {{ release: string, releaseDate: string, chunkIndex: string[] }} input.current
 * @param {ReleaseEntry[]} [input.previous] entries of the predecessor, oldest first
 * @param {string | null} [input.predecessorDigest]
 * @param {boolean} [input.aborted] the predecessor never reached a user
 * @param {string | null} [input.servingRelease]
 * @param {string} input.now
 */
export function planRetention({
  current,
  previous = [],
  predecessorDigest = null,
  aborted = false,
  servingRelease = null,
  now,
}) {
  const nowMs = instant(now, 'now');
  const entry = parseEntry(
    { ...current, endOfService: null, abortedBeforeUserWeight: false },
    'current'
  );

  if (previous.some(({ release }) => release === entry.release)) {
    throw new Error(`release ${entry.release} is already in the predecessor`);
  }

  const closed = closeReplaced(previous, aborted, nowMs);
  const guaranteed = new Set(mostRecent(closed));
  const isKept = (old) =>
    guaranteed.has(old) ||
    old.release === servingRelease ||
    nowMs - endOf(old) <= WINDOW_DAYS * DAY_MS;
  // Reopened after the ranking, so the served release never takes the place of one of the two.
  const kept = closed
    .filter(isKept)
    .map((old) => (old.release === servingRelease ? { ...old, endOfService: null } : old));

  return {
    manifest: { schema: MANIFEST_SCHEMA, predecessorDigest, entries: [...kept, entry] },
    expired: closed.filter((old) => !isKept(old)).map(({ release }) => release),
  };
}
