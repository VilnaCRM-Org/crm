import type { RedirectNavigationState } from '@vilnacrm/crm-platform/routes';

export interface RouterHistoryEntry {
  readonly usr?: RedirectNavigationState | null;
}
