import { container } from 'tsyringe';

import type AuthErrorFactoryClass from '@auth/repositories/auth-error-factory';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { ApiError } from '@vilnacrm/platform-module/api-errors';
import type { ConflictError as ConflictErrorClass } from '@vilnacrm/platform-module/api-errors';
import errorsRegistrar from '@vilnacrm/platform-module/error-parsing/di';
import ERROR_UTILS_TOKENS from '@vilnacrm/platform-module/error-parsing/tokens';
import type { ErrorParser } from '@vilnacrm/platform-module/error-parsing/types';

const UI_ERROR = { displayMessage: 'Boom', retryable: true };

const errorsContainer = container.createChildContainer();
errorsRegistrar.register(errorsContainer);
const parser = errorsContainer.resolve<ErrorParser>(ERROR_UTILS_TOKENS.ErrorParser);

const resolveParser = async (): Promise<ErrorParser> => {
  const { container } = await import('tsyringe');
  const { default: errorsRegistrar } = await import('@vilnacrm/platform-module/error-parsing/di');
  const { default: ERROR_UTILS_TOKENS } =
    await import('@vilnacrm/platform-module/error-parsing/tokens');
  const errors = container.createChildContainer();
  errorsRegistrar.register(errors);
  return errors.resolve<ErrorParser>(ERROR_UTILS_TOKENS.ErrorParser);
};

// KIND_BY_CODE is a module-level map, so the module is evaluated inside the test body to keep a
// mutant in it reachable by an assertion (issue #171).
const loadFactory = (): Promise<AuthErrorFactoryClass> =>
  loadIsolated(async () => {
    const { default: AuthErrorFactory } = await import('@auth/repositories/auth-error-factory');
    return new AuthErrorFactory(parser);
  });

interface IsolatedConflict {
  readonly factory: AuthErrorFactoryClass;
  readonly Conflict: typeof ConflictErrorClass;
}

// The factory and the parser recognise the error classes of their own module registry, so the
// error is built from the same isolated load.
const loadWithConflict = (): Promise<IsolatedConflict> =>
  loadIsolated(async () => {
    const { default: AuthErrorFactory } = await import('@auth/repositories/auth-error-factory');
    const { ConflictError } = await import('@vilnacrm/platform-module/api-errors');
    return { factory: new AuthErrorFactory(await resolveParser()), Conflict: ConflictError };
  });

describe('AuthErrorFactory', () => {
  it('reports an unknown kind when no originating error is supplied', async () => {
    const factory = await loadFactory();

    expect(factory.fromUiError(UI_ERROR)).toEqual({
      kind: 'unknown',
      displayMessage: 'Boom',
      retryable: true,
    });
  });

  it.each([
    ['AUTHENTICATION_ERROR', 'authentication'],
    ['AUTH_INVALID', 'authentication'],
    ['VALIDATION_ERROR', 'validation'],
    ['CONFLICT_ERROR', 'conflict'],
    ['SERVER_ERROR', 'server'],
    ['SERVICE_UNAVAILABLE_ERROR', 'server'],
    ['RATE_LIMITED', 'server'],
    ['NETWORK_ERROR', 'network'],
    ['TIMEOUT', 'network'],
  ])('classifies the %s api error as kind %s', async (code, kind) => {
    const factory = await loadFactory();

    expect(factory.fromUiError(UI_ERROR, new ApiError({ code, message: code }))).toMatchObject({
      kind,
    });
  });

  it('keeps the http status of the originating api error', async () => {
    const factory = await loadFactory();
    const cause = new ApiError({ code: 'RATE_LIMITED', message: 'slow down', status: 429 });

    expect(factory.fromUiError(UI_ERROR, cause)).toEqual({
      kind: 'server',
      displayMessage: 'Boom',
      retryable: true,
      status: 429,
    });
  });

  it('classifies an unauthorized response by its parsed http code and status', async () => {
    const factory = await loadFactory();

    expect(factory.fromUiError(UI_ERROR, new Response(null, { status: 401 }))).toMatchObject({
      kind: 'authentication',
      status: 401,
    });
  });

  it('falls back to unknown for an error the parser cannot classify', async () => {
    const factory = await loadFactory();

    expect(factory.fromUiError(UI_ERROR, new Error('plain'))).toEqual({
      kind: 'unknown',
      displayMessage: 'Boom',
      retryable: true,
    });
  });

  it('ignores a non-numeric status on the originating error', async () => {
    const factory = await loadFactory();

    const built = factory.fromUiError(UI_ERROR, { status: '429' });

    expect(Object.hasOwn(built, 'status')).toBe(false);
  });

  it('omits the status when the originating error carries none', async () => {
    const factory = await loadFactory();
    const cause = new ApiError({ code: 'SERVER_ERROR', message: 'x' });
    const built = factory.fromUiError(UI_ERROR, cause);

    expect(Object.hasOwn(built, 'status')).toBe(false);
  });

  it('names the conflicting field of a conflict as an issue', async () => {
    const { factory, Conflict } = await loadWithConflict();

    expect(factory.fromUiError(UI_ERROR, new Conflict('taken', 'email'))).toStrictEqual({
      kind: 'conflict',
      displayMessage: 'Boom',
      retryable: true,
      status: 409,
      issues: [{ path: 'email', message: 'taken' }],
    });
  });

  it('omits the issues of a conflict that names no field', async () => {
    const { factory, Conflict } = await loadWithConflict();

    const built = factory.fromUiError(UI_ERROR, new Conflict('taken'));

    expect(built.kind).toBe('conflict');
    expect(Object.hasOwn(built, 'issues')).toBe(false);
  });

  it('omits the issues of an error that is not a conflict, whatever it carries', async () => {
    const { factory } = await loadWithConflict();
    const cause = Object.assign(new ApiError({ code: 'VALIDATION_ERROR', message: 'x' }), {
      field: 'email',
    });

    expect(Object.hasOwn(factory.fromUiError(UI_ERROR, cause), 'issues')).toBe(false);
  });
});
