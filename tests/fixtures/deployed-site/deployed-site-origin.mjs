// A stand-in origin for the deployed-site check. It serves what a JSON file describes:
//   { "<path>": { status, headers, body } , ... , "$fallback": {...}, "$missing": {...} }
// `$fallback` answers any other path whose last segment has no dot (an unknown address),
// `$missing` any other path. An entry with `head: { status, headers }` answers HEAD with those
// values instead, so a HEAD can differ from the GET. A path with `bodies` answers them in turn, so /version.json can
// change between requests, the way a canary does. A path with `answers` gives whole entries in turn.
// It records every method it receives in the
// file named by the second argument. Prints PORT=<n> when it listens.
//
// With TLS_CERT and TLS_KEY it is a public address: https on PORT, compressed as the client asks
// unless `$encodings` lists less, and a second listener on HTTP_PORT that answers with `$redirect`
// ({ status, origin, endless }), by default 301 to the https address; `endless` sends a body without
// an end. TLS_MIN lowers the least TLS version. HOST is the address to listen on, by default 127.0.0.1.
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const site = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const methodLog = process.argv[3];
const turns = {};
const { TLS_CERT, TLS_KEY, TLS_MIN, HOST = '127.0.0.1' } = process.env;
const NAME = HOST === '::1' ? '[::1]' : 'localhost';
const COMPRESS = { br: brotliCompressSync, gzip: gzipSync };

function encoded(request, headers, body) {
  const asked = request.headers['accept-encoding'] ?? '';
  const encoding = TLS_CERT && (site.$encodings ?? ['br', 'gzip']).find((name) => name === asked);

  return encoding
    ? { headers: { ...headers, 'content-encoding': encoding }, body: COMPRESS[encoding](body) }
    : { headers, body };
}

function answer(request, response) {
  if (methodLog) appendFileSync(methodLog, `${request.method} ${request.url}\n`);

  const path = new URL(request.url, 'http://x').pathname;
  const last = path.split('/').pop();
  let entry = site[path] ?? (last.includes('.') ? site.$missing : site.$fallback) ?? site.$missing;

  if (entry.answers) {
    turns[path] = (turns[path] ?? 0) + 1;
    entry = entry.answers[(turns[path] - 1) % entry.answers.length];
  }

  let { body = '' } = entry;

  if (entry.bodies) {
    turns[path] = (turns[path] ?? 0) + 1;
    body = entry.bodies[(turns[path] - 1) % entry.bodies.length];
  }

  const reply = request.method === 'HEAD' && entry.head ? { ...entry, ...entry.head } : entry;
  const sent = encoded(request, reply.headers ?? {}, body);

  response.writeHead(reply.status ?? 200, sent.headers);
  response.end(request.method === 'HEAD' ? undefined : sent.body);
}

const main = TLS_CERT
  ? createTlsServer(
      {
        cert: readFileSync(TLS_CERT),
        key: readFileSync(TLS_KEY),
        ...(TLS_MIN ? { minVersion: TLS_MIN, ciphers: 'DEFAULT:@SECLEVEL=0' } : {}),
      },
      answer
    )
  : createServer(answer);

main.listen(0, HOST, () => {
  const { port } = main.address();

  if (!TLS_CERT) return console.log(`PORT=${port}`);

  const { status = 301, origin = `https://${NAME}:${port}`, endless } = site.$redirect ?? {};
  const plain = createServer((request, response) => {
    if (methodLog) appendFileSync(methodLog, `${request.method} ${request.url}\n`);
    response.writeHead(status, { location: `${origin}${request.url}` });
    if (!endless) return response.end();
    const more = setInterval(() => response.write('more'), 100);
    return response.on('close', () => clearInterval(more));
  });

  return plain.listen(0, HOST, () =>
    console.log(`HTTP_PORT=${plain.address().port}\nPORT=${port}`)
  );
});
