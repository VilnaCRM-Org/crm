import type { UiError } from '@vilnacrm/crm-platform/error-handling';

export interface MappingFailure {
  ok: false;
  error: UiError;
}
