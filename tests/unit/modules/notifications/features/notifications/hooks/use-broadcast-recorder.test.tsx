import { act, renderHook, waitFor } from '@testing-library/react';
import type { Context, JSX, ReactNode } from 'react';

import type { NotificationRepository } from '@/modules/notifications/features/notifications';
import useRecord from '@/modules/notifications/features/notifications/hooks/use-broadcast-recorder';
import * as repositories from '@/modules/notifications/features/notifications/repositories';
import { buildNotificationRecordDraft } from '@tests/builders/notification-record';

const {
  NotificationRepositoryContext: RepositoryContext,
}: {
  readonly NotificationRepositoryContext: Context<NotificationRepository>;
} = jest.requireActual(
  '@/modules/notifications/features/notifications/hooks/use-notification-repository'
);

const REPORT_SOURCE = 'app-shell:notifications-record';

const wrapperOf = (
  repository: repositories.InMemoryNotificationRepository
): (({ children }: { children: ReactNode }) => JSX.Element) =>
  function RepositoryWrapper({ children }: { children: ReactNode }): JSX.Element {
    return <RepositoryContext value={repository}>{children}</RepositoryContext>;
  };

describe('useBroadcastRecorder', () => {
  it('records one unread row for a received draft and counts it once it settles', async () => {
    const repository = new repositories.InMemoryNotificationRepository({ items: [] });
    const report = jest.fn();
    const draft = buildNotificationRecordDraft();
    const { result } = renderHook(() => useRecord(report), {
      wrapper: wrapperOf(repository),
    });
    expect(result.current.received).toBe(0);

    act(() => result.current.receive(draft));
    await waitFor(() => expect(result.current.received).toBe(1));

    const { items } = await repository.list();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ messageKey: draft.messageKey, read: false });
    expect(await repository.countUnread()).toBe(1);
    expect(report).not.toHaveBeenCalled();
  });

  it('reports a failed write once with the record source and counts nothing', async () => {
    const repository = new repositories.InMemoryNotificationRepository({ items: [] });
    const failure = new Error('record failed');
    jest.spyOn(repository, 'record').mockRejectedValue(failure);
    const report = jest.fn();
    const { result } = renderHook(() => useRecord(report), {
      wrapper: wrapperOf(repository),
    });

    act(() => result.current.receive(buildNotificationRecordDraft()));

    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(report).toHaveBeenCalledWith(REPORT_SOURCE, failure);
    expect(result.current.received).toBe(0);
  });

  it('keeps the identity of receive across re-renders with the same report', () => {
    const report = jest.fn();
    const { result, rerender } = renderHook(() => useRecord(report), {
      wrapper: wrapperOf(new repositories.InMemoryNotificationRepository({ items: [] })),
    });
    const first = result.current.receive;

    rerender();

    expect(result.current.receive).toBe(first);
  });

  it('hands a failure to the new report after the report changes', async () => {
    const repository = new repositories.InMemoryNotificationRepository({ items: [] });
    const failure = new Error('record failed');
    jest.spyOn(repository, 'record').mockRejectedValue(failure);
    const [first, second] = [jest.fn(), jest.fn()];
    const { result, rerender } = renderHook(({ report }) => useRecord(report), {
      initialProps: { report: first },
      wrapper: wrapperOf(repository),
    });
    const earlier = result.current.receive;

    rerender({ report: second });
    act(() => result.current.receive(buildNotificationRecordDraft()));

    await waitFor(() => expect(second).toHaveBeenCalledWith(REPORT_SOURCE, failure));
    expect(result.current.receive).not.toBe(earlier);
    expect(first).not.toHaveBeenCalled();
  });
});
