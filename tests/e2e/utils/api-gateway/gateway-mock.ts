import type http from 'node:http';

import {
  ALLOWED_HEADERS,
  GATEWAY_ROUTES,
  PREFLIGHT_MAX_AGE_SECONDS,
  type GatewayRoute,
} from './gateway-routes';
import { startLocalServer, type LocalServer } from './local-server';

export interface GraphQLBody {
  readonly operationName?: string;
  readonly variables?: { readonly input?: Record<string, unknown> };
}

export interface GatewayRequest {
  readonly method: string;
  readonly path: string;
  readonly operation: string | undefined;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: GraphQLBody;
}

export interface UpstreamAnswer {
  readonly status: number;
  readonly body: unknown;
  readonly contentType?: string;
}

/** The service behind the gateway: it only sees what the gateway let through. */
export type Upstream = (request: GatewayRequest) => UpstreamAnswer;

/**
 * What the gateway itself answers after it matched the route, whatever the service would say. The
 * 503 it answers before that, while it holds no policy snapshot, has no CORS header: a page sees a
 * failed request without a status, like any network failure, and WebKit reports it as a page error,
 * which the guard of this suite never accepts.
 */
export type GatewayRefusal = 'rate_limited' | 'upstream_overloaded';

export interface GatewayPolicy {
  /** Whether the subject of a bearer token holds a role that may call the guarded routes. */
  readonly hasRole: (authorization: string) => boolean;
  readonly upstream: Upstream;
}

export interface GatewayMock extends LocalServer {
  /** Every request the gateway got, preflights excluded. */
  readonly requests: GatewayRequest[];
  readonly preflights: GatewayRequest[];
  /** Names the origin of the CORS policy of every route. */
  readonly allowOrigin: (origin: string) => void;
  /** Refuses the next request of the operation, or of the path, once. */
  readonly refuseNext: (target: string, refusal: GatewayRefusal) => void;
}

interface GatewayReply extends UpstreamAnswer {
  readonly headers?: Record<string, string>;
}

const problem = (
  status: number,
  type: string,
  detail: string,
  headers: Record<string, string> = {}
): GatewayReply => ({
  status,
  headers,
  contentType: 'application/problem+json',
  body: { type, title: `HTTP ${status}`, status, detail },
});

const NOT_FOUND = problem(404, 'about:blank', 'No route matches the request.');
const CORS_REJECTED = problem(
  403,
  '/problems/cors_rejected',
  'The route does not allow this cross-origin request.'
);
const UNAUTHORIZED = problem(401, 'about:blank', 'A valid bearer token is required.', {
  'www-authenticate': 'Bearer',
});
const FORBIDDEN = problem(403, '/problems/permission_missing', 'The caller may not do this.');
const REFUSALS: Record<GatewayRefusal, GatewayReply> = {
  rate_limited: problem(429, '/problems/rate_limited', 'The rate limit of the route is exceeded.', {
    'retry-after': '1',
  }),
  upstream_overloaded: problem(503, '/problems/upstream_overloaded', 'The service is overloaded.'),
};

const routeOf = (method: string, path: string): GatewayRoute | undefined =>
  GATEWAY_ROUTES.find((route) => route.method === method && route.path.test(path));

const parsedBody = (body: Buffer): GraphQLBody => {
  try {
    return Object(JSON.parse(body.toString('utf8'))) as GraphQLBody;
  } catch {
    return {};
  }
};

function grantOf(
  request: GatewayRequest,
  route: GatewayRoute,
  allowedOrigin: string
): Record<string, string> {
  const vary = { vary: 'Origin' };
  if (request.headers.origin !== allowedOrigin) return vary;
  return {
    ...vary,
    'access-control-allow-origin': allowedOrigin,
    ...(route.credentials ? { 'access-control-allow-credentials': 'true' } : {}),
  };
}

function answerPreflight(request: GatewayRequest, allowedOrigin: string): GatewayReply {
  const method = String(request.headers['access-control-request-method']);
  const route = routeOf(method, request.path);
  if (route === undefined) return NOT_FOUND;
  const asked = String(request.headers['access-control-request-headers'] ?? '')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  const allowed =
    route.cors &&
    request.headers.origin === allowedOrigin &&
    asked.every((name) => ALLOWED_HEADERS.includes(name));
  if (!allowed) return CORS_REJECTED;
  return {
    status: 204,
    body: undefined,
    headers: {
      ...grantOf(request, route, allowedOrigin),
      'access-control-allow-methods': route.method,
      'access-control-allow-headers': ALLOWED_HEADERS.join(', '),
      'access-control-max-age': String(PREFLIGHT_MAX_AGE_SECONDS),
    },
  };
}

function guardRefusal(request: GatewayRequest, policy: GatewayPolicy): GatewayReply | undefined {
  const { authorization } = request.headers;
  if (!authorization?.startsWith('Bearer ')) return UNAUTHORIZED;
  return policy.hasRole(authorization) ? undefined : FORBIDDEN;
}

/** Refusals that are queued for one request each, by operation or by path. */
class QueuedRefusals {
  private readonly queued = new Map<string, GatewayRefusal>();

  public add(target: string, refusal: GatewayRefusal): void {
    this.queued.set(target, refusal);
  }

  /** The refusal of the operation comes first; the one of the path stays for a later request. */
  public take({ operation, path }: GatewayRequest): GatewayReply | undefined {
    return (operation === undefined ? undefined : this.takeOne(operation)) ?? this.takeOne(path);
  }

  private takeOne(target: string): GatewayReply | undefined {
    const refusal = this.queued.get(target);
    this.queued.delete(target);
    return refusal === undefined ? undefined : REFUSALS[refusal];
  }
}

const requestOf = (incoming: http.IncomingMessage, bytes: Buffer): GatewayRequest => {
  const body = parsedBody(bytes);
  return {
    method: incoming.method ?? 'GET',
    path: new URL(incoming.url ?? '/', 'http://gateway').pathname,
    operation: body.operationName,
    headers: incoming.headers,
    body,
  };
};

const isPreflight = ({ headers }: GatewayRequest): boolean =>
  headers.origin !== undefined && headers['access-control-request-method'] !== undefined;

function send(response: http.ServerResponse, reply: GatewayReply): void {
  const type = { 'content-type': reply.contentType ?? 'application/json' };
  response.writeHead(reply.status, { ...(reply.body === undefined ? {} : type), ...reply.headers });
  response.end(reply.body === undefined ? undefined : JSON.stringify(reply.body));
}

export async function startGatewayMock(policy: GatewayPolicy): Promise<GatewayMock> {
  let allowedOrigin = '';
  const requests: GatewayRequest[] = [];
  const preflights: GatewayRequest[] = [];
  const refusals = new QueuedRefusals();

  const answer = (request: GatewayRequest): GatewayReply => {
    const route = routeOf(request.method, request.path);
    if (route === undefined) return NOT_FOUND;
    const refused =
      refusals.take(request) ?? (route.anonymous ? undefined : guardRefusal(request, policy));
    const reply: GatewayReply = refused ?? policy.upstream(request);
    if (!route.cors) return reply;
    return {
      ...reply,
      headers: { ...reply.headers, ...grantOf(request, route, allowedOrigin) },
    };
  };

  const server = await startLocalServer((incoming, response, bytes) => {
    const request = requestOf(incoming, bytes);
    const preflight = isPreflight(request);
    (preflight ? preflights : requests).push(request);
    send(response, preflight ? answerPreflight(request, allowedOrigin) : answer(request));
  });

  return {
    ...server,
    requests,
    preflights,
    allowOrigin: (origin): void => {
      allowedOrigin = origin;
    },
    refuseNext: (target, refusal): void => {
      refusals.add(target, refusal);
    },
  };
}
