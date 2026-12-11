import '@tests/unit/utils/setup-bun-dom';
import { renderHook } from '@testing-library/react';
import 'reflect-metadata';
import { injectable } from 'tsyringe';

import ERROR_REPORTING_TOKENS from '@/platform/lib/error-reporting/tokens';
import useServiceDefault, { useService } from '@vilnacrm/platform-module/di';
import containerProvider from '@vilnacrm/platform-module/di/container';
import type { ErrorReporter } from '@vilnacrm/platform-module/error-reporting';

import * as platformTest from '../../../integration/platform/helpers/platform-test-container';

@injectable()
class Greeter {
  public greet(): string {
    return 'real';
  }
}

describe('useService', () => {
  beforeAll(async () => {
    containerProvider.use('shell', platformTest.platformTestRegistrarSource);
    await containerProvider.load('shell');
  });

  it('resolves an instance registered by the loaded source', () => {
    const { result } = renderHook(() =>
      useService<ErrorReporter>(ERROR_REPORTING_TOKENS.ErrorReporter)
    );

    expect(typeof result.current.report).toBe('function');
  });

  it('memoizes on the token so a re-render does not re-resolve', () => {
    const token = Symbol('TransientGreeter');
    containerProvider.current().register(token, { useClass: Greeter });

    const { result, rerender } = renderHook(() => useService<Greeter>(token));
    const first = result.current;
    rerender();

    expect(containerProvider.current().resolve<Greeter>(token)).not.toBe(first);
    expect(result.current).toBe(first);
  });

  it('re-resolves when the token changes', () => {
    const first = Symbol('FirstGreeter');
    const second = Symbol('SecondGreeter');
    containerProvider.current().register(first, { useValue: new Greeter() });
    containerProvider.current().register(second, { useValue: new Greeter() });

    const { result, rerender } = renderHook(({ token }) => useService<Greeter>(token), {
      initialProps: { token: first as symbol },
    });
    const initial = result.current;
    rerender({ token: second });

    expect(result.current).not.toBe(initial);
    expect(result.current).toBe(containerProvider.current().resolve<Greeter>(second));
  });

  it('returns a mock registered against the token through the default export', () => {
    const token = Symbol('MockableGreeter');
    const mock = { greet: jest.fn(() => 'mocked') };
    containerProvider.current().register(token, { useValue: mock });

    const { result } = renderHook(() => useServiceDefault<Greeter>(token));

    expect(result.current.greet()).toBe('mocked');
    expect(mock.greet).toHaveBeenCalledTimes(1);
  });
});
