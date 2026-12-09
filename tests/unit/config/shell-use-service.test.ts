import '@tests/unit/utils/setup-bun-dom';
import { renderHook } from '@testing-library/react';
import 'reflect-metadata';

import shellRegistrarSource from '@/config/shell-registrar-source';
import ERROR_REPORTING_TOKENS from '@/platform/lib/error-reporting/tokens';
import { useService } from '@vilnacrm/crm-platform/di';
import containerProvider from '@vilnacrm/crm-platform/di/container';
import type { ErrorReporter } from '@vilnacrm/crm-platform/error-reporting';

describe('useService over the shell registrar source', () => {
  it('resolves the aggregator ErrorReporter once the shell source loads', async () => {
    containerProvider.use('shell', shellRegistrarSource);
    const loaded = await containerProvider.load('shell');

    const { result } = renderHook(() =>
      useService<ErrorReporter>(ERROR_REPORTING_TOKENS.ErrorReporter)
    );

    expect(result.current).toBe(loaded.resolve(ERROR_REPORTING_TOKENS.ErrorReporter));
    expect(typeof result.current.report).toBe('function');
  });
});
