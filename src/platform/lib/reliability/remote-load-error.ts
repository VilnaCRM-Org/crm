import type {
  ErrorSeverity,
  RecoverableError,
  RecoveryStrategy,
} from '../../types/reliability/recoverable-error';

export default class RemoteLoadError extends Error implements RecoverableError {
  public readonly recoverable: boolean = true;

  public readonly strategy: RecoveryStrategy = 'reload';

  public readonly messageKey: string = 'error_boundary.chunk_load';

  public readonly severity: ErrorSeverity = 'error';

  public readonly remote: string;

  constructor(remote: string, cause: unknown) {
    super(`Remote ${remote} failed to load`, { cause });
    this.name = 'RemoteLoadError';
    this.remote = remote;
  }
}
