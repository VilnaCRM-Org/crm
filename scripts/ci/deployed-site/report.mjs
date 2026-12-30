/** The output and the exit code of scripts/ci/check-deployed-site.mjs. */

const PASSED = 0;
const FAILED = 1;
const VOID = 3;

/**
 * One line of output for one message. The messages quote the site. A line that starts with `::` is a
 * command for the runner of GitHub Actions, and so is the older `##[` at any place of a line, so a
 * line break is printed as an escape and `##[` is taken apart. A NUL is an escape too: Bash drops it,
 * which would join `#`, NUL and `#[` to a command again.
 */
export const oneLine = (message) =>
  String(message)
    .replaceAll('\0', '\\0')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/##\[/g, '# #[');

export function createReport(writeLine, verdict = 'do not serve this release') {
  const write = (message) => writeLine(oneLine(message));
  let failures = 0;

  const ok = (message) => write(`ok   ${message}`);
  const fail = (message) => {
    failures += 1;
    write(`FAIL ${message}`);
  };

  return {
    ok,
    fail,
    expect: (condition, passed, problem) => (condition ? ok(passed) : fail(problem)),
    /** Two versions answered: neither a pass nor a failure of the site. */
    endVoid(reason) {
      write(`VOID ${reason}.`);
      write(
        '     The public host sends each request to either version while a canary runs, so this run proves nothing.'
      );
      write(
        '     Run it again when the rollout has ended, or against the canary Service with --direct.'
      );

      return VOID;
    },
    /** Passes only with a summary: a run that stopped early without a failure proves nothing. */
    end(summary) {
      if (failures === 0 && !summary) fail('the run ended before every check was done');
      if (failures > 0) {
        write(`${failures} problem(s): ${verdict}`);

        return FAILED;
      }

      write(`PASS ${summary}`);

      return PASSED;
    },
  };
}
