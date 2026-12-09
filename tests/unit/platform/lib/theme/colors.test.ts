import contrast from '@tests/unit/utils/contrast-ratio';
import loadIsolated from '@tests/unit/utils/isolated-module';

type Colors = (typeof import('@vilnacrm/crm-platform/ui/theme/colors'))['paletteColors'];

const loadPalette = (): Promise<Colors> =>
  loadIsolated(async () => (await import('@vilnacrm/crm-platform/ui/theme/colors')).paletteColors);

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

type ColorsModule = typeof import('@vilnacrm/crm-platform/ui/theme/colors');
type CustomColors = ColorsModule['customColors'];

const loadCustomColors = (): Promise<CustomColors> =>
  loadIsolated(async () => (await import('@vilnacrm/crm-platform/ui/theme/colors')).customColors);

const loadColors = (): Promise<ColorsModule> =>
  loadIsolated(async () => import('@vilnacrm/crm-platform/ui/theme/colors'));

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
