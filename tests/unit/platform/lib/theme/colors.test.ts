import contrast from '@tests/unit/utils/contrast-ratio';
import loadIsolated from '@tests/unit/utils/isolated-module';

type Colors = (typeof import('@vilnacrm/platform-module/ui/theme/colors'))['paletteColors'];

const loadPalette = (): Promise<Colors> =>
  loadIsolated(
    async () => (await import('@vilnacrm/platform-module/ui/theme/colors')).paletteColors
  );

describe('paletteColors.error', () => {
  it('keeps error.main for borders and adds error.text for field-error text', async () => {
    const palette = await loadPalette();

    expect(palette.error).toEqual({ main: '#DC3939', text: '#D63333' });
  });

  it('gives error.text AA contrast on white for the field errors and the banner', async () => {
    const { error } = await loadPalette();

    expect(contrast(error.text, '#FFFFFF')).toBeGreaterThanOrEqual(4.75);
  });

  it('keeps error.main above 3:1 for graphics but below 4.5:1 for text', async () => {
    const { error } = await loadPalette();

    expect(contrast(error.main, '#FFFFFF')).toBeGreaterThanOrEqual(3);
    expect(contrast(error.main, '#FFFFFF')).toBeLessThan(4.5);
  });
});

describe('paletteColors.success', () => {
  it('pins the success tokens', async () => {
    const { success } = await loadPalette();

    expect(success).toEqual({ main: '#4CAF50', text: '#2E7D32' });
  });
});

type ColorsModule = typeof import('@vilnacrm/platform-module/ui/theme/colors');
type CustomColors = ColorsModule['customColors'];

const loadCustomColors = (): Promise<CustomColors> =>
  loadIsolated(
    async () => (await import('@vilnacrm/platform-module/ui/theme/colors')).customColors
  );

const loadColors = (): Promise<ColorsModule> =>
  loadIsolated(async () => import('@vilnacrm/platform-module/ui/theme/colors'));

describe('surface tokens', () => {
  it('names the page surface and the Figma linked-tile tint', async () => {
    const { surface } = await loadCustomColors();

    expect(surface).toEqual({ page: '#FBFBFB', brandTint: '#E8F7FF' });
  });
});

describe('shell tokens', () => {
  it('holds the Figma values the palette had no token for, exactly as drawn', async () => {
    const { shell } = await loadCustomColors();

    expect(shell).toEqual({
      currentTint: 'rgba(30, 174, 255, 0.1)',
      cardShadow: '0 8px 27px rgba(49, 59, 67, 0.05)',
      popoverShadow: '0 8px 27px rgba(49, 59, 67, 0.14)',
      handleShadow: '0 4px 5px rgba(33, 39, 46, 0.12)',
      tooltipShadow: '0 6px 17px rgba(37, 42, 49, 0.07)',
      tooltipText: '#191B1E',
      scrim: 'rgba(54, 79, 93, 0.05)',
    });
  });

  it('derives the current-row tint from the primary blue at 10 % alpha', async () => {
    const {
      paletteColors: palette,
      customColors: { shell },
    } = await loadColors();
    const [red, green, blue] = [1, 3, 5].map((start) =>
      Number.parseInt(palette.primary.main.slice(start, start + 2), 16)
    );

    expect(shell.currentTint).toBe(`rgba(${red}, ${green}, ${blue}, 0.1)`);
  });

  it('keeps the current-row text and the focus ring on their existing exact tokens', async () => {
    const { paletteColors: palette, customColors: custom } = await loadColors();

    expect(palette.primary.active).toBe('#0399ED');
    expect(custom.text.dark).toBe('#1A1C1E');
  });

  it('adds no second entry for a value the palette already names', async () => {
    const { paletteColors: palette, customColors: custom } = await loadColors();
    const named = JSON.stringify({ palette, custom: { ...custom, shell: undefined } });

    Object.values(custom.shell).forEach((value) => {
      expect(named).not.toContain(value);
    });
  });
});

interface TokenTree {
  readonly [key: string]: string | TokenTree;
}

const flatten = (tree: TokenTree, prefix = ''): Record<string, string> =>
  Object.fromEntries(
    Object.entries(tree).flatMap(([key, value]) =>
      typeof value === 'string'
        ? [[`${prefix}${key}`, value]]
        : Object.entries(flatten(value, `${prefix}${key}.`))
    )
  );

describe('the whole colour token set', () => {
  it('flattens nested groups into dotted paths and drops the keys of an emptied group', () => {
    expect(flatten({ a: { b: '#1', c: { d: '#2' } }, e: '#3', f: {} })).toStrictEqual({
      'a.b': '#1',
      'a.c.d': '#2',
      e: '#3',
    });
  });

  it('pins every palette token exactly', async () => {
    const { paletteColors } = await loadColors();

    expect(flatten(paletteColors)).toStrictEqual({
      'primary.main': '#1EAEFF',
      'primary.hover': '#00A3FF',
      'primary.active': '#0399ED',
      'primary.linkHover': '#297FFF',
      'primary.linkText': '#0074B5',
      'primary.linkTextHover': '#00588A',
      'secondary.main': '#FFC01E',
      'error.main': '#DC3939',
      'error.text': '#D63333',
      'success.main': '#4CAF50',
      'success.text': '#2E7D32',
      'warning.main': '#FF9800',
      'info.main': '#2196F3',
      'border.default': '#EAECEE',
      'border.strong': '#80878A',
      'background.default': '#FFFFFF',
      'background.paper': '#F4F5F6',
      'background.subtle': '#E1E7EA',
      'shadow.subtle': '#E7E7E77D',
      'grey.50': '#969B9D',
    });
  });

  it('pins every custom token exactly', async () => {
    const { customColors } = await loadColors();

    expect(flatten(customColors)).toStrictEqual({
      'social.icon': '#1B2327',
      'brand.blue': '#1EAEFF',
      'brand.darkPrimary': '#1B2327',
      'decorative.divider': '#57595B',
      'decorative.curve': '#00A3FF',
      'decorative.diamond': '#01A6FF',
      'decorative.dot': '#0B315E',
      'decorative.dotGrid': '#E1E7EA',
      'text.primary': '#404142',
      'text.secondary': '#969B9D',
      'text.dark': '#1A1C1E',
      'text.muted': '#57595B',
      'text.heading': '#000000',
      'surface.page': '#FBFBFB',
      'surface.brandTint': '#E8F7FF',
      'digitShadow.primary': '#0E87CC',
      'digitShadow.dark': '#999999',
      'digitShadow.secondary': '#CC9300',
      'shadow.card': 'rgba(55, 64, 78, 0.07)',
      'checkbox.main': '#D0D4D8',
      'shell.currentTint': 'rgba(30, 174, 255, 0.1)',
      'shell.cardShadow': '0 8px 27px rgba(49, 59, 67, 0.05)',
      'shell.popoverShadow': '0 8px 27px rgba(49, 59, 67, 0.14)',
      'shell.handleShadow': '0 4px 5px rgba(33, 39, 46, 0.12)',
      'shell.tooltipShadow': '0 6px 17px rgba(37, 42, 49, 0.07)',
      'shell.tooltipText': '#191B1E',
      'shell.scrim': 'rgba(54, 79, 93, 0.05)',
    });
  });
});
