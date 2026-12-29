import '../setup';

import { HttpResponse, delay, http } from 'msw';
import type { DependencyContainer } from 'tsyringe';

import type { FeatureFlagService } from '@/config/runtime/feature-flag-service';
import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';
import { RELAY_ENDPOINT } from '@tests/utils/flag-relay';

import server from '../mocks/server';

const EVALUATE_URL = `${RELAY_ENDPOINT}/ofrep/v1/evaluate/flags`;
const FLAG = 'probeFlag' as never;
const WAIT_MS = 5000;

const loadFlags = async (): Promise<FeatureFlagService> => {
  const { default: container }: { default: DependencyContainer } =
    await import('@/config/dependency-injection-config');
  const { default: RUNTIME_TOKENS } = await import('@/config/runtime/tokens');

  return container.resolve<FeatureFlagService>(RUNTIME_TOKENS.FeatureFlagService);
};

describe('flag relay Integration', () => {
  beforeEach(() => {
    jest.resetModules();
    Reflect.deleteProperty(globalThis, Symbol.for('@openfeature/web-sdk/api'));
    window.sessionStorage.clear();
    // The probe flag is not in the schema of the app, so the block holds the endpoint only.
    writeConfigBlock(JSON.stringify({ flagsEndpoint: RELAY_ENDPOINT }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    clearConfigBlock();
  });

  it('connects when the container loads and serves the value of the relay', async () => {
    const contexts: unknown[] = [];
    server.use(
      http.post(EVALUATE_URL, async ({ request }) => {
        contexts.push(await request.json());
        return HttpResponse.json({ flags: [{ key: FLAG, value: true }] });
      })
    );
    const flags = await loadFlags();

    await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(true);
    await expect(flags.waitForFlag('unknownFlag' as never, WAIT_MS)).resolves.toBeUndefined();

    expect(flags.isEnabled(FLAG)).toBe(true);
    expect(contexts).toEqual([{ context: { targetingKey: expect.any(String), app: 'crm' } }]);
  });

  it('keeps the targeting key of the session on the next page', async () => {
    const keys: string[] = [];
    server.use(
      http.post(EVALUATE_URL, async ({ request }) => {
        const body = (await request.json()) as { context: { targetingKey: string } };
        keys.push(body.context.targetingKey);
        return HttpResponse.json({ flags: [] });
      })
    );

    await (await loadFlags()).waitForFlag(FLAG, WAIT_MS);
    jest.resetModules();
    Reflect.deleteProperty(globalThis, Symbol.for('@openfeature/web-sdk/api'));
    await (await loadFlags()).waitForFlag(FLAG, WAIT_MS);

    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it('asks the relay even when the session storage is blocked', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    server.use(
      http.post(EVALUATE_URL, () => HttpResponse.json({ flags: [{ key: FLAG, value: true }] }))
    );

    await expect((await loadFlags()).waitForFlag(FLAG, WAIT_MS)).resolves.toBe(true);
  });

  it('answers false when the relay is unreachable', async () => {
    server.use(http.post(EVALUATE_URL, () => HttpResponse.error()));

    await expect((await loadFlags()).waitForFlag(FLAG, WAIT_MS)).resolves.toBe(false);
  });

  it('answers false when the relay is slower than the caller can wait', async () => {
    server.use(
      http.post(EVALUATE_URL, async () => {
        await delay(200);
        return HttpResponse.json({ flags: [{ key: FLAG, value: true }] });
      })
    );
    const flags = await loadFlags();

    await expect(flags.waitForFlag(FLAG, 1)).resolves.toBe(false);
    await expect(flags.waitForFlag(FLAG, WAIT_MS)).resolves.toBe(true);
  });
});
