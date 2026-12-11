import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import localization from '@/i18n/localization.json';
import AuthSkeleton from '@/modules/user/components/skeletons/auth-skeleton';
import UISkeletonText from '@/modules/user/components/skeletons/ui-skeleton-text';
import testI18n from '@tests/i18n/test-i18n';
import breakpointsTheme from '@vilnacrm/platform-module/ui/ui-breakpoints';

jest.mock('@/modules/user/components/skeletons/ui-skeleton-text', () => ({
  __esModule: true,
  default: jest.fn((props: { id?: string }) => <div id={props.id ?? 'skeleton-text'} />),
}));

describe('AuthSkeleton typography parity', () => {
  it('matches top text skeleton sizes to auth form typography', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <AuthSkeleton />
      </I18nextProvider>
    );

    expect(
      screen.getByRole('region', { name: localization.en.translation.auth.loadingForm })
    ).toBeInTheDocument();

    const calls = (UISkeletonText as unknown as jest.Mock).mock.calls.map(([props]) => props);
    const titleSkeleton = calls.find((props) => props.id === 'auth-skeleton-title');
    const subtitleSkeleton = calls.find((props) => props.id === 'auth-skeleton-subtitle');

    expect(titleSkeleton).toBeDefined();
    expect(subtitleSkeleton).toBeDefined();
    if (!titleSkeleton || !subtitleSkeleton) {
      throw new Error('Missing expected skeleton text calls');
    }

    expect(titleSkeleton).toEqual(
      expect.objectContaining({
        size: 'l',
      })
    );
    const titleSxExpected = {
      width: '7.5rem',
      height: '1.625rem',
      marginBottom: '0.375rem',
      [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: expect.objectContaining({
        height: '1.875rem',
        width: '10.3125rem',
        marginBottom: '0.9375rem',
      }),
    };
    expect(titleSkeleton.sx).toEqual([expect.objectContaining(titleSxExpected)]);

    expect(subtitleSkeleton).toEqual(
      expect.objectContaining({
        size: 'm',
      })
    );
    const subtitleSxExpected = {
      width: '17.25rem',
      height: '1.5625rem',
      [`@media (min-width:${breakpointsTheme.breakpoints.values.sm}px)`]: expect.objectContaining({
        height: '1.625rem',
        width: '18.5rem',
      }),
    };
    expect(subtitleSkeleton.sx).toEqual([expect.objectContaining(subtitleSxExpected)]);
  });
});
