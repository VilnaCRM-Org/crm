// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

import PlatformBoundPathGuard from '@tests/unit/utils/platform-bound-path-guard';

const projectRoot = path.resolve(__dirname, '..', '..', '..');

new PlatformBoundPathGuard(projectRoot).verify('auth-runtime-deps');

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

describe('auth client runtime dependencies', () => {
  it('keeps auth response validation centralized in dedicated mappers', () => {
    const apiResponses = readFile('src/modules/user/features/auth/types/api-responses.ts');
    const responseSchemas = readFile('src/modules/user/features/auth/utils/response-schemas.ts');
    const registrationMapper = readFile('src/modules/user/store/registration-response-mapper.ts');

    expect(apiResponses).not.toContain('z.object');
    expect(responseSchemas).toContain("from '@vilnacrm/crm-platform/config/zod'");
    expect(responseSchemas).toContain('z.object');
    expect(registrationMapper).toContain('RegistrationResponseSchema.safeParse(apiResponse)');
  });

  it('keeps auth hooks and shared UI decoupled from redux and router bindings', () => {
    const authHook = readFile('src/modules/user/features/auth/hooks/use-registration-form.ts');
    const uiButton = readFile('src/platform/components/ui-button/index.tsx');

    expect(authHook).not.toContain("from '@/stores/hooks'");
    expect(authHook).not.toContain("from '@/stores'");
    expect(uiButton).not.toContain("from 'react-router'");
  });

  it('keeps module federation disabled to prevent async bootstrap waterfall on mobile', () => {
    const rsbuildConfig = readFile('rsbuild.config.ts');

    expect(rsbuildConfig).not.toContain('@module-federation/rsbuild-plugin');
    expect(rsbuildConfig).not.toContain('pluginModuleFederation');
  });
});
