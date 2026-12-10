import { createElement, lazy, Suspense, useState } from 'react';

import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import type {
  ShellBanner,
  ShellBannerLoad,
  ShellChunkFailureHandler,
  ShellChunkSource,
  ShellSlot,
  ShellSlotHostProps,
  ShellSlotLoad,
  ShellSlotProps,
  ShellSlotSource,
} from '@vilnacrm/platform-module/routes';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/platform-module/ui/theme/themed-chunk-loader';
import type { ComponentModule } from '@vilnacrm/platform-module/ui/theme/types';

export default class ShellSlotFactory {
  constructor(private readonly report: ShellChunkFailureHandler) {}

  public create(load: ShellSlotLoad, source: ShellSlotSource): ShellSlot {
    const loadSlot = this.loader<ShellSlotProps>(load, source);
    const { report } = this;

    return function BoundShellSlot({ layout, signOut, onAvatar }: ShellSlotHostProps) {
      const [Slot] = useState(() => lazy(loadSlot));

      return createElement(
        Suspense,
        { fallback: createElement('span', { 'aria-hidden': 'true' }) },
        createElement(Slot, { layout, signOut, onAvatar, onChunkFailure: report })
      );
    };
  }

  public banner(load: ShellBannerLoad): ShellBanner {
    const loadBanner = this.loader(load, 'app-shell:banner');

    return function BoundShellBanner() {
      const [Banner] = useState(() => lazy(loadBanner));

      return createElement(
        Suspense,
        { fallback: createElement('span', { 'aria-hidden': 'true' }) },
        createElement(Banner)
      );
    };
  }

  private loader<TProps extends object>(
    load: () => Promise<ComponentModule<TProps>>,
    source: ShellChunkSource
  ): () => Promise<ComponentModule<TProps>> {
    const loader = new ThemedChunkLoader<TProps>(
      new ChunkRetryLoader<ComponentModule<TProps>>(load),
      muiThemeShellLoader
    );
    const { report } = this;

    function EmptySlot(): null {
      return null;
    }

    return () =>
      loader.load().catch((error: unknown) => {
        report(source, error);

        return { default: EmptySlot };
      });
  }
}
