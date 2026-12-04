// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import path from 'path';

const constantsModulePath = path.resolve(__dirname, '..', '..', '..', 'lighthouse/constants.js');

describe('lighthouse constants', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();

    delete process.env.LHCI_TARGET_URL;
    delete process.env.REACT_APP_PROD_CONTAINER_API_URL;
    delete process.env.REACT_APP_PROD_HOST_API_URL;
    delete process.env.PROD_HOST;
    delete process.env.PROD_PORT;
    delete process.env.WEBSITE_DOMAIN;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('expands the base URL into every audited page, the e-mail link pages included', () => {
    const { pages } = jest.requireActual<{ pages: string[] }>(constantsModulePath);

    expect(pages).toEqual([
      'http://prod:3001',
      'http://prod:3001/sign-up',
      'http://prod:3001/sign-in',
      'http://prod:3001/forbidden',
      'http://prod:3001/server-error',
      'http://prod:3001/definitely-not-a-route',
      'http://prod:3001/password-recovery',
      'http://prod:3001/password-reset?token=LighthouseAuditResetToken0000001',
      'http://prod:3001/confirm-email?token=LighthouseAuditEmailToken0000001',
      'http://prod:3001/email-change/confirm?token=LighthouseAuditEmailToken0000001',
      'http://prod:3001/email-change/cancel?token=LighthouseAuditEmailToken0000001',
    ]);
  });
});
