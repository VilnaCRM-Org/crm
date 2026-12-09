import { lazy } from 'react';

import type ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';
import type {
  ShellBanner,
  ShellBannerLoad,
  ShellChunkFailureHandler,
} from '@vilnacrm/crm-platform/routes';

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
