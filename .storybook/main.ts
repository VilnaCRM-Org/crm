import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { StorybookConfig } from '@storybook/react-webpack5';

import { PlatformStagingAliasReader } from '../scripts/platform-staging-aliases.ts';

const resolvePackage = (specifier: string): string => fileURLToPath(import.meta.resolve(specifier));

const platformAliasReader = new PlatformStagingAliasReader(path.resolve(import.meta.dirname, '..'));
const platformAliases = platformAliasReader.bundlerAliases(platformAliasReader.exportsMap());

const SVG_PATTERN = /\.svg$/;

const hasTestProperty = (rule: unknown): rule is { test: unknown } =>
  typeof rule === 'object' && rule !== null && 'test' in rule;

type WebpackRule = NonNullable<
  NonNullable<Awaited<ReturnType<NonNullable<StorybookConfig['webpackFinal']>>>['module']>['rules']
>[number];

const handlesSvg = (rule: unknown): rule is Extract<WebpackRule, object> & { test: RegExp } =>
  hasTestProperty(rule) && rule.test instanceof RegExp && rule.test.test('icon.svg');

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|ts|tsx)'],
  addons: ['@storybook/addon-links', '@storybook/addon-docs'],
  framework: {
    name: '@storybook/react-webpack5',
    options: {},
  },
  typescript: { check: false },
  env: (config) => ({
    ...config,
    REACT_APP_MAIN_LANGUAGE: process.env.REACT_APP_MAIN_LANGUAGE ?? 'uk',
    REACT_APP_FALLBACK_LANGUAGE: process.env.REACT_APP_FALLBACK_LANGUAGE ?? 'en',
  }),
  webpackFinal: async (config) => {
    config.module = config.module || {};
    const rules = (config.module.rules || []).map((rule) =>
      handlesSvg(rule)
        ? {
            ...rule,
            exclude: rule.exclude === undefined ? SVG_PATTERN : [rule.exclude, SVG_PATTERN].flat(),
          }
        : rule
    );
    config.module.rules = rules;

    rules.push(
      {
        test: /\.(ts|tsx)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: resolvePackage('babel-loader'),
            options: {
              presets: [
                resolvePackage('@babel/preset-env'),
                [resolvePackage('@babel/preset-react'), { runtime: 'automatic' }],
                resolvePackage('@babel/preset-typescript'),
              ],
              plugins: [
                resolvePackage('babel-plugin-transform-typescript-metadata'),
                [resolvePackage('@babel/plugin-proposal-decorators'), { version: 'legacy' }],
              ],
            },
          },
        ],
      },
      {
        test: SVG_PATTERN,
        use: [
          {
            loader: resolvePackage('@svgr/webpack'),
            options: { exportType: 'named', namedExport: 'ReactComponent', ref: true, svgo: true },
          },
          { loader: path.resolve(import.meta.dirname, 'svg-url-loader.cjs') },
        ],
      }
    );

    config.resolve = config.resolve || {};
    config.resolve.extensions = Array.from(
      new Set([...(config.resolve.extensions || []), '.ts', '.tsx'])
    );
    config.resolve.alias = {
      ...config.resolve.alias,
      ...platformAliases,
      '@': path.resolve(import.meta.dirname, '../src'),
      '@auth': path.resolve(import.meta.dirname, '../src/modules/user/features/auth'),
      '@stories': import.meta.dirname,
    };

    return config;
  },
  docs: {},
};

export default config;
