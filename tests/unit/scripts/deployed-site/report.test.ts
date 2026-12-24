/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */
import { createReport } from '@scripts/ci/deployed-site/report.mjs';

const run = (check: (report: ReturnType<typeof createReport>) => number): [number, string[]] => {
  const lines: string[] = [];
  const code = check(createReport((line: string) => void lines.push(line)));

  return [code, lines];
};

describe('the report of the site check', () => {
  it('passes with a summary', () => {
    expect(run((report) => report.end('all checks'))).toEqual([0, ['PASS all checks']]);
  });

  it('fails when a check failed', () => {
    expect(
      run((report) => {
        report.fail('/: no answer');
        return report.end('all checks');
      })
    ).toEqual([1, ['FAIL /: no answer', '1 problem(s): do not serve this release']]);
  });

  it('fails without a summary, even when no check failed', () => {
    expect(run((report) => report.end())).toEqual([
      1,
      ['FAIL the run ended before every check was done', '1 problem(s): do not serve this release'],
    ]);
  });
});
