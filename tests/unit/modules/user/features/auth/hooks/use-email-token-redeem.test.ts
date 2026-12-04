import { renderHook } from '@testing-library/react';

import useEmailTokenRedeem from '@auth/hooks/use-email-token-redeem';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import emailTokenRedeemHandler from '@auth/utils/email-token-redeem-handler';
import { buildEmailToken } from '@tests/builders';

const REDEEMED: EmailTokenOutcome = { kind: 'redeemed' };

describe('useEmailTokenRedeem', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each<EmailTokenAction>(['confirm_email', 'confirm_email_change', 'cancel_email_change'])(
    'redeems the token for %s through the container-free handler',
    async (action) => {
      const redeem = jest.spyOn(emailTokenRedeemHandler, 'redeem').mockResolvedValue(REDEEMED);
      const token = buildEmailToken();
      const { result } = renderHook(() => useEmailTokenRedeem(action));

      await expect(result.current(token)).resolves.toBe(REDEEMED);

      expect(redeem).toHaveBeenCalledTimes(1);
      expect(redeem).toHaveBeenCalledWith(action, token);
      expect(redeem.mock.contexts[0]).toBe(emailTokenRedeemHandler);
    }
  );

  it('keeps one redeem across renders and rebuilds it for a new action', () => {
    const { result, rerender } = renderHook(
      ({ action }: { action: EmailTokenAction }) => useEmailTokenRedeem(action),
      { initialProps: { action: 'confirm_email' } }
    );
    const initial = result.current;

    rerender({ action: 'confirm_email' });
    expect(result.current).toBe(initial);

    rerender({ action: 'cancel_email_change' });
    expect(result.current).not.toBe(initial);
  });
});
