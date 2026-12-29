// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

/**
 * The API gateway answers `POST /api/graphql` without `Access-Control-Allow-Credentials`: the
 * token travels in the `Authorization` header alone. A GraphQL request that includes credentials
 * would be sent and answered, and the browser would still withhold the answer from the page. Only
 * the REST calls that need the cookie of user-service may include them.
 */
const projectRoot = path.resolve(__dirname, '..', '..', '..');

const REST_CALLERS_WITH_CREDENTIALS = [
  'src/modules/user/features/auth/repositories/rest-sign-out-repository.ts',
  'src/modules/user/features/auth/repositories/rest-social-sign-in-repository.ts',
  'src/modules/user/features/settings/repositories/rest-social-link-repository.ts',
];

const INCLUDES_CREDENTIALS = /['"`]include['"`]|\bwithCredentials\b/;

const sourceFiles = (directory: string): string[] =>
  fs.readdirSync(path.join(projectRoot, directory), { withFileTypes: true }).flatMap((entry) => {
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.[jt]sx?$/.test(entry.name) ? [file] : [];
  });

describe('credentials of cross-origin requests', () => {
  it('are included by the REST callers that need a cookie and by nothing else', () => {
    const including = sourceFiles('src').filter((file) =>
      INCLUDES_CREDENTIALS.test(fs.readFileSync(path.join(projectRoot, file), 'utf8'))
    );

    expect(including.sort()).toEqual(REST_CALLERS_WITH_CREDENTIALS);
  });

  it.each(["credentials: 'include'", 'credentials: "include"', '{ withCredentials: true }'])(
    'would find %s',
    (code) => {
      expect(INCLUDES_CREDENTIALS.test(code)).toBe(true);
    }
  );
});

describe('GraphQL address of the deployed site', () => {
  it.each(['prod', 'test'])('is the only path the gateway routes, in %s', (environment) => {
    const values = fs.readFileSync(
      path.join(projectRoot, `deploy/chart/values-${environment}.yaml`),
      'utf8'
    );
    const setting = (key: string): string | undefined =>
      new RegExp(`^ {2}${key}: (\\S+)$`, 'm').exec(values)?.[1];

    expect(setting('apiBaseUrl')).toMatch(/^https:\/\/api\.\w+\.com$/);
    expect(setting('graphqlUrl')).toBe(`${setting('apiBaseUrl')}/api/graphql`);
  });
});
