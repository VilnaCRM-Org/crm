/** Requests to a deployed site, and what one answer says. */

const ATTEMPTS = 3;

/**
 * Sends GET and HEAD only: any other method is a bug of the check and stops it. A path that is a
 * function is called for each attempt, so a retry can ask another address.
 */
export function client({ origin, timeout }) {
  const send = async (method, path, headers) => {
    const response = await fetch(`${origin}${path}`, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
      headers: { 'user-agent': 'crm-deployed-site-check', accept: '*/*', ...headers },
    });
    const body = Buffer.from(await response.arrayBuffer());

    return { status: response.status, headers: response.headers, body };
  };

  return async function request(method, path, headers = {}) {
    if (method !== 'GET' && method !== 'HEAD') throw new Error(`refusing to send ${method}`);

    let lastError;

    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      try {
        return await send(method, typeof path === 'function' ? path() : path, headers);
      } catch (error) {
        lastError = error;
        await new Promise((done) => setTimeout(done, 500 * attempt));
      }
    }

    return {
      status: 0,
      headers: new Headers(),
      body: Buffer.alloc(0),
      error: String(lastError?.cause ?? lastError),
    };
  };
}

export const header = (response, name) => response.headers.get(name) ?? '';
export const cacheControl = (response) => header(response, 'cache-control');
export const contentType = (response) => header(response, 'content-type');
/** The status, or the error when no answer came. */
export const statusOf = (response) => response.status || response.error;
/**
 * Whether Cloudflare refused the request itself: a 403 or 429 with a `cf-ray` and without the
 * `cf-cache-status` that it sets on what the site answered, or any answer with `cf-mitigated`.
 */
export const refusedByCloudflare = (response) =>
  header(response, 'cf-mitigated') !== '' ||
  ([403, 429].includes(response.status) &&
    header(response, 'cf-ray') !== '' &&
    header(response, 'cf-cache-status') === '');
export const text = (response) => response.body.toString('utf8');
export const looksLikeHtml = (response) =>
  /text\/html/i.test(contentType(response)) ||
  /^\s*(<!doctype html|<html)/i.test(response.body.subarray(0, 200).toString('utf8'));
export const maxAge = (response) =>
  Number(/max-age=(\d+)/i.exec(cacheControl(response))?.[1] ?? NaN);
/** The HEAD answer has this status and no body. */
export const isEmptyWith = (head, status) => head.status === status && head.body.length === 0;

/** The messages of the pairs `[is a problem, message]` whose first part is true. */
export const problemsOf = (pairs) =>
  pairs.filter(([isProblem]) => isProblem).map(([, message]) => message);
