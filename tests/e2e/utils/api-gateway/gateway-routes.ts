/**
 * The routes of the public API gateway that the CRM calls, as reviewed in api-gateway-service
 * (`deploy/routes/prod/user-service.json` at ca5b5fe; GraphQL without credentials follows its
 * security review of 2026-12-28). A route that the gateway does not have must
 * not be added here: the mock answers it 404 without a CORS header, like the gateway.
 */
export interface GatewayRoute {
  readonly method: string;
  readonly path: RegExp;
  readonly anonymous: boolean;
  readonly cors: boolean;
  /**
   * Whether a browser may read the answer to a request that includes credentials. GraphQL carries
   * its token in `Authorization` alone, so its route does not allow them for any origin.
   */
  readonly credentials: boolean;
}

export const GATEWAY_ROUTES: readonly GatewayRoute[] = [
  { method: 'POST', path: /^\/api\/graphql$/, anonymous: true, cors: true, credentials: false },
  { method: 'POST', path: /^\/api\/signout$/, anonymous: false, cors: true, credentials: true },
  {
    method: 'POST',
    path: /^\/api\/users\/[^/]+\/avatar$/,
    anonymous: false,
    cors: true,
    credentials: true,
  },
  {
    method: 'DELETE',
    path: /^\/api\/users\/[^/]+\/avatar$/,
    anonymous: false,
    cors: true,
    credentials: true,
  },
  {
    method: 'POST',
    path: /^\/api\/social-identities\/[^/]+\/link$/,
    anonymous: false,
    cors: true,
    credentials: true,
  },
  {
    method: 'GET',
    path: /^\/api\/auth\/social\/[^/]+$/,
    anonymous: false,
    cors: false,
    credentials: false,
  },
  {
    method: 'GET',
    path: /^\/api\/auth\/social\/[^/]+\/callback$/,
    anonymous: false,
    cors: false,
    credentials: false,
  },
  {
    method: 'GET',
    path: /^\/api\/avatars\/[^/]+$/,
    anonymous: false,
    cors: false,
    credentials: false,
  },
];

export const ALLOWED_HEADERS: readonly string[] = [
  'accept',
  'authorization',
  'content-type',
  'x-correlation-id',
  'x-request-id',
];

export const PREFLIGHT_MAX_AGE_SECONDS = 3600;
