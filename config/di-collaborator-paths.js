const { ALLOWED_DEEP_PATH, RELATIVE } = require('./di-collaborator-policy.js');

const LOGIC_SOURCE_GLOBS = [
  'src/services/**/*.ts',
  'src/utils/**/*.ts',
  'src/platform/lib/api-errors/**/*.ts',
  'src/platform/utils/error-parsing/**/*.ts',
  'src/platform/lib/https-client/**/*.ts',
  'src/platform/lib/resilience/**/*.ts',
  'src/platform/lib/error-handling/**/*.ts',
  'src/platform/lib/error-reporting/**/*.ts',
  'src/platform/lib/security-events/**/*.ts',
  'src/platform/lib/locale-formatter/**/*.ts',
  'src/platform/lib/observability/**/*.ts',
  'src/platform/features/*/stores/**/*.ts',
  'src/platform/features/*/transformers/**/*.ts',
  'src/platform/features/*/utils/**/*.ts',
  'src/modules/*/lib/apollo/**/*.ts',
  'src/modules/*/lib/scrubbing/**/*.ts',
  'src/modules/*/lib/user-service/**/*.ts',
  'src/modules/*/store/**/*.ts',
  'src/modules/*/transformers/**/*.ts',
  'src/modules/*/features/*/data-providers/**/*.ts',
  'src/modules/*/features/*/repositories/**/*.ts',
  'src/modules/*/features/*/stores/**/*.ts',
  'src/modules/*/features/*/transformers/**/*.ts',
  'src/modules/*/features/*/utils/**/*.ts',
];

const LOGIC_SOURCE_PATHS = [
  '^src/services/',
  '^src/utils/',
  '^src/platform/(?:lib/api-errors|utils/error-parsing|lib/https-client|lib/resilience|' +
    'lib/error-handling|lib/error-reporting|lib/security-events|lib/locale-formatter|' +
    'lib/observability)/',
  '^src/platform/features/[^/]+/(?:stores|transformers|utils)/',
  '^src/modules/[^/]+/lib/(?:apollo|scrubbing|user-service)/',
  '^src/modules/[^/]+/(?:store|transformers)/',
  '^src/modules/[^/]+/features/[^/]+/(?:data-providers|repositories|stores|transformers|utils)/',
];

const COMPOSITION_ROOT_FILES = ['src/config/dependency-injection-config.ts'];

const EXEMPT_RENDER_PATH_FILES = [
  {
    path: 'src/platform/lib/observability/observability-core.ts',
    reason: 'Container-free observability core; composes the sentry/web-vitals/correlation leaves.',
  },
  {
    path: 'src/platform/lib/observability/correlation-id-provider.ts',
    reason: 'Container-free correlation-id leaf consumed by the paint path.',
  },
  {
    path: 'src/platform/lib/observability/sentry-client.ts',
    reason: 'Container-free Sentry boundary; DSN-gated dynamic import of @sentry/react.',
  },
  {
    path: 'src/platform/lib/observability/sentry-config.ts',
    reason: 'Container-free Sentry configuration leaf.',
  },
  {
    path: 'src/platform/lib/observability/pii-scrubber.ts',
    reason: 'Container-free PII scrubbing leaf used by the Sentry beforeSend hook.',
  },
  {
    path: 'src/platform/lib/observability/pii-text-scrubber.ts',
    reason:
      'Container-free free-text half of that scrubber; value-imports and delegates to its ' +
      'TokenTextScrubber sibling for the token and secret patterns and runs the text ' +
      'scrubbers a module registers through PiiScrubber.use() at their stage.',
  },
  {
    path: 'src/platform/lib/observability/web-vitals-reporter.ts',
    reason: 'Container-free web-vitals leaf; dynamic import of web-vitals.',
  },
  {
    path: 'src/platform/lib/security-events/security-event-core.ts',
    reason:
      'Container-free security-event core; composes the auth-failure monitor and the signal leaf ' +
      'and reports through observabilityCore, so the auth paint path can record without tsyringe.',
  },
  {
    path: 'src/platform/lib/security-events/auth-failure-monitor.ts',
    reason: 'Container-free rolling-window leaf consumed by the security-event core.',
  },
  {
    path: 'src/platform/lib/error-reporting/boundary-error-reporter.ts',
    reason:
      'Container-free boundary reporter the paint-path error boundaries receive by prop; it ' +
      'composes the security-event and observability cores off the container (issue #116).',
  },
  {
    path: 'src/platform/lib/locale-formatter/locale-formatter-core.ts',
    reason:
      'Container-free Intl formatting core; `src/i18n.js` binds its language source at module ' +
      'load, so it composes the IntlFormatterCache leaf off the container (issue #155).',
  },
  {
    path: 'src/platform/features/session/stores/session-store.ts',
    reason:
      'Container-free platform session; `src/index.tsx` seeds it before the first render and ' +
      'the auth paint path reads it, so it composes the session state hook, the sandbox restore ' +
      'source, the renewal provider and the observability core off the container (#419).',
  },
  {
    path: 'src/platform/features/session/utils/sandbox-demo-restore-source.ts',
    reason:
      'Container-free sandbox restore half; the session seed reads it before the first render, ' +
      'so it reads the raw env leaf off the container (#419, Story 2.15).',
  },
  {
    path: 'src/platform/features/session/utils/session-sign-out-handler.ts',
    reason:
      'Container-free sign-out of the protected shell; ProtectedRoute signs out through it ' +
      'without loading the DI container, so it composes the session store, the renewal ' +
      'provider and the observability core off the container (#419).',
  },
  {
    path: 'src/platform/features/notification-outlet/stores/notification-outlet-actions.ts',
    reason:
      'Container-free state transitions of the notification outlet store; a page raises an ' +
      'outcome through useNotifications without loading the DI container, so it composes the ' +
      'raise builder and the cleared state off the container (#391, #419).',
  },
  {
    path: 'src/platform/features/notification-outlet/utils/notification-raise-builder.ts',
    reason:
      'Container-free leaf of those outlet actions; reads the live-region alternating mark ' +
      'constant off the container (#391, #419).',
  },
  {
    path: 'src/modules/user/features/auth/stores/auth-store-selectors.ts',
    reason: 'Container-free selector singleton consumed directly by auth components.',
  },
  {
    path: 'src/modules/user/features/auth/utils/response-schemas.ts',
    reason: 'The zod response-contract module itself; declares schemas consumed as data.',
  },
  {
    path: 'src/modules/user/features/settings/utils/response-schemas.ts',
    reason: 'The settings zod response-contract module; declares schemas consumed as data.',
  },
  {
    path: 'src/modules/user/features/auth/utils/social-callback-view-mapper.ts',
    reason:
      'Container-free decision table of the social callback page; it composes the provider guard ' +
      'and the destination source off the container (specs/social-sign-in).',
  },
  {
    path: 'src/modules/user/features/auth/utils/social-sign-in-navigator.ts',
    reason:
      'Container-free navigator the provider buttons call on the paint path; it composes the ' +
      'browser navigator and the flow source off the container (specs/social-sign-in).',
  },
  {
    path: 'src/modules/user/features/auth/utils/social-sign-in-flow-source.ts',
    reason:
      'Container-free sessionStorage source the provider buttons write on the paint path; it ' +
      'composes the loginRedirectTarget validator off the container (specs/social-sign-in).',
  },
  {
    path: 'src/modules/user/features/auth/utils/map-registration-error.ts',
    reason: 'Container-free registration-error mapper singleton on the render path.',
  },
  {
    path: 'src/modules/user/features/auth/utils/load-registration-notification.ts',
    reason:
      'Container-free lazy loader composing the platform reliability ChunkRetryLoader off the ' +
      'container (issue #147).',
  },
  {
    path: 'src/modules/user/features/auth/utils/registration-handlers-factory.ts',
    reason: 'Container-free handlers factory consumed by the registration hook.',
  },
  {
    path: 'src/modules/user/features/auth/stores/auth-session-provider.ts',
    reason:
      'Container-free session the sign-in submit flow, the e-mail link redeem and the DI ' +
      'AuthSession token use: it reads the in-memory token and signs an earlier session out, ' +
      'off the container (issue #362).',
  },
  {
    path: 'src/modules/user/features/auth/data-providers/session-renewal-adapter.ts',
    reason:
      'Container-free renewer the user route contract provides to the platform session store: ' +
      'it loads the session token provider and the sign-out repository on first use (#419).',
  },
  {
    path: 'src/modules/user/features/settings/utils/current-user-client.ts',
    reason:
      'Container-free CurrentUser request for the app-shell chip over the shared user-service ' +
      'GraphQL transport, without Apollo or tsyringe (issue #362, PR #416).',
  },
  {
    path: 'src/modules/user/features/settings/utils/current-user-source.ts',
    reason:
      'Container-free current-user read behind the app-shell chip; composes the client, the ' +
      'response parser and the display-name mapper and reports through observabilityCore ' +
      '(issue #362).',
  },
  {
    path: 'src/modules/user/features/auth/utils/email-token-redeem-handler.ts',
    reason:
      'Container-free redeem behind the three e-mail link pages: one GraphQL mutation over the ' +
      'shared transport, so the pages paint without Apollo or the container (PR #416).',
  },
  {
    path: 'src/modules/user/features/auth/utils/auth-error-reporter.ts',
    reason: 'Container-free reporter used by the auth error boundary before DI is loaded.',
  },
];

const REPOSITORIES = '^@auth/repositories/|^@/modules/[^/]+/features/[^/]+/repositories/';
const FEATURE_UTILS = '^@auth/utils/|^@/modules/[^/]+/features/[^/]+/utils/';
const PLATFORM_ERROR_CLASSES =
  'api-error|api-error-codes|authentication-error|conflict-error|validation-error';

const ALLOWED_TARGET_LOCATIONS = {
  'di-tokens': {
    path: '/tokens[.]ts$',
    specifier: '(?:^|/)tokens$|^@vilnacrm/platform-module/https-client$',
    sample: 'src/platform/lib/https-client/tokens.ts',
    sampleSpecifier: './tokens',
  },
  'typed-env': {
    path: '^src/platform/config/env/',
    specifier: '^@vilnacrm/platform-module/env(?:/raw-env)?$',
    sample: 'src/platform/config/env/env.ts',
    sampleSpecifier: '@vilnacrm/platform-module/env',
  },
  'route-paths': {
    path:
      '^src/(?:routes/route-paths|modules/[^/]+/lib/route-paths|' +
      'platform/lib/routing/index)[.]ts$',
    specifier:
      '^(?:@/routes/route-paths|@/modules/[^/]+/lib/route-paths|@vilnacrm/platform-module/routes)$',
    sample: 'src/routes/route-paths.ts',
    sampleSpecifier: '@/routes/route-paths',
  },
  'domain-error-classes': {
    path: `^src/platform/lib/api-errors/(?:${PLATFORM_ERROR_CLASSES}|index)[.]ts$`,
    specifier: `^@vilnacrm/platform-module/api-errors$|${RELATIVE}(?:${PLATFORM_ERROR_CLASSES})$`,
    sample: 'src/platform/lib/api-errors/api-error.ts',
    sampleSpecifier: '@vilnacrm/platform-module/api-errors',
  },
  'transport-error-class': {
    path: '^src/platform/lib/https-client/http-error[.]ts$',
    specifier:
      '^[.][.]?/(?:[^/]+/)*http-error$|^@vilnacrm/platform-module/https-client/http-error$',
    sample: 'src/platform/lib/https-client/http-error.ts',
    sampleSpecifier: './http-error',
  },
  'message-constants': {
    path: [
      '^src/platform/lib/https-client/response-messages[.]ts$',
      '^src/platform/lib/error-handling/error-codes[.]ts$',
      '^src/modules/user/transformers/error-codes[.]ts$',
    ],
    specifier: '^[.][.]?/(?:[^/]+/)*(?:response-messages|error-codes)$',
    sample: 'src/platform/lib/https-client/response-messages.ts',
    sampleSpecifier: './response-messages',
  },
  'response-contracts': {
    path: '^src/modules/[^/]+/features/[^/]+/utils/response-schemas[.]ts$',
    specifier: `(?:${RELATIVE}|${FEATURE_UTILS})response-schemas$`,
    sample: 'src/modules/user/features/auth/utils/response-schemas.ts',
    sampleSpecifier: '@auth/utils/response-schemas',
  },
  'graphql-documents': {
    path: '^src/modules/[^/]+/features/[^/]+/repositories/[a-z0-9-]+-(?:mutation|query)[.]ts$',
    specifier: `(?:${RELATIVE}|${REPOSITORIES})[a-z0-9-]+-(?:mutation|query)$`,
    sample: 'src/modules/user/features/auth/repositories/create-user-mutation.ts',
    sampleSpecifier: './create-user-mutation',
  },
  'base-classes': {
    path: '^src/modules/[^/]+/features/[^/]+/repositories/base-api[.]ts$',
    specifier: `(?:${RELATIVE}|${REPOSITORIES})base-api$`,
    sample: 'src/modules/user/features/auth/repositories/base-api.ts',
    sampleSpecifier: './base-api',
  },
  'public-barrels': {
    path: ['^src/modules/[^/]+/index[.]ts$', '^src/modules/[^/]+/features/[^/]+/index[.]ts$'],
    specifier: '^(?:@auth|@/modules/[^/]+(?:/features/[^/]+)?)$',
    sample: 'src/modules/user/index.ts',
    sampleSpecifier: '@/modules/user',
  },
  'type-only-files': {
    path: ['/types[.]ts$', '/types/', '[.]d[.]ts$'],
    specifier: `(?:^|/)types${ALLOWED_DEEP_PATH}`,
    sample: 'src/platform/types/observability/observability.ts',
    sampleSpecifier: '../types/observability/observability',
  },
};

const RESTRICTED_LIBRARY_ADAPTERS = [
  {
    path: 'src/modules/user/lib/apollo/apollo-link-factory.ts',
    reason: 'The injectable adapter that builds the Apollo link chain — it must touch Apollo.',
  },
  {
    path: 'src/modules/user/features/auth/repositories/session-link-factory.ts',
    reason:
      'The injectable adapter that builds the session link — it attaches the token and ends ' +
      'a dead session, so it must touch Apollo.',
  },
];

const PROJECT_SPECIFIER = '^(?:@/|@auth(?:$|/)|@vilnacrm/platform-module/|[.][.]?/)';

module.exports = {
  ALLOWED_TARGET_LOCATIONS,
  COMPOSITION_ROOT_FILES,
  EXEMPT_RENDER_PATH_FILES,
  LOGIC_SOURCE_GLOBS,
  LOGIC_SOURCE_PATHS,
  PROJECT_SPECIFIER,
  RESTRICTED_LIBRARY_ADAPTERS,
};
