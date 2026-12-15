import '@tests/unit/utils/setup-bun-dom';
import { renderHook } from '@testing-library/react';
import 'reflect-metadata';

import shellRegistrarSource from '@/config/shell-registrar-source';
import { useService } from '@vilnacrm/platform-module/di';
import containerProvider from '@vilnacrm/platform-module/di/container';
import type { ErrorHandler } from '@vilnacrm/platform-module/error-handling';
import ERROR_TOKENS from '@vilnacrm/platform-module/error-handling/tokens';

describe('useService over the shell registrar source', () => {
  it('resolves the aggregator ErrorHandler once the shell source loads', async () => {
    containerProvider.use('shell', shellRegistrarSource);
    const loaded = await containerProvider.load('shell');

    const { result } = renderHook(() => useService<ErrorHandler>(ERROR_TOKENS.ErrorHandler));

    expect(result.current).toBe(loaded.resolve(ERROR_TOKENS.ErrorHandler));
    expect(typeof result.current.handle).toBe('function');
  });
});
