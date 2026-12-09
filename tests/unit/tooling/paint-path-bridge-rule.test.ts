// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface BridgeRule {
  readonly name: string;
  readonly comment: string;
  readonly severity: string;
  readonly from: { readonly path: readonly string[] };
  readonly to: { readonly path: string; readonly reachable: boolean };
}

interface BridgeRuleInput {
  readonly paintRoots: readonly string[];
  readonly bridgeFile: string;
}

interface BridgeRuleBuilder {
  rule(): BridgeRule;
}

interface BridgeRuleModule {
  PaintPathBridgeRuleBuilder: new (input: BridgeRuleInput) => BridgeRuleBuilder;
}

const root = resolve(__dirname, '..', '..', '..');
const BUILDER_FILE = 'config/paint-path-bridge-rule.js';
const { PaintPathBridgeRuleBuilder } = require(`../../../${BUILDER_FILE}`) as BridgeRuleModule;
const depcruise = require('../../../.dependency-cruiser.js') as {
  forbidden: readonly BridgeRule[];
};

const build = (input: BridgeRuleInput): BridgeRule => new PaintPathBridgeRuleBuilder(input).rule();

describe('PaintPathBridgeRuleBuilder (#419, Story 2.24, RP-10)', () => {
  it('builds a reach rule from the paint-path roots to the bridge file', () => {
    const rule = build({ paintRoots: ['lib/paint/'], bridgeFile: 'lib/hooks/bridge.ts' });

    expect(rule).toEqual({
      name: 'no-paint-path-import-di-bridge',
      comment: expect.stringContaining('#128'),
      severity: 'error',
      from: { path: ['^lib/paint/'] },
      to: { path: '^lib/hooks/bridge\\.ts$', reachable: true },
    });
  });

  it('anchors one pattern per root and escapes every regex character in a path', () => {
    const rule = build({
      paintRoots: ['a.b/', 'c+(d)/[e]/'],
      bridgeFile: 'x$y^z|w?.ts',
    });

    expect(rule.from.path).toEqual(['^a\\.b/', '^c\\+\\(d\\)/\\[e\\]/']);
    expect(rule.to.path).toBe('^x\\$y\\^z\\|w\\?\\.ts$');
    expect(new RegExp(rule.to.path).test('x$y^z|w?.ts')).toBe(true);
    expect(new RegExp(rule.to.path).test('x$y^z|w?.tsx')).toBe(false);
  });

  it.each<[string, BridgeRuleInput, RegExp]>([
    ['no paint-path root', { paintRoots: [], bridgeFile: 'b.ts' }, /names no paint-path root/],
    ['an empty root', { paintRoots: ['a/', ''], bridgeFile: 'b.ts' }, /empty paint-path root/],
    ['no bridge file', { paintRoots: ['a/'], bridgeFile: '' }, /names no bridge file/],
  ])('fails closed on %s', (_label, input, message) => {
    expect(() => build(input)).toThrow(message);
  });

  it('holds no repository path or alias literal, so it travels in the pack as is', () => {
    const text = readFileSync(join(root, BUILDER_FILE), 'utf8');

    expect(text).not.toMatch(/['"`^](?:src|lib|tests)\//);
    expect(text).not.toMatch(/@\/|@auth|@vilnacrm/);
  });

  it('is the rule .dependency-cruiser.js enforces, built from the crm paths', () => {
    const enforced = depcruise.forbidden.find(
      ({ name }) => name === 'no-paint-path-import-di-bridge'
    );

    expect(enforced).toEqual(
      build({
        paintRoots: ['src/modules/user/features/auth/'],
        bridgeFile: 'src/platform/hooks/use-service.ts',
      })
    );
  });
});
