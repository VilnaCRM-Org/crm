import loadIsolated from '@tests/unit/utils/isolated-module';

type PasswordStylesModule =
  typeof import('@/modules/user/features/settings/components/change-password/styles');

const loadModule = (): Promise<PasswordStylesModule> =>
  loadIsolated(
    async () => await import('@/modules/user/features/settings/components/change-password/styles')
  );

const VISUALLY_HIDDEN = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

describe('change password styles', () => {
  it('hides the hint, and the rules of an empty, unfocused, unheld new password', async () => {
    const styles = await loadModule();

    expect(styles.NEW_PASSWORD_HINT_ID).toBe('new-password-hint');
    expect(styles.NEW_PASSWORD_RULES_ID).toBe('new-password-rules');
    expect(styles.RULES_COLLAPSE_DELAY_MS).toBe(200);
    expect(styles.default).toEqual({
      hint: VISUALLY_HIDDEN,
      firstPasswordNote: {
        margin: '0 0 1rem',
        fontFamily: 'Golos',
        fontSize: '0.9375rem',
        lineHeight: '1.5625rem',
        color: '#404142',
        '@media (min-width:768px)': {
          marginBottom: '0.8125rem',
          fontSize: '1.125rem',
          lineHeight: '1.375rem',
        },
      },
      newPassword: {
        position: 'relative',
        '&[data-empty="true"]:not(:focus-within):not([data-held="true"]) #new-password-rules':
          VISUALLY_HIDDEN,
      },
    });
  });
});
