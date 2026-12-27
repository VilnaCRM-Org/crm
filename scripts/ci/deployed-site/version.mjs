/** Which commit a deployed site serves, from several answers of /version.json. */
import { cacheControl, contentType, header, refusedByCloudflare, statusOf, text } from './http.mjs';

const short = (commit) => commit.slice(0, 12);

function fieldOf(response, name) {
  try {
    return JSON.parse(text(response))[name];
  } catch {
    return undefined;
  }
}

export const commitOf = (response) => fieldOf(response, 'commit');
/** The SHA-256 of the app shell in the image, or undefined for an image without the field. */
export const indexHashOf = (response) => fieldOf(response, 'indexSha256');

/** One commit, and not an answer that Cloudflare kept. */
const isSound = (response, commit) =>
  [
    response.status === 200,
    /json/i.test(contentType(response)),
    /no-store/i.test(cacheControl(response)),
    !/HIT/i.test(header(response, 'cf-cache-status')),
    /^[0-9a-f]{40}$/.test(commit ?? ''),
  ].every(Boolean);

/** What is wrong with one answer of /version.json, or undefined. */
export const versionProblem = (response) => {
  if (isSound(response, commitOf(response))) return undefined;

  return refusedByCloudflare(response) ? refusal(response) : unsound(response);
};

/** Its first words name no path: the issue of check-prod-site.sh then changes when the reason does. */
const refusal = (response) =>
  `Cloudflare refused this check: ${response.status} to /version.json, ` +
  `cf-mitigated "${header(response, 'cf-mitigated')}" cf-ray "${header(response, 'cf-ray')}". ` +
  'So it cannot tell whether the site is up.';

const unsound = (response) =>
  `/version.json: expected 200, JSON with a 40-character commit and no-store, got ${statusOf(response)} ` +
  `cache-control "${cacheControl(response)}" cf-cache-status "${header(response, 'cf-cache-status')}"`;

/**
 * The commits of `count` answers, or null when one of them is bad. The first bad one is reported, but
 * a refusal only when nothing else is bad: it must not hide a failure of the site.
 */
async function sample({ request, report, options }, count = options.samples) {
  const commits = new Set();
  let bad;

  for (let index = 0; index < count; index += 1) {
    const response = await request('GET', '/version.json');
    const commit = commitOf(response);

    if (isSound(response, commit)) commits.add(commit);
    else if (!bad || (refusedByCloudflare(bad) && !refusedByCloudflare(response))) bad = response;
  }

  if (!bad) return commits;

  report.fail(refusedByCloudflare(bad) ? refusal(bad) : unsound(bad));

  return null;
}

/**
 * A given commit that did not answer may still be the canary at a small weight. Ask more often before
 * calling it a wrong release: if it answers now, two versions are serving and the run is void.
 */
async function sampleForCanary(site, commits) {
  const { commit, samples } = site.options;

  if (!commit || commits.size > 1 || commits.has(commit)) return commits;

  const more = await sample(site, Math.max(30, samples * 3));

  return more && new Set([...commits, ...more]);
}

/** `{ commit }` when the site serves one version, the expected one; `{ rollout }` for two; else `{}`. */
export async function servedCommit(site) {
  const { report, options } = site;
  const first = await sample(site);

  if (!first) return {};
  report.ok(`/version.json answered ${options.samples} times with no-store`);

  const commits = await sampleForCanary(site, first);

  if (!commits) return {};
  if (commits.size > 1) {
    return { rollout: `two commits answered (${[...commits].join(', ')}): a rollout is running` };
  }

  const [commit] = commits;

  if (options.commit && commit !== options.commit) {
    report.fail(
      `/version.json names ${commit}, expected ${options.commit}. If a canary of that commit is running, ask again when the rollout ends or use --direct.`
    );

    return {};
  }
  report.ok(
    options.commit
      ? `/version.json names the expected commit ${short(commit)}`
      : `/version.json names ${short(commit)} (no commit given to compare)`
  );

  return { commit };
}

/** The result stands only if the same version answered in between and at the end: why it does not, or nothing. */
export async function changedVersion(site, commit) {
  const last = await sample(site);

  if (!last) return undefined;

  const commits = new Set([...site.seen, ...last]);

  if (commits.size === 1 && commits.has(commit)) {
    site.report.ok('the same commit answered at the end of the run');

    return undefined;
  }

  return `the version changed during the run (${short(commit)} then ${[...commits].map(short).join(', ')})`;
}
