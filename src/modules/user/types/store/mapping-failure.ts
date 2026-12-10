import type { UiError } from '@vilnacrm/platform-module/error-handling';

export interface MappingFailure {
  ok: false;
  error: UiError;
}
