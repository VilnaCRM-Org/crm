import { readFileSync } from 'node:fs';
import path from 'node:path';

import loadIsolated from '@tests/unit/utils/isolated-module';
import breakpointsTheme from '@vilnacrm/platform-module/ui/ui-breakpoints';

type AppLayoutStyles = (typeof import('@/components/layouts/app-layout.styles'))['default'];

const loadStyles = (): Promise<AppLayoutStyles> =>
  loadIsolated(async () => (await import('@/components/layouts/app-layout.styles')).default);

const FROM_SIDEBAR = '@media (min-width:768px)';

const CLEARANCE = 'calc(64px + var(--app-top-overhang, 0px))';

describe('app layout styles', () => {
  it('pins the sidebar breakpoint to the toolkit md value', async () => {
    const styles = await loadStyles();

    expect(styles.sidebarBreakpoint).toBe(768);
    expect(styles.sidebarBreakpoint).toBe(breakpointsTheme.breakpoints.values.md);
  });

  it('keeps the tablet-only media query below the toolkit xl value', async () => {
    const styles = await loadStyles();
    const [, query] = Object.keys(styles.navPlaceholder).filter((key) => key.startsWith('@media'));

    expect(query).toBe(`${FROM_SIDEBAR} and (max-width:1439.95px)`);
    expect(breakpointsTheme.breakpoints.values.xl).toBe(1440);
  });

  it('draws one grid column plus the navigation column from the breakpoint', async () => {
    const styles = await loadStyles();

    expect(styles.frame).toEqual({
      flexGrow: 1,
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr)',
      gridTemplateRows: '64px 1fr auto',
      [FROM_SIDEBAR]: { gridTemplateColumns: 'auto minmax(0, 1fr)' },
    });
  });

  it('reserves a sticky 64px header slot that spans every row so it can stick', async () => {
    const styles = await loadStyles();

    expect(styles.headerSlot).toEqual({
      gridColumn: '1 / -1',
      gridRow: '1 / -1',
      alignSelf: 'start',
      position: 'sticky',
      top: 0,
      zIndex: 1100,
      boxSizing: 'border-box',
      height: '64px',
    });
  });

  it('exposes the header height the sticky slot and the first grid row share', async () => {
    const styles = await loadStyles();

    expect(styles.headerHeight).toBe('64px');
    expect(styles.headerSlot.height).toBe(styles.headerHeight);
    expect(styles.frame.gridTemplateRows).toBe(`${styles.headerHeight} 1fr auto`);
  });

  it('names the overhang property the bell notice sets on the root element', async () => {
    const styles = await loadStyles();

    expect(styles.overhangProperty).toBe('--app-top-overhang');
  });

  it('names the reveal property the bell notice sets to make room above the page', async () => {
    const styles = await loadStyles();

    expect(styles.revealProperty).toBe('--app-top-reveal');
  });

  it('places the navigation slot and shows its placeholder only from the breakpoint', async () => {
    const styles = await loadStyles();

    expect(styles.navSlot).toEqual({
      gridColumn: 1,
      gridRow: 2,
      scrollMarginTop: '64px',
      '& *': { scrollMarginTop: '64px' },
    });
    expect(styles.navPlaceholder).toEqual({
      display: 'none',
      width: '250px',
      height: '801px',
      maxHeight: 'calc(100vh - 76px)',
      [FROM_SIDEBAR]: { display: 'block' },
      [`${FROM_SIDEBAR} and (max-width:1439.95px)`]: { width: '251px', height: '1152px' },
    });
  });

  it('shares the sidebar panel block size and its inset below the header', async () => {
    const styles = await loadStyles();

    expect(styles.navInsetTop).toBe('10px');
    expect(styles.navPanel).toEqual({
      desktop: { height: '791px', maxHeight: 'calc(100vh - 86px)' },
      tablet: { height: '1142px', maxHeight: 'calc(100vh - 86px)' },
    });
  });

  it('reserves the inset plus the panel, so the column keeps its height on load', async () => {
    const styles = await loadStyles();
    const tablet = styles.navPlaceholder[`${FROM_SIDEBAR} and (max-width:1439.95px)`];

    expect(styles.navPlaceholder.height).toBe(`${10 + 791}px`);
    expect(tablet.height).toBe(`${10 + 1142}px`);
    expect(styles.navPlaceholder.maxHeight).toBe(`calc(100vh - ${86 - 10}px)`);
  });

  it('puts main in the second row, beside the navigation from the breakpoint', async () => {
    const styles = await loadStyles();

    expect(styles.main).toEqual({
      scrollMarginTop: CLEARANCE,
      '& *': { scrollMarginTop: CLEARANCE },
      gridColumn: 1,
      gridRow: 2,
      minWidth: 0,
      paddingTop: 'var(--app-top-reveal, 0px)',
      display: 'flex',
      flexDirection: 'column',
      '&:focus:not(:focus-visible)': { outline: 'none' },
      [FROM_SIDEBAR]: { gridColumn: 2 },
    });
  });

  it('puts the footer in the last row across every column', async () => {
    const styles = await loadStyles();

    expect(styles.footerArea).toEqual({
      gridColumn: '1 / -1',
      gridRow: 3,
      scrollMarginTop: CLEARANCE,
      '& *': { scrollMarginTop: CLEARANCE },
    });
    expect(styles.footerSlot).toEqual({ minHeight: '4.125rem' });
  });

  it('imports neither the toolkit breakpoint seam nor any @mui module (eager path)', () => {
    const source = readFileSync(
      path.resolve(__dirname, '../../../../src/components/layouts/app-layout.styles.ts'),
      'utf8'
    );

    expect(source).not.toContain('ui-breakpoints');
    expect(source).not.toContain('@mui/');
    expect(source).not.toMatch(/^import /m);
  });

  it('reserves the header on the content slots and leaves the header itself out', async () => {
    const styles = await loadStyles();

    expect(styles.headerSlot).not.toHaveProperty('scrollMarginTop');
    expect(styles.headerSlot).not.toHaveProperty(['& *']);
  });
});
