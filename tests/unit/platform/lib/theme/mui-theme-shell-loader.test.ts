import MuiThemeShell from '@/platform/lib/theme/mui-theme-shell';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';

describe('muiThemeShellLoader', () => {
  it('loads the theme shell through the chunk-recovery loader', async () => {
    expect(muiThemeShellLoader).toBeInstanceOf(ChunkRetryLoader);

    await expect(muiThemeShellLoader.load()).resolves.toMatchObject({ default: MuiThemeShell });
  });
});
