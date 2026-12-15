import { act, renderHook, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import type ProfileProvider from '@/modules/user/features/settings/data-providers/profile-provider';
import useProfileLoad from '@/modules/user/features/settings/hooks/use-profile-load';
import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import {
  buildEmail,
  buildFullName,
  buildToken,
  buildUserEntityFromNode,
  buildUserNode,
} from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import container from '@tests/utils/shell-container';
import sessionStore from '@vilnacrm/platform-module/session';

import { answerProfileOperation } from '../../../../mocks/profile-operations';
import server, { userServiceGraphql } from '../../../../mocks/server';

const answerUser = (node = buildUserNode()): ReturnType<typeof buildUserNode> => {
  answerProfileOperation('CurrentUser', {
    respond: () => HttpResponse.json({ data: { meUser: node } }),
  });
  return node;
};

const mountLoad = (): { current: ReturnType<typeof useProfileLoad> } =>
  renderHook(() => useProfileLoad()).result;

describe('useProfileLoad over the container profile provider (integration)', () => {
  beforeEach(() => {
    sessionStore.provide(sessionRenewalAdapter);
    resetClientStores();
    sessionStore.establish({ token: buildToken(), refreshToken: null });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    resetClientStores();
  });

  it('settles ready with the loaded user and no refocus', async () => {
    const node = answerUser();
    const result = mountLoad();
    expect(result.current.status).toBe('loading');

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.user).toEqual(buildUserEntityFromNode(node));
    expect(result.current.refocus).toBe(false);
  });

  it('fails on a server error and loads again with refocus on retry', async () => {
    answerProfileOperation('CurrentUser', { respond: () => HttpResponse.json({ data: null }) });
    const result = mountLoad();
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.user).toBeNull();

    server.resetHandlers();
    const node = answerUser();
    act(() => result.current.retry());
    expect(result.current.status).toBe('loading');
    expect(result.current.refocus).toBe(true);

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.user?.email).toBe(node.email);
    expect(result.current.refocus).toBe(true);
  });

  it('ignores a read that answers after a retry superseded it', async () => {
    const stale = buildUserNode();
    const fresh = buildUserNode();
    let releaseStale: () => void = () => undefined;
    const staleGate = new Promise<void>((resolve) => {
      releaseStale = resolve;
    });
    let calls = 0;
    server.use(
      userServiceGraphql.query('CurrentUser', async () => {
        calls += 1;
        if (calls === 1) {
          await staleGate;
          return HttpResponse.json({ data: { meUser: stale } });
        }
        return HttpResponse.json({ data: { meUser: fresh } });
      })
    );
    const read = jest.spyOn(
      container.resolve<ProfileProvider>(AUTH_TOKENS.ProfileProvider),
      'read'
    );
    const result = mountLoad();
    await waitFor(() => expect(calls).toBe(1));

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    releaseStale();
    await act(async () => {
      await read.mock.results[0]?.value;
    });

    expect(read).toHaveBeenCalledTimes(2);
    expect(read.mock.calls[0]?.[0].aborted).toBe(true);
    expect(result.current.user?.email).toBe(fresh.email);
    read.mockRestore();
  });

  it('stays loading when the session ends under the read', async () => {
    const answered = answerProfileOperation('CurrentUser', {
      respond: () => new HttpResponse(JSON.stringify({ status: 401 }), { status: 401 }),
    });
    const result = mountLoad();

    await waitFor(() => expect(answered).toHaveLength(1));
    await waitFor(() => expect(sessionStore.token()).toBeNull());
    expect(result.current.status).toBe('loading');
    expect(result.current.user).toBeNull();
  });

  it('adopts a saved user, publishes it to the shell chip and tracks the revision', async () => {
    const node = answerUser();
    const result = mountLoad();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const adopted = { ...buildUserEntityFromNode(node), fullName: buildFullName() };
    const { adoption } = result.current;

    expect(adoption.isCurrent(buildEmail())).toBe(true);
    expect(adoption.revision()).toBe(0);
    act(() => adoption.adopt(adopted));

    expect(result.current.user).toEqual(adopted);
    expect(result.current.refocus).toBe(false);
    expect(adoption.revision()).toBe(1);
    expect(adoption.isCurrent(adopted.email)).toBe(true);
    expect(adoption.isCurrent(buildEmail())).toBe(false);
    expect(useCurrentUserOverrideStore.getState()).toMatchObject({
      override: { userId: adopted.id, fullName: adopted.fullName, avatarUrl: adopted.avatarUrl },
      revision: 1,
    });
  });

  it('confirms the loaded user only when the e-mail matches', async () => {
    const node = answerUser(buildUserNode({ confirmed: false }));
    const result = mountLoad();
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.adoption.confirm(buildEmail(), true));
    expect(result.current.user?.confirmed).toBe(false);

    act(() => result.current.adoption.confirm(node.email, true));
    expect(result.current.user?.confirmed).toBe(true);
  });

  it('leaves a missing user missing on a confirmation', async () => {
    answerProfileOperation('CurrentUser', { respond: () => HttpResponse.json({ data: null }) });
    const result = mountLoad();
    await waitFor(() => expect(result.current.status).toBe('failed'));

    act(() => result.current.adoption.confirm(buildEmail(), true));

    expect(result.current.user).toBeNull();
    expect(result.current.status).toBe('failed');
  });
});
