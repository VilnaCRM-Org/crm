import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

export interface RouterHistoryEntry {
  readonly usr?: RedirectNavigationState | null;
}
