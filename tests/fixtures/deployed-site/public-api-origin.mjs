// A stand-in for the CRM site and its public API on one address, for check_public_api.bats. The
// JSON of the first argument replaces parts of the healthy answers: { page, config, own, stranger,
// signIn }, each { status, headers, body, delay }. A header with the value null is left out, and
// SELF in one is this address. It writes one JSON line per request to the file of the second
// argument, and prints PORT=<n> when it listens.
import { appendFileSync } from 'node:fs';
import { createServer } from 'node:http';

const changes = JSON.parse(process.argv[2]);
const log = process.argv[3];

const healthy = (self) => {
  const config = JSON.stringify(JSON.stringify({ graphqlUrl: `${self}/api/graphql` }));
  const readable = { 'access-control-allow-origin': self, vary: 'Origin' };

  return {
    page: {
      headers: {
        'content-type': 'text/html',
        'content-security-policy': `default-src 'self'; connect-src 'self' ${self}`,
      },
      body: '<!doctype html><title>VilnaCRM</title><script defer src="/static/js/index.js"></script><div id="root"></div>',
    },
    config: {
      body: `document.getElementById("app-runtime-config").textContent = ${config};`,
    },
    own: {
      status: 204,
      headers: {
        ...readable,
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers':
          'Accept, Authorization, Content-Type, X-Correlation-Id, X-Request-Id',
      },
    },
    stranger: { status: 403, body: JSON.stringify({ type: '/problems/cors_rejected' }) },
    signIn: {
      headers: { ...readable, 'content-type': 'application/json' },
      body: JSON.stringify({
        data: { signInUser: null },
        errors: [{ message: 'Invalid credentials.', extensions: { status: 401 } }],
      }),
    },
  };
};

const nameOf = ({ method, url, headers }, self) => {
  if (url === '/sign-in') return 'page';
  if (url === '/runtime-config.js') return 'config';
  if (method === 'OPTIONS') return headers.origin === self ? 'own' : 'stranger';
  return 'signIn';
};

const server = createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;

  const self = `http://127.0.0.1:${server.address().port}`;
  const name = nameOf(request, self);
  const answer = healthy(self)[name];
  const change = changes[name] ?? {};
  const headers = { ...answer.headers, ...change.headers };

  appendFileSync(
    log,
    `${JSON.stringify({ name, method: request.method, url: request.url, headers: request.headers, body })}\n`
  );
  if (change.delay) await new Promise((done) => setTimeout(done, change.delay));
  if (change.hangUp) return request.socket.destroy();
  response.writeHead(
    change.status ?? answer.status ?? 200,
    Object.fromEntries(
      Object.entries(headers)
        .filter(([, value]) => value !== null)
        .map(([key, value]) => [key, value.replaceAll('SELF', self)])
    )
  );
  return response.end(change.body ?? answer.body);
});

server.listen(0, '127.0.0.1', () => console.log(`PORT=${server.address().port}`));
