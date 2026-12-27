import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';
import { RELAY_ENDPOINT, installRelay, relayAnswer, relayFlags } from '@tests/utils/flag-relay';

type Flags = typeof import('@/config/runtime/feature-flag-service').default;
type Relay = typeof import('@/config/runtime/flags/flag-relay-source').default;

const FLAG = 'probeFlag' as never;
const WAIT_MS = 1500;
const originalFetch = globalThis.fetch;
const sdkLoaded = jest.fn();

jest.mock('@openfeature/web-sdk', () => {
  sdkLoaded();

  return jest.requireActual('@openfeature/web-sdk');
});

const configure = (config: Record<string, unknown>): void => {
  writeConfigBlock(JSON.stringify(config));
};

const loadFlags = async (): Promise<{ flags: Flags; relay: Relay }> => {
  const service = await import('@/config/runtime/feature-flag-service');
  const source = await import('@/config/runtime/flags/flag-relay-source');

  return { flags: service.default, relay: source.default };
};

const pending = (): Promise<Response> => new Promise<Response>(() => undefined);

describe('flag relay', () => {
  beforeEach(() => {
    jest.resetModules();
    // The SDK keeps its state on globalThis, so a module reset alone leaks the last provider.
    Reflect.deleteProperty(globalThis, Symbol.for('@openfeature/web-sdk/api'));
    window.sessionStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
    clearConfigBlock();
    globalThis.fetch = originalFetch;
  });

  describe('switched off', () => {
    it.each([
      ['absent', {}],
      ['empty', { flagsEndpoint: '' }],
      ['not http(s)', { flagsEndpoint: 'ftp://flags.vilnacrm.example' }],
    ])('sends no request and loads no SDK when the endpoint is %s', async (_label, config) => {
      const relayFetch = installRelay(async () => relayFlags({ [FLAG]: false }));
      configure({ ...config, flags: { [FLAG]: true } });
      const { flags, relay } = await loadFlags();

      await expect(relay.connect()).resolves.toBe(true);
      await expect(flags.waitForFlag(FLAG, 0)).resolves.toBe(true);

      expect(relay.flag(FLAG)).toBeUndefined();
      expect(flags.isEnabled(FLAG)).toBe(true);
      expect(relayFetch).not.toHaveBeenCalled();
      expect(sdkLoaded).not.toHaveBeenCalled();
    });

    it('answers false, and does not throw, when the configuration block is broken', async () => {
      writeConfigBlock('{ broken');
      const { flags } = await loadFlags();

      await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(false);
    });
  });

  describe('the request', () => {
    it('holds the random key and the application name, and nothing else', async () => {
      const relayFetch = installRelay(async () => relayFlags({}));
      configure({ flagsEndpoint: `${RELAY_ENDPOINT}/relay//` });
      const { relay } = await loadFlags();

      await expect(relay.connect()).resolves.toBe(true);

      const request = relayFetch.mock.calls[0]?.[0] as Request;
      expect(request.method).toBe('POST');
      expect(request.url).toBe(`${RELAY_ENDPOINT}/relay/ofrep/v1/evaluate/flags`);
      expect(await request.json()).toEqual({
        context: {
          targetingKey: window.sessionStorage.getItem('crm.flags.targetingKey'),
          app: 'crm',
        },
      });
      expect([...request.headers.keys()]).toEqual(['content-type']);
    });

    it('is sent once per document, and nothing is kept in localStorage', async () => {
      const relayFetch = installRelay(async () => relayFlags({ [FLAG]: true }));
      configure({ flagsEndpoint: RELAY_ENDPOINT });
      const { flags, relay } = await loadFlags();

      await Promise.all([relay.connect(), relay.connect()]);
      await flags.waitForFlag(FLAG, WAIT_MS);

      expect(relayFetch).toHaveBeenCalledTimes(1);
      expect(sdkLoaded).toHaveBeenCalledTimes(1);
      expect(window.localStorage).toHaveLength(0);
    });

    it('opens no event stream that the answer asks for', async () => {
      const EventSourceSpy = jest.fn();
      Object.defineProperty(globalThis, 'EventSource', {
        configurable: true,
        value: EventSourceSpy,
      });
      installRelay(async () =>
        relayAnswer({ flags: [], eventStreams: [{ type: 'sse', url: 'https://other.example' }] })
      );
      configure({ flagsEndpoint: RELAY_ENDPOINT });
      const { relay } = await loadFlags();

      await expect(relay.connect()).resolves.toBe(true);
      Reflect.deleteProperty(globalThis, 'EventSource');

      expect(EventSourceSpy).not.toHaveBeenCalled();
    });
  });

  describe('precedence', () => {
    it.each([
      [true, false],
      [false, true],
    ])('prefers the relay value %s to the shell value %s', async (relayValue, shellValue) => {
      installRelay(async () => relayFlags({ [FLAG]: relayValue }));
      configure({ flagsEndpoint: RELAY_ENDPOINT, flags: { [FLAG]: shellValue } });
      const { flags, relay } = await loadFlags();
      await relay.connect();

      expect(flags.isEnabled(FLAG)).toBe(relayValue);
      await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(relayValue);
    });

    it.each([
      ['does not know the flag', []],
      ['answers a text', [{ key: FLAG, value: 'false' }]],
      ['answers no value', [{ key: FLAG }]],
      ['reports an error', [{ key: FLAG, errorCode: 'PARSE_ERROR' }]],
    ])('uses the shell value when the relay %s', async (_label, answered) => {
      installRelay(async () => relayAnswer({ flags: answered }));
      configure({ flagsEndpoint: RELAY_ENDPOINT, flags: { [FLAG]: true } });
      const { flags, relay } = await loadFlags();

      await expect(relay.connect()).resolves.toBe(true);

      expect(relay.flag(FLAG)).toBeUndefined();
      expect(flags.isEnabled(FLAG)).toBe(true);
    });
  });

  describe('a relay that fails', () => {
    it.each([
      ['is unreachable', (): Promise<Response> => Promise.reject(new TypeError('Failed to fetch'))],
      ['refuses', async (): Promise<Response> => relayAnswer({}, 403)],
      ['is broken', async (): Promise<Response> => relayAnswer('oops', 500)],
      ['answers HTML', async (): Promise<Response> => new Response('<html></html>')],
      ['answers broken JSON', async (): Promise<Response> => relayAnswer('{ "flags": ')],
      ['answers no list', async (): Promise<Response> => relayAnswer({ flags: 'all' })],
      ['answers a list of nothing', async (): Promise<Response> => relayAnswer({ flags: [null] })],
    ])('keeps the shell value and logs nothing when it %s', async (_label, answer) => {
      const consoleError = jest.spyOn(console, 'error');
      const consoleWarn = jest.spyOn(console, 'warn');
      installRelay(answer);
      configure({ flagsEndpoint: RELAY_ENDPOINT, flags: { [FLAG]: true } });
      const { flags, relay } = await loadFlags();

      await expect(relay.connect()).resolves.toBe(false);

      expect(flags.isEnabled(FLAG)).toBe(true);
      await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(false);
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleWarn).not.toHaveBeenCalled();
    });
  });

  describe('the latch', () => {
    it('keeps the first value of the document, and waitForFlag sees the new one', async () => {
      installRelay(async () => relayFlags({ [FLAG]: true }));
      configure({ flagsEndpoint: RELAY_ENDPOINT, flags: { [FLAG]: false } });
      const { flags, relay } = await loadFlags();

      expect(flags.isEnabled(FLAG)).toBe(false);
      await relay.connect();

      expect(flags.isEnabled(FLAG)).toBe(false);
      await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(true);
      expect(flags.isEnabled(FLAG)).toBe(false);
    });

    it('keeps a value that was on', async () => {
      configure({ flags: { [FLAG]: true } });
      const { flags } = await loadFlags();

      expect(flags.isEnabled(FLAG)).toBe(true);
      configure({ flags: { [FLAG]: false } });

      expect(flags.isEnabled(FLAG)).toBe(true);
      await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(false);
    });
  });

  describe('waitForFlag', () => {
    it('starts the relay by itself and waits for a slow answer', async () => {
      let answer: (response: Response) => void = () => undefined;
      installRelay(() => new Promise<Response>((resolve) => (answer = resolve)));
      configure({ flagsEndpoint: RELAY_ENDPOINT, flags: { [FLAG]: false } });
      const { flags } = await loadFlags();

      const waiting = flags.waitForFlag(FLAG, 60_000);
      await jest.requireActual<typeof import('timers/promises')>('timers/promises').setTimeout(20);
      expect(flags.isEnabled(FLAG)).toBe(false);
      answer(relayFlags({ [FLAG]: true }));

      await expect(waiting).resolves.toBe(true);
    });

    it('answers at once when the relay is ready, and leaves no timer behind', async () => {
      installRelay(async () => relayFlags({ [FLAG]: true }));
      configure({ flagsEndpoint: RELAY_ENDPOINT });
      const { flags, relay } = await loadFlags();
      await relay.connect();
      jest.useFakeTimers();

      await expect(flags.waitForFlag(FLAG, 0)).resolves.toBe(true);

      expect(jest.getTimerCount()).toBe(0);
    });

    it('answers false after the time limit and not before', async () => {
      installRelay(pending);
      configure({ flagsEndpoint: RELAY_ENDPOINT, flags: { [FLAG]: true } });
      const { flags } = await loadFlags();
      jest.useFakeTimers();
      const settled = jest.fn();

      const waiting = flags.waitForFlag(FLAG, WAIT_MS).then(settled);
      await jest.advanceTimersByTimeAsync(WAIT_MS - 1);
      expect(settled).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await waiting;

      expect(settled).toHaveBeenCalledWith(false);
    });
  });
});
