/** The files of a deployed site: those that the shell names, and missing ones. */
import { randomBytes } from 'node:crypto';

import {
  cacheControl,
  contentType,
  header,
  isEmptyWith,
  looksLikeHtml,
  maxAge,
  problemsOf,
  statusOf,
} from './http.mjs';

const YEAR = 31536000;
const MIME = [
  [/\.m?js$/, /(java|ecma)script/i],
  [/\.css$/, /text\/css/i],
  [/\.json$|\.webmanifest$/, /json/i],
  [/\.svg$/, /image\/svg\+xml/i],
  [/\.png$/, /image\/png/i],
  [/\.ico$/, /image\/(x-icon|vnd\.microsoft\.icon)/i],
  [/\.woff2$/, /woff2/i],
];

const fromCloudflareCache = (response) =>
  /HIT|STALE|UPDATING/i.test(header(response, 'cf-cache-status'));

const isImmutable = (response) =>
  /immutable/i.test(cacheControl(response)) && maxAge(response) >= YEAR;

function hasTypeOf(file, response) {
  const expected = MIME.find(([pattern]) => pattern.test(file))?.[1];

  return !expected || expected.test(contentType(response));
}

const fileProblems = (file, response, head, direct) =>
  problemsOf([
    [response.status !== 200, `expected 200, got ${statusOf(response)}`],
    [isEmptyWith(response, 200), 'empty body'],
    [looksLikeHtml(response), 'the answer is HTML (the fallback shell, not the file)'],
    [!hasTypeOf(file, response), `type "${contentType(response)}"`],
    [
      !direct && header(response, 'x-content-type-options').toLowerCase() !== 'nosniff',
      'no x-content-type-options: nosniff',
    ],
    [
      file.startsWith('/static/') && !isImmutable(response),
      `cache-control "${cacheControl(response)}" is not immutable for a year`,
    ],
    [
      !isEmptyWith(head, response.status),
      `HEAD answers ${statusOf(head)} with ${head.body.length} bytes`,
    ],
  ]);

/** Every script, style and icon that a shell names. The runtime config has its own check. */
export async function checkFiles({ request, report, options }, files) {
  for (const file of files.filter((name) => name !== '/runtime-config.js')) {
    const response = await request('GET', file);
    const head = await request('HEAD', file);
    const problems = fileProblems(file, response, head, options.direct);

    report.expect(problems.length === 0, `${file} answers`, `${file}: ${problems.join('; ')}`);
  }
}

/**
 * The files of the release before. Cloudflare may still hold a copy of one that the image has lost.
 * The query is new in every request, so no copy matches it and the site itself has to answer.
 */
export async function checkRetainedFiles({ request, report, options }, files) {
  for (const file of files) {
    const fresh = () => `${file}?retained=${randomBytes(6).toString('hex')}`;
    const response = await request('GET', fresh);
    const head = await request('HEAD', fresh);
    const problems = [
      ...fileProblems(file, response, head, options.direct),
      ...problemsOf([
        [
          [response, head].some(fromCloudflareCache),
          'the answer came from the Cloudflare cache, not the site',
        ],
      ]),
    ];

    report.expect(
      problems.length === 0,
      `${file} of the previous release answers`,
      `${file} of the previous release: ${problems.join('; ')}`
    );
  }
}

const mayBeStored = (response) =>
  [
    !/no-store|no-cache|max-age=0/i.test(cacheControl(response)),
    /immutable|public/i.test(cacheControl(response)),
    maxAge(response) > 0,
  ].some(Boolean);

const missingProblems = (response, label) =>
  problemsOf([
    [response.status !== 404, `${label} answer is ${statusOf(response)}, not 404`],
    [looksLikeHtml(response) && response.status === 200, `${label} answer is the shell`],
    [
      mayBeStored(response),
      `${label} answer has cache-control "${cacheControl(response)}", which may be stored`,
    ],
    [fromCloudflareCache(response), `${label} answer came from the Cloudflare cache`],
  ]);

/** A missing file must be a 404 that nobody keeps, so it is asked twice. */
export async function checkMissingFiles({ request, report }) {
  const token = randomBytes(6).toString('hex');

  for (const type of ['js', 'css']) {
    const path = `/static/${type}/missing-${token}.${type}`;
    const label = `/static/${type}/missing-<random>.${type}`;
    const problems = [
      ...missingProblems(await request('GET', path), 'first'),
      ...missingProblems(await request('GET', path), 'second'),
    ];
    const head = await request('HEAD', path);

    problems.push(
      ...problemsOf([[head.status !== 404, `HEAD answers ${statusOf(head)}, not 404`]])
    );
    report.expect(
      problems.length === 0,
      `${label} is a 404 that is not cached`,
      `${label}: ${problems.join('; ')}`
    );
  }
}
