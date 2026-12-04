import { act, render, waitFor } from '@testing-library/react';
import { type JSX, StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import useEmailTokenRedeem from '@auth/hooks/use-email-token-redeem';
import useEmailTokenRun from '@auth/hooks/use-email-token-run';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import type { EmailTokenRun } from '@auth/types/email-token/view';
import { buildEmailToken } from '@tests/builders';

jest.mock('@auth/hooks/use-email-token-redeem', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockUseRedeem = useEmailTokenRedeem as jest.Mock;
const REDEEMED: EmailTokenOutcome = { kind: 'redeemed' };
const TRANSIENT: EmailTokenOutcome = { kind: 'failed', reason: 'transient' };
const PATH = '/email-change/confirm';

interface Probed {
  run: EmailTokenRun | null;
}

const mountRun = (
  entry: string,
  redeem: jest.Mock
): { probed: Probed; router: ReturnType<typeof createMemoryRouter> } => {
  mockUseRedeem.mockReturnValue(redeem);
  const probed: Probed = { run: null };
  function Probe(): JSX.Element {
    probed.run = useEmailTokenRun('confirm_email_change');
    return <p>probe</p>;
  }
  const router = createMemoryRouter([{ path: PATH, element: <Probe /> }], {
    initialEntries: [entry],
  });
  render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  );
  return { probed, router };
};

const outcomeOf = (probed: Probed): EmailTokenOutcome | null | undefined => probed.run?.outcome;

describe('useEmailTokenRun', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('redeems the token exactly once under StrictMode and settles its outcome', async () => {
    const token = buildEmailToken();
    const redeem = jest.fn().mockResolvedValue(REDEEMED);
    const { probed } = mountRun(`${PATH}?token=${token}`, redeem);

    await waitFor(() => expect(outcomeOf(probed)).toBe(REDEEMED));
    expect(redeem).toHaveBeenCalledTimes(1);
    expect(redeem).toHaveBeenCalledWith(token);
    expect(mockUseRedeem).toHaveBeenCalledWith('confirm_email_change');
  });

  it('stays pending until the redeem settles', async () => {
    let settle: (outcome: EmailTokenOutcome) => void = () => undefined;
    const redeem = jest.fn(
      () =>
        new Promise<EmailTokenOutcome>((resolve) => {
          settle = resolve;
        })
    );
    const { probed } = mountRun(`${PATH}?token=${buildEmailToken()}`, redeem);

    expect(outcomeOf(probed)).toBeNull();
    await act(async () => settle(REDEEMED));
    expect(outcomeOf(probed)).toBe(REDEEMED);
  });

  it('strips the token from the address bar', async () => {
    const { probed, router } = mountRun(
      `${PATH}?token=${buildEmailToken()}`,
      jest.fn().mockResolvedValue(REDEEMED)
    );

    await waitFor(() => expect(outcomeOf(probed)).toBe(REDEEMED));
    expect(router.state.location.pathname).toBe(PATH);
    expect(router.state.location.search).toBe('');
  });

  it('settles a missing token as an invalid link without redeeming', () => {
    const redeem = jest.fn();
    const { probed } = mountRun(PATH, redeem);

    expect(outcomeOf(probed)).toEqual({ kind: 'failed', reason: 'invalid_link' });
    expect(redeem).not.toHaveBeenCalled();
  });

  it('returns to pending on retry and redeems the same token once more', async () => {
    const token = buildEmailToken();
    const redeem = jest.fn().mockResolvedValueOnce(TRANSIENT).mockResolvedValueOnce(REDEEMED);
    const { probed } = mountRun(`${PATH}?token=${token}`, redeem);
    await waitFor(() => expect(outcomeOf(probed)).toBe(TRANSIENT));

    act(() => probed.run?.retry());

    expect(outcomeOf(probed)).toBeNull();
    await waitFor(() => expect(outcomeOf(probed)).toBe(REDEEMED));
    expect(redeem).toHaveBeenCalledTimes(2);
    expect(redeem).toHaveBeenNthCalledWith(2, token);
  });
});
