import { lazy } from 'react';

import type ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import type {
  ShellBanner,
  ShellBannerLoad,
  ShellChunkFailureHandler,
} from '@vilnacrm/platform-module/routes';

import type { ProtectedLayoutModule } from './types/protected-layout';

class ProtectedBannerLoader {
  public create(
    chunk: ChunkRetryLoader<ProtectedLayoutModule>,
    report: ShellChunkFailureHandler,
    load: ShellBannerLoad
  ): ShellBanner {
    return lazy(() =>
      chunk.load().then(({ ShellSlotFactory }) => ({
        default: new ShellSlotFactory(report).banner(load),
      }))
    );
  }
}

export default new ProtectedBannerLoader();
