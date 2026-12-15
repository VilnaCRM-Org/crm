const REGEX_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

class PaintPathBridgeRuleBuilder {
  constructor({ paintRoots, bridgeFile }) {
    if (paintRoots.length === 0) {
      throw new Error('paint-path-bridge-rule names no paint-path root');
    }
    if (paintRoots.includes('')) {
      throw new Error('paint-path-bridge-rule holds an empty paint-path root');
    }
    if (bridgeFile === '') {
      throw new Error('paint-path-bridge-rule names no bridge file');
    }
    this.paintRoots = paintRoots;
    this.bridgeFile = bridgeFile;
  }

  rule() {
    return {
      name: 'no-paint-path-import-di-bridge',
      comment:
        'The render path a page paints first must not REACH the component DI bridge, not ' +
        'directly and not through an intermediate shared component, hence `reachable`. The ' +
        'bridge resolves from the loaded composition root, so any path from the paint path would ' +
        'pull the whole DI graph into the chunks needed for the first paint and blow the mobile ' +
        'Lighthouse budget (issues #128, #109). The paint path keeps its sanctioned module ' +
        'singletons instead; this rule is what makes that carve-out enforced rather than merely ' +
        'documented. Each repository passes its own paint-path roots and bridge file (#419, ' +
        'Story 2.24, RP-10).',
      severity: 'error',
      from: { path: this.paintRoots.map((paintRoot) => `^${this.escape(paintRoot)}`) },
      to: { path: `^${this.escape(this.bridgeFile)}$`, reachable: true },
    };
  }

  escape(path) {
    return path.replace(REGEX_CHARACTERS, '\\$&');
  }
}

module.exports = { PaintPathBridgeRuleBuilder };
