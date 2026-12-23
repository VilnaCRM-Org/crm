// A stand-in origin for the deployed-site check. It serves what a JSON file describes:
//   { "<path>": { status, headers, body } , ... , "$fallback": {...}, "$missing": {...} }
// `$fallback` answers any other path whose last segment has no dot (the single-page shell),
// `$missing` any other path. A path with `bodies` answers them in turn, so /version.json can
// change between requests, the way a canary does. It records every method it receives in the
// file named by the second argument. Prints PORT=<n> when it listens.
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const site = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const methodLog = process.argv[3];
const turns = {};

createServer((request, response) => {
  if (methodLog) appendFileSync(methodLog, `${request.method} ${request.url}\n`);

  const path = new URL(request.url, 'http://x').pathname;
  const last = path.split('/').pop();
  const entry = site[path] ?? (last.includes('.') ? site.$missing : site.$fallback) ?? site.$missing;
  let { body = '' } = entry;

  if (entry.bodies) {
    turns[path] = (turns[path] ?? 0) + 1;
    body = entry.bodies[(turns[path] - 1) % entry.bodies.length];
  }

  response.writeHead(entry.status ?? 200, entry.headers ?? {});
  response.end(request.method === 'HEAD' ? undefined : body);
}).listen(0, '127.0.0.1', function listening() {
  console.log(`PORT=${this.address().port}`);
});
