import fs from 'fs';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const sourceExports = (): Record<string, string> =>
  JSON.parse(readFile('config/source-exports.json')) as Record<string, string>;

const exportedFile = (key: string): string => {
  const target = sourceExports()[key];
  if (target === undefined) throw new Error(`no source export ${key}`);
  return readFile(target);
};

new PlatformBoundGroupSuite('security-instrumentation').describe();

describe('client security instrumentation (#159)', () => {
  it('exports the boundary reporter and observability core the root error boundary needs', () => {
    expect(exportedFile('./error-reporting')).toMatch(
      /export \{ default as boundaryErrorReporter\b[^}]*\} from '\.\/boundary-error-reporter';/
    );
    expect(exportedFile('./observability')).toMatch(/^export default observabilityCore;$/m);
  });

  it('binds a non-noop ErrorReporter in the production composition root', () => {
    const registrar = readFile('src/lib/error-reporting/di.ts');

    expect(registrar).toContain('ERROR_REPORTING_TOKENS.ErrorReporter, ObservabilityErrorReporter');
    expect(registrar).toContain('container.registerSingleton(');
    expect(registrar).not.toContain('NoopErrorReporter');
  });

  it('exports the security-event composition root an aggregator registers', () => {
    const registrar = exportedFile('./security-events/di');

    expect(registrar).toMatch(/^export default new SecurityEventRegistrar\(\);$/m);
    expect(registrar).toContain('container.registerSingleton(');
  });

  it('fails on a source export the map does not declare', () => {
    expect(() => exportedFile('./no-such-key')).toThrow('no source export ./no-such-key');
  });

  it('attaches the session correlation header to the REST transport', () => {
    expect(readFile('src/lib/https-client/http-request-config-builder.ts')).toContain(
      'nextHeaders[this.sessionCorrelation.header] = this.sessionCorrelation.id();'
    );
  });
});
