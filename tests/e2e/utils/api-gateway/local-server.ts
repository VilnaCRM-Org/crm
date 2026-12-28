import http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface LocalServer {
  readonly origin: string;
  readonly close: () => Promise<void>;
}

export type RequestHandler = (
  request: http.IncomingMessage,
  response: http.ServerResponse,
  body: Buffer
) => Promise<void> | void;

async function bodyOf(request: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** A server on a free port of the machine the browser runs on, so parallel workers never meet. */
export async function startLocalServer(handler: RequestHandler): Promise<LocalServer> {
  const server = http.createServer((request, response) => {
    bodyOf(request)
      .then((body) => handler(request, response, body))
      .catch(() => {
        // The browser dropped the request, or the test ended while it was served.
        response.destroy();
      });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;

  return {
    origin: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
