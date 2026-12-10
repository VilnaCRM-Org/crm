import '../setup';

import type { DependencyContainer } from 'tsyringe';

import type GraphQLUrl from '@/modules/user/lib/user-service/get-graphql-url';
import { buildAppConfigValues, buildFeatureFlagConfig, buildHttpUrl } from '@tests/builders';
import { APP_CONFIG_ELEMENT_ID } from '@vilnacrm/platform-module/runtime-config';
import type featureFlags from '@vilnacrm/platform-module/runtime-config/feature-flag-service';
import type {
  AppConfigReader,
  AppConfigValues,
} from '@vilnacrm/platform-module/runtime-config/types';

const PROBE_FLAG = 'probeFlag';

type FeatureFlagService = typeof featureFlags;

type RuntimeGraph = {
  container: DependencyContainer;
  tokens: { appConfig: symbol; featureFlagService: symbol; graphQlUrl: symbol };
  singletons: { appConfig: AppConfigReader; featureFlagService: FeatureFlagService };
};

describe('runtime configuration Integration', () => {
  const ORIGINAL_ENV = { ...process.env };

  const renderRuntimeConfig = (json: string): void => {
    const block = document.createElement('script');
    block.id = APP_CONFIG_ELEMENT_ID;
    block.type = 'application/json';
    block.textContent = json;
    document.head.appendChild(block);
  };

  const loadRuntimeGraph = async (): Promise<RuntimeGraph> => {
    const { default: container } = await import('@tests/utils/shell-container');
    const tokensModule = await import('@vilnacrm/platform-module/runtime-config/tokens');
    const RUNTIME_TOKENS = tokensModule.default;
    const { default: AUTH_TOKENS } = await import('@/modules/user/config/tokens');
    const { default: runtimeConfigRegistrar } =
      await import('@vilnacrm/platform-module/runtime-config/di');
    const registrarOnly = container.createChildContainer();
    runtimeConfigRegistrar.register(registrarOnly);
    const appConfig = registrarOnly.resolve<AppConfigReader>(RUNTIME_TOKENS.AppConfig);
    const featureFlagService = registrarOnly.resolve<FeatureFlagService>(
      RUNTIME_TOKENS.FeatureFlagService
    );

    return {
      container,
      tokens: {
        appConfig: RUNTIME_TOKENS.AppConfig,
        featureFlagService: RUNTIME_TOKENS.FeatureFlagService,
        graphQlUrl: AUTH_TOKENS.GraphQLUrl,
      },
      singletons: { appConfig, featureFlagService },
    };
  };

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
    document.getElementById(APP_CONFIG_ELEMENT_ID)?.remove();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    process.env = { ...ORIGINAL_ENV };
    document.getElementById(APP_CONFIG_ELEMENT_ID)?.remove();
  });

  it('registers the runtime configuration singletons in the real container', async () => {
    const { container, tokens, singletons } = await loadRuntimeGraph();

    expect(container.resolve<AppConfigReader>(tokens.appConfig)).toBe(singletons.appConfig);
    expect(container.resolve<AppConfigReader>(tokens.appConfig)).toBe(
      container.resolve<AppConfigReader>(tokens.appConfig)
    );
    expect(container.resolve<FeatureFlagService>(tokens.featureFlagService)).toBe(
      singletons.featureFlagService
    );
    expect(container.resolve<FeatureFlagService>(tokens.featureFlagService)).toBe(
      container.resolve<FeatureFlagService>(tokens.featureFlagService)
    );
  });

  it('exposes empty configuration and no flags when no block is rendered', async () => {
    const { container, tokens } = await loadRuntimeGraph();
    const { default: appConfigSource } = await import('@vilnacrm/platform-module/runtime-config');
    const appConfig = container.resolve<AppConfigReader>(tokens.appConfig);
    const flags = container.resolve<FeatureFlagService>(tokens.featureFlagService);

    const parse = jest.fn<AppConfigValues, [unknown]>(() => ({}));

    appConfigSource.validated(parse);

    expect(parse).toHaveBeenCalledWith({});
    expect(appConfig.get()).toEqual(buildAppConfigValues());
    expect(appConfig.apiBaseUrl()).toBeUndefined();
    expect(appConfig.graphqlUrl()).toBeUndefined();
    expect(flags.names()).toEqual({ items: [] });
    expect(flags.isEnabled(PROBE_FLAG as never)).toBeUndefined();
    expect(flags.snapshot()).toEqual({});
    expect(appConfigSource.url('apiBaseUrl')).toBeUndefined();
  });

  it('resolves the GraphQL url from the container using the build-time environment', async () => {
    const buildTimeUrl = buildHttpUrl('/graphql');
    process.env.REACT_APP_GRAPHQL_URL = buildTimeUrl;

    const { container, tokens } = await loadRuntimeGraph();

    expect(container.resolve<GraphQLUrl>(tokens.graphQlUrl).resolve()).toBe(buildTimeUrl);
  });

  it('lets a rendered block override the build-time urls', async () => {
    const apiBaseUrl = buildHttpUrl();
    const graphqlUrl = buildHttpUrl('/graphql');
    process.env.REACT_APP_GRAPHQL_URL = buildHttpUrl('/build-time-graphql');
    renderRuntimeConfig(
      JSON.stringify(buildAppConfigValues({ apiBaseUrl, graphqlUrl, flags: {} }))
    );

    const { container, tokens } = await loadRuntimeGraph();
    const { default: appConfigSource } = await import('@vilnacrm/platform-module/runtime-config');
    const appConfig = container.resolve<AppConfigReader>(tokens.appConfig);

    expect(appConfig.get()).toEqual({ apiBaseUrl, graphqlUrl, flags: {} });
    expect(appConfig.apiBaseUrl()).toBe(apiBaseUrl);
    expect(container.resolve<GraphQLUrl>(tokens.graphQlUrl).resolve()).toBe(graphqlUrl);
    expect(container.resolve<FeatureFlagService>(tokens.featureFlagService).snapshot()).toEqual({});
    expect(appConfigSource.url('apiBaseUrl')).toBe(apiBaseUrl);
  });

  // The paint path reads endpoints before the zod layer loads, so a block that reached the
  // document without passing through the container entrypoint must not hand a non-http(s) value
  // to fetch: the container-free reader treats it as absent instead.
  // 'not-a-url' fails to parse at all; 'javascript:alert(1)' parses but carries a scheme no HTTP
  // client can use. Both must be treated as absent rather than handed to fetch.
  it.each(['not-a-url', 'javascript:alert(1)'])(
    'ignores the runtime api base url %s on the container-free path',
    async (apiBaseUrl) => {
      renderRuntimeConfig(JSON.stringify({ apiBaseUrl }));

      const { default: appConfigSource } = await import('@vilnacrm/platform-module/runtime-config');

      expect(appConfigSource.url('apiBaseUrl')).toBeUndefined();
      // The same value is a hard failure once the validated layer loads.
      await expect(import('@/config/dependency-injection-config')).rejects.toThrow(
        /Invalid runtime configuration[\s\S]*apiBaseUrl/
      );
    }
  );

  it('accepts the empty flags object the committed block ships', async () => {
    renderRuntimeConfig(buildFeatureFlagConfig({}));

    const { container, tokens } = await loadRuntimeGraph();

    expect(container.resolve<AppConfigReader>(tokens.appConfig).get()).toEqual({ flags: {} });
  });

  it('names each declared flag through the container-resolved service', async () => {
    renderRuntimeConfig(buildFeatureFlagConfig({}));

    const { container, tokens } = await loadRuntimeGraph();
    const flags = container.resolve<FeatureFlagService>(tokens.featureFlagService);
    jest.spyOn(Object, 'keys').mockReturnValueOnce([PROBE_FLAG]);

    expect(flags.names()).toEqual({ items: [{ name: PROBE_FLAG }] });
  });

  it('reads flag values through the container-resolved service on every call', async () => {
    renderRuntimeConfig(buildFeatureFlagConfig({}));

    const { container, tokens } = await loadRuntimeGraph();
    const flags = container.resolve<FeatureFlagService>(tokens.featureFlagService);
    jest.spyOn(flags, 'names').mockReturnValue({ items: [{ name: PROBE_FLAG as never }] });
    document.getElementById(APP_CONFIG_ELEMENT_ID)?.remove();
    renderRuntimeConfig(buildFeatureFlagConfig({ [PROBE_FLAG]: true }));

    expect(flags.isEnabled(PROBE_FLAG as never)).toBe(true);
    expect(flags.snapshot()).toEqual({ [PROBE_FLAG]: true });
  });

  it('fails fast when the rendered block declares a flag the build no longer knows', async () => {
    renderRuntimeConfig(buildFeatureFlagConfig({ retiredFlag: true }));

    await expect(import('@/config/dependency-injection-config')).rejects.toThrow(
      /Invalid runtime configuration[\s\S]*retiredFlag/
    );
  });

  it('fails fast when the rendered block violates the schema', async () => {
    renderRuntimeConfig(JSON.stringify({ graphqlUrl: 'not-a-url' }));

    await expect(import('@/config/dependency-injection-config')).rejects.toThrow(
      /Invalid runtime configuration/
    );
  });

  it('fails fast when the rendered block is not valid JSON', async () => {
    renderRuntimeConfig('{ "flags": ');

    await expect(import('@/config/dependency-injection-config')).rejects.toThrow(
      /does not contain valid JSON/
    );
  });

  it('fails fast when the rendered block is not a JSON object', async () => {
    renderRuntimeConfig(JSON.stringify([{ apiBaseUrl: buildHttpUrl() }]));

    await expect(import('@/config/dependency-injection-config')).rejects.toThrow(
      /must contain a JSON object/
    );
  });

  it('load() rejects a malformed block', async () => {
    renderRuntimeConfig('{ "flags": ');
    const { default: appConfigSource } = await import('@vilnacrm/platform-module/runtime-config');

    expect(() => appConfigSource.load()).toThrow(/does not contain valid JSON/);
  });

  it('load() accepts a well-formed block', async () => {
    renderRuntimeConfig(JSON.stringify(buildAppConfigValues()));
    const { default: appConfigSource } = await import('@vilnacrm/platform-module/runtime-config');

    expect(() => appConfigSource.load()).not.toThrow();
  });
});
