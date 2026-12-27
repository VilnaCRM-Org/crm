/** The files of the release that another site still serves, asked from the site under test. */
import { checkFiles } from './files.mjs';
import { referencedFiles } from './html.mjs';
import { client, statusOf, text } from './http.mjs';
import { commitOf, versionProblem } from './version.mjs';

const isStatic = (file) => file.startsWith('/static/');

/**
 * A page of the previous release that is still open asks the new release for its files, so the image
 * must hold them. Only the files that the shell names are asked: the names of the lazy chunks are in
 * the retention manifest, which is not served, and the image build stops when one of them is missing.
 */
export async function checkPreviousFiles(site, commit) {
  const { options, report } = site;

  if (!options.previous) return;

  const request = client({ ...options, origin: options.previous });
  const version = await request('GET', '/version.json');
  const problem = versionProblem(version);

  if (problem || commitOf(version) === commit) {
    report.fail(
      `the previous release at ${options.previous}: ${problem ?? 'it serves the same commit, so nothing can be compared'}`
    );

    return;
  }

  const shell = await request('GET', '/');
  const files = referencedFiles(text(shell), options.previous).filter(isStatic);

  if (shell.status !== 200 || files.length === 0) {
    report.fail(
      `the previous release at ${options.previous}: / answers ${statusOf(shell)} and names ${files.length} file(s) under /static/`
    );

    return;
  }

  await checkFiles(site, files, ' of the previous release');
}
