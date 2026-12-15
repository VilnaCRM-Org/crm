import fs from 'node:fs';
import path from 'node:path';

import BOUND_PATHS from '../unit/tooling/platform-bound-paths.json';

type BoundTest = keyof typeof BOUND_PATHS;

const SPLIT_LITERAL = /'\s*\+\s*'/g;

export default class PlatformBoundPathGuard {
  constructor(private readonly root: string) {}

  public unreadable(paths: readonly string[]): string[] {
    return paths.filter((file) => {
      const absolute = path.join(this.root, file);
      return !fs.existsSync(absolute) || fs.readFileSync(absolute, 'utf8').trim() === '';
    });
  }

  public verify(test: BoundTest): void {
    const paths = BOUND_PATHS[test];
    const source = fs
      .readFileSync(path.join(this.root, 'tests/unit/tooling', `${test}.test.ts`), 'utf8')
      .replace(SPLIT_LITERAL, '');

    describe('the platform-bound paths it reads (#419, Story 2.24, AC 7)', () => {
      it('exist and are not empty', () => {
        expect(paths.length).toBeGreaterThan(0);
        expect(this.unreadable(paths)).toEqual([]);
      });

      it('fail when one of them points at a missing file', () => {
        const [first = '', ...rest] = paths;
        const missing = `${first}.missing`;

        expect(this.unreadable([missing, ...rest])).toEqual([missing]);
      });

      it('are each named by the test itself', () => {
        expect(paths.filter((file) => !source.includes(`'${file}'`))).toEqual([]);
      });
    });
  }
}
