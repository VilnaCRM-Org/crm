// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

import PlatformBoundPathGuard from '@tests/utils/platform-bound-path-guard';

const projectRoot = path.resolve(__dirname, '..', '..', '..');

new PlatformBoundPathGuard(projectRoot).verify('security-instrumentation');

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

describe('client security instrumentation (#159)', () => {
  it('injects the boundary reporter into the root error boundary', () => {
    const entry = readFile('src/index.tsx');

    expect(entry).toMatch(/<UIErrorBoundary surface="app" reporter={boundaryErrorReporter}>/);
    expect(entry).toContain(
      "import { boundaryErrorReporter } from '@vilnacrm/platform-module/error-reporting'"
    );
    expect(entry).toContain(
      "import observabilityCore from '@vilnacrm/platform-module/observability'"
    );
  });

  it('binds a non-noop ErrorReporter in the production composition root', () => {
    const registrar = readFile('src/platform/lib/error-reporting/di.ts');

    expect(registrar).toContain('ERROR_REPORTING_TOKENS.ErrorReporter, ObservabilityErrorReporter');
    expect(registrar).toContain('container.registerSingleton(');
    expect(registrar).not.toContain('NoopErrorReporter');
  });

  it('registers the security-event composition root in the DI aggregator', () => {
    const aggregator = readFile('src/config/dependency-injection-config.ts');

    expect(aggregator).toContain(
      "import securityEventRegistrar from '@vilnacrm/platform-module/security-events/di'"
    );
    expect(aggregator).toMatch(/^\s*securityEventRegistrar,$/m);
  });

  it('documents the auth-failure alert threshold in the committed env template', () => {
    const example = readFile('.env.example');

    expect(example).toMatch(/^REACT_APP_AUTH_FAILURE_ALERT_THRESHOLD=\d+$/m);
    expect(example).toMatch(/^REACT_APP_AUTH_FAILURE_ALERT_WINDOW_MS=\d+$/m);
  });

  it('attaches the session correlation header to both transports', () => {
    expect(readFile('src/platform/lib/https-client/http-request-config-builder.ts')).toContain(
      'nextHeaders[this.sessionCorrelation.header] = this.sessionCorrelation.id();'
    );
    expect(readFile('src/modules/user/lib/apollo/apollo-link-factory.ts')).toContain(
      '[this.deps.sessionCorrelation.header]: this.deps.sessionCorrelation.id(),'
    );
  });
});
