const { ALLOWED_DEEP_PATH, RELATIVE } = require('./di-collaborator-policy.js');

const LOGIC_SOURCE_GLOBS = [
  'src/lib/api-errors/**/*.ts',
  'src/utils/error-parsing/**/*.ts',
  'src/lib/https-client/**/*.ts',
  'src/lib/resilience/**/*.ts',
  'src/lib/error-handling/**/*.ts',
  'src/lib/error-reporting/**/*.ts',
  'src/lib/security-events/**/*.ts',
  'src/lib/locale-formatter/**/*.ts',
  'src/lib/observability/**/*.ts',
  'src/features/*/stores/**/*.ts',
  'src/features/*/transformers/**/*.ts',
  'src/features/*/utils/**/*.ts',
];

const LOGIC_SOURCE_PATHS = [
  '^src/(?:lib/api-errors|utils/error-parsing|lib/https-client|lib/resilience|' +
    'lib/error-handling|lib/error-reporting|lib/security-events|lib/locale-formatter|' +
    'lib/observability)/',
  '^src/features/[^/]+/(?:stores|transformers|utils)/',
];

const COMPOSITION_ROOT_FILES = [];

const EXEMPT_RENDER_PATH_FILES = [
  {
    path: 'src/lib/observability/observability-core.ts',
    reason: 'Container-free observability core; composes the sentry/web-vitals/correlation leaves.',
  },
  {
    path: 'src/lib/observability/correlation-id-provider.ts',
    reason: 'Container-free correlation-id leaf consumed by the paint path.',
  },
  {
    path: 'src/lib/observability/sentry-client.ts',
    reason: 'Container-free Sentry boundary; DSN-gated dynamic import of @sentry/react.',
  },
  {
    path: 'src/lib/observability/sentry-config.ts',
    reason: 'Container-free Sentry configuration leaf.',
  },
  {
    path: 'src/lib/observability/pii-scrubber.ts',
    reason: 'Container-free PII scrubbing leaf used by the Sentry beforeSend hook.',
  },
  {
    path: 'src/lib/observability/pii-text-scrubber.ts',
    reason:
      'Container-free free-text half of that scrubber; value-imports and delegates to its ' +
      'TokenTextScrubber sibling for the token and secret patterns and runs the text ' +
      'scrubbers a module registers through PiiScrubber.use() at their stage.',
  },
  {
    path: 'src/lib/observability/web-vitals-reporter.ts',
    reason: 'Container-free web-vitals leaf; dynamic import of web-vitals.',
  },
  {
    path: 'src/lib/security-events/security-event-core.ts',
    reason:
      'Container-free security-event core; composes the auth-failure monitor and the signal leaf ' +
      'and reports through observabilityCore, so the auth paint path can record without tsyringe.',
  },
  {
    path: 'src/lib/security-events/auth-failure-monitor.ts',
    reason: 'Container-free rolling-window leaf consumed by the security-event core.',
  },
  {
    path: 'src/lib/error-reporting/boundary-error-reporter.ts',
    reason:
      'Container-free boundary reporter the paint-path error boundaries receive by prop; it ' +
      'composes the security-event and observability cores off the container (issue #116).',
  },
  {
    path: 'src/lib/locale-formatter/locale-formatter-core.ts',
    reason:
      'Container-free Intl formatting core; `src/i18n.js` binds its language source at module ' +
      'load, so it composes the IntlFormatterCache leaf off the container (issue #155).',
  },
  {
    path: 'src/features/session/stores/session-store.ts',
    reason:
      'Container-free platform session; `src/index.tsx` seeds it before the first render and ' +
      'the auth paint path reads it, so it composes the session state hook, the sandbox restore ' +
      'source, the renewal provider and the observability core off the container (#419).',
  },
  {
    path: 'src/features/session/utils/sandbox-demo-restore-source.ts',
    reason:
      'Container-free sandbox restore half; the session seed reads it before the first render, ' +
      'so it reads the raw env leaf off the container (#419, Story 2.15).',
  },
  {
    path: 'src/features/session/utils/session-sign-out-handler.ts',
    reason:
      'Container-free sign-out of the protected shell; ProtectedRoute signs out through it ' +
      'without loading the DI container, so it composes the session store, the renewal ' +
      'provider and the observability core off the container (#419).',
  },
  {
    path: 'src/features/notification-outlet/stores/notification-outlet-actions.ts',
    reason:
      'Container-free state transitions of the notification outlet store; a page raises an ' +
      'outcome through useNotifications without loading the DI container, so it composes the ' +
      'raise builder and the cleared state off the container (#391, #419).',
  },
  {
    path: 'src/features/notification-outlet/utils/notification-raise-builder.ts',
    reason:
      'Container-free leaf of those outlet actions; reads the live-region alternating mark ' +
      'constant off the container (#391, #419).',
  },
];

const PLATFORM_ERROR_CLASSES =
  'api-error|api-error-codes|authentication-error|conflict-error|validation-error';

const ALLOWED_TARGET_LOCATIONS = {
  'di-tokens': {
    path: '/tokens[.]ts$',
    specifier: '(?:^|/)tokens$|^@vilnacrm/platform-module/https-client$',
    sample: 'src/lib/https-client/tokens.ts',
    sampleSpecifier: './tokens',
  },
  'typed-env': {
    path: '^src/config/env/',
    specifier: '^@vilnacrm/platform-module/env(?:/raw-env)?$',
    sample: 'src/config/env/env.ts',
    sampleSpecifier: '@vilnacrm/platform-module/env',
  },
  'route-paths': {
    path: '^src/lib/routing/index[.]ts$',
    specifier: '^@vilnacrm/platform-module/routes$',
    sample: 'src/lib/routing/index.ts',
    sampleSpecifier: '@vilnacrm/platform-module/routes',
  },
  'domain-error-classes': {
    path: `^src/lib/api-errors/(?:${PLATFORM_ERROR_CLASSES}|index)[.]ts$`,
    specifier: `^@vilnacrm/platform-module/api-errors$|${RELATIVE}(?:${PLATFORM_ERROR_CLASSES})$`,
    sample: 'src/lib/api-errors/api-error.ts',
    sampleSpecifier: '@vilnacrm/platform-module/api-errors',
  },
  'transport-error-class': {
    path: '^src/lib/https-client/http-error[.]ts$',
    specifier:
      '^[.][.]?/(?:[^/]+/)*http-error$|^@vilnacrm/platform-module/https-client/http-error$',
    sample: 'src/lib/https-client/http-error.ts',
    sampleSpecifier: './http-error',
  },
  'message-constants': {
    path: [
      '^src/lib/https-client/response-messages[.]ts$',
      '^src/lib/error-handling/error-codes[.]ts$',
    ],
    specifier: '^[.][.]?/(?:[^/]+/)*(?:response-messages|error-codes)$',
    sample: 'src/lib/https-client/response-messages.ts',
    sampleSpecifier: './response-messages',
  },
  'response-contracts': {
    path: '^src/features/[^/]+/utils/response-schemas[.]ts$',
    specifier: `${RELATIVE}response-schemas$`,
    sample: 'src/features/session/utils/response-schemas.ts',
    sampleSpecifier: '../utils/response-schemas',
  },
  'graphql-documents': {
    path: '^src/features/[^/]+/repositories/[a-z0-9-]+-(?:mutation|query)[.]ts$',
    specifier: `${RELATIVE}[a-z0-9-]+-(?:mutation|query)$`,
    sample: 'src/features/session/repositories/refresh-session-mutation.ts',
    sampleSpecifier: './refresh-session-mutation',
  },
  'base-classes': {
    path: '^src/features/[^/]+/repositories/base-api[.]ts$',
    specifier: `${RELATIVE}base-api$`,
    sample: 'src/features/session/repositories/base-api.ts',
    sampleSpecifier: './base-api',
  },
  'public-barrels': {
    path: '^src/lib/(?:api-errors|error-handling|error-reporting)/index[.]ts$',
    specifier: '^@vilnacrm/platform-module/(?:api-errors|error-handling|error-reporting)$',
    sample: 'src/lib/api-errors/index.ts',
    sampleSpecifier: '@vilnacrm/platform-module/api-errors',
  },
  'type-only-files': {
    path: ['/types[.]ts$', '/types/', '[.]d[.]ts$'],
    specifier: `(?:^|/)types${ALLOWED_DEEP_PATH}`,
    sample: 'src/types/observability/observability.ts',
    sampleSpecifier: '../types/observability/observability',
  },
};

const RESTRICTED_LIBRARY_ADAPTERS = [];

const PROJECT_SPECIFIER = '^(?:@/|@vilnacrm/platform-module/|[.][.]?/)';

module.exports = {
  ALLOWED_TARGET_LOCATIONS,
  COMPOSITION_ROOT_FILES,
  EXEMPT_RENDER_PATH_FILES,
  LOGIC_SOURCE_GLOBS,
  LOGIC_SOURCE_PATHS,
  PROJECT_SPECIFIER,
  RESTRICTED_LIBRARY_ADAPTERS,
};
