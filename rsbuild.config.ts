import * as fs from 'fs';
import * as path from 'path';

import { defineConfig, loadEnv } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginSvgr } from '@rsbuild/plugin-svgr';
import { BundleAnalyzerPlugin } from 'webpack-bundle-analyzer';

import {
  authFormsCacheGroup,
  authFormsVendorsCacheGroup,
  authPageVendorsCacheGroup,
} from './scripts/auth-forms-chunk-group';
import { PlatformStagingAliasReader } from './scripts/platform-staging-aliases';
import {
  documentHeaders,
  loadPolicy,
  originsFromEnv,
  responseHeaders,
} from './scripts/security-headers';
import { pluginSpaFallbackDocument } from './scripts/spa-fallback-document-plugin';

const platformAliasReader = new PlatformStagingAliasReader(__dirname);
const platformAliases = platformAliasReader.bundlerAliases(platformAliasReader.exportsMap());

const mode = process.env.NODE_ENV || 'production';
const isDev = mode === 'development';
const isAnalyze = process.env.ANALYZE === 'true';

// Read before loadEnv: it merges EVERY key of the `.env*` files into process.env, not just the
// `REACT_APP_` prefixed ones. Reading afterwards would let an untracked `.env.local` supply the
// opt-in and compile the test-only auth seed into a deployable bundle (issue #158). The flag is
// a build-environment input — the Dockerfile's test-harness stage — and never a dotenv key.
const preloadedAuthSeedOptIn = process.env.ENABLE_PRELOADED_AUTH_TOKEN_SEED ?? '';

const { publicVars } = loadEnv({ mode, prefixes: ['REACT_APP_'] });

// The dev server emits the same header baseline the production serve.json is generated from
// (issue #113), so a CSP regression surfaces on `make start` rather than on the deployed image.
// loadEnv has merged the dotenv files into process.env by now, so reading the origins from
// process.env picks up a shell override exactly as the bundle's inlined value does. HMR is a
// same-origin WebSocket, which `'self'` already admits under CSP Level 3.
const securityHeaderPolicy = loadPolicy();
const { connectSrcFromEnv, imgSrcFromEnv } = securityHeaderPolicy.contentSecurityPolicy;
const devSecurityHeaders = Object.fromEntries(
  [
    ...responseHeaders(securityHeaderPolicy),
    ...documentHeaders(
      securityHeaderPolicy,
      originsFromEnv(connectSrcFromEnv.build, process.env),
      originsFromEnv(imgSrcFromEnv.build, process.env)
    ),
  ].map(({ key, value }) => [key, value])
);

const performanceBudget = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'config/performance-budget.json'), 'utf8')
) as { raw?: { maxInitialEntrypointBytes?: number; maxAssetBytes?: number } };

// Fail fast instead of silently falling back to Rspack's 500000-byte default: an absent or
// malformed budget would leave the build gate weaker than the documented limit (issue #117).
const requireBudget = (value: unknown, key: string): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(
      `config/performance-budget.json: "${key}" must be a positive number, got ${String(value)}. ` +
        'Refusing to build with an unenforced size budget.'
    );
  }
  return value;
};

const browserSupport = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'config/browser-support.json'), 'utf8')
) as { polyfill?: unknown };

// The allowed modes are read from the policy's own schema rather than repeated here. The gate in
// `scripts/ci/browser-support.ts` keeps its own list for purity, and a unit test pins that list
// to this same enum, so the three cannot drift apart silently.
const browserSupportSchema = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'config/browser-support.schema.json'), 'utf8')
) as { properties?: { polyfill?: { enum?: unknown } } };

const polyfillModes = browserSupportSchema.properties?.polyfill?.enum;

// The declared browser matrix and the polyfill decision are one choice (issue #153): an absent
// or unknown mode would silently fall back to RSBuild's default and break the promise the
// README publishes. `make check-browser-support` reconciles both against the same policy file.
const requirePolyfillMode = (value: unknown): 'off' | 'usage' | 'entry' => {
  if (!Array.isArray(polyfillModes) || polyfillModes.length === 0) {
    throw new Error(
      'config/browser-support.schema.json: "properties.polyfill.enum" must list the allowed ' +
        'modes. Refusing to build without a validated polyfill decision.'
    );
  }
  if (!polyfillModes.includes(value)) {
    throw new Error(
      `config/browser-support.json: "polyfill" must be one of ${polyfillModes.join(', ')}, got ` +
        `${String(value)}. Refusing to build against an undeclared browser matrix.`
    );
  }
  return value as 'off' | 'usage' | 'entry';
};

const browserSupportPolyfill = requirePolyfillMode(browserSupport.polyfill);

const maxEntrypointSize = requireBudget(
  performanceBudget.raw?.maxInitialEntrypointBytes,
  'raw.maxInitialEntrypointBytes'
);
const maxAssetSize = requireBudget(performanceBudget.raw?.maxAssetBytes, 'raw.maxAssetBytes');

const isScriptOrStyleAsset = (assetFilename: string): boolean =>
  /\.(?:js|css)$/.test(assetFilename);

const analyzerPlugins = isAnalyze
  ? [
      new BundleAnalyzerPlugin({
        analyzerMode: 'static',
        reportFilename: 'bundle-report.html',
        openAnalyzer: false,
        generateStatsFile: true,
        statsFilename: 'bundle-stats.json',
      }),
    ]
  : [];

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginSvgr({
      mixedImport: true,
      svgrOptions: {
        exportType: 'named',
        namedExport: 'ReactComponent',
        ref: true,
        svgo: true,
      },
    }),
    pluginSpaFallbackDocument(),
  ],
  html: {
    template: './public/index.html',
  },
  server: {
    host: '0.0.0.0',
    headers: devSecurityHeaders,
  },
  dev: {
    lazyCompilation: true,
  },
  splitChunks: {
    preset: 'default',
    cacheGroups: {
      authFormsVendors: authFormsVendorsCacheGroup(),
      authForms: authFormsCacheGroup(),
      authPageVendors: authPageVendorsCacheGroup(),
    },
  },
  performance: {
    buildCache: true,
    printFileSize: true,
    removeConsole: !isDev,
  },
  output: {
    inlineStyles: !isDev,
    polyfill: browserSupportPolyfill,
    filename: {
      font: '[name].[contenthash][ext]',
    },
    sourceMap: {
      js: isDev ? 'cheap-module-source-map' : 'hidden-source-map',
      css: isDev,
    },
  },
  tools: {
    rspack: {
      plugins: analyzerPlugins,
      resolve: {
        alias: {
          ...platformAliases,
          '@': path.resolve(__dirname, 'src'),
          '@auth': path.resolve(__dirname, 'src/modules/user/features/auth'),
        },
      },
      experiments: {
        nativeWatcher: true,
      },
      performance: {
        hints: isDev ? false : 'error',
        maxEntrypointSize,
        maxAssetSize,
        assetFilter: isScriptOrStyleAsset,
      },
    },
    swc: {
      jsc: {
        parser: {
          syntax: 'typescript',
          tsx: true,
          decorators: true,
        },
        transform: {
          legacyDecorator: true,
          decoratorMetadata: true,
          useDefineForClassFields: false,
        },
      },
    },
  },
  source: {
    decorators: { version: 'legacy' },
    define: {
      ...publicVars,
      // src/config/env/preloaded-auth-token.ts branches on this; the folded constant is what
      // strips the test-only auth seed from deployable bundles. Dropping the define leaves a
      // runtime `process` read that throws in the browser (issue #158).
      'process.env.ENABLE_PRELOADED_AUTH_TOKEN_SEED': JSON.stringify(preloadedAuthSeedOptIn),
    },
  },
});
