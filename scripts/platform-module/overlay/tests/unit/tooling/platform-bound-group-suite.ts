import fs from 'fs';
import path from 'path';

import BOUND_PATHS from './platform-bound-paths.json';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

export default class PlatformBoundGroupSuite {
  constructor(private readonly group: string) {}

  paths(): string[] {
    return (BOUND_PATHS as Record<string, string[]>)[this.group] ?? [];
  }

  describe(): void {
    const paths = this.paths();
    describe(`${this.group}: the platform-module counterpart of crm's ${this.group}.test.ts`, () => {
      it('names at least one platform path, so the group is never vacuous', () => {
        expect(paths.length).toBeGreaterThan(0);
      });

      it.each(paths)('%s exists outside the crm staging folder and is not empty', (file) => {
        expect(file.startsWith('src/platform/')).toBe(false);
        expect(fs.statSync(path.join(repoRoot, file)).size).toBeGreaterThan(0);
      });
    });
  }
}
