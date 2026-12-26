/** Answers of an OFREP relay, and a way to install one as `fetch`. Shared by the flag suites. */
type RelayFetch = jest.Mock<Promise<Response>, [Request]>;

export const RELAY_ENDPOINT = 'https://flags.vilnacrm.example';

export function relayAnswer(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function relayFlags(flags: Readonly<Record<string, unknown>>): Response {
  return relayAnswer({
    flags: Object.entries(flags).map(([key, value]) => ({ key, value, reason: 'STATIC' })),
  });
}

export function installRelay(answer: () => Promise<Response>): RelayFetch {
  const relay: RelayFetch = jest.fn((_request: Request) => answer());
  globalThis.fetch = relay as unknown as typeof fetch;

  return relay;
}
