import { act, renderHook, waitFor } from '@testing-library/react';

import useBroadcastEvents from '@/modules/user/features/notifications/hooks/use-broadcast-events';
import { inMemoryNotificationRepository } from '@/modules/user/features/notifications/repositories';
import Client from '@/modules/user/features/notifications/utils/broadcast-event-client';
import Parser from '@/modules/user/features/notifications/utils/broadcast-event-parser';
import { buildBroadcastEvent } from '@tests/builders/broadcast-event';
import FakeEventSource from '@tests/unit/utils/fake-event-source';
import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';

const frame = (overrides: Parameters<typeof buildBroadcastEvent>[0] = {}): string =>
  JSON.stringify(buildBroadcastEvent(overrides));

const emit = (source: FakeEventSource, text: string, id?: string): void =>
  source.emit('crm.broadcast', text, id);

describe('broadcast events into the notification history', () => {
  beforeEach(() => {
    FakeEventSource.opened = [];
    Object.defineProperty(window, 'EventSource', { configurable: true, value: FakeEventSource });
  });

  afterEach(() => {
    clearConfigBlock();
    jest.restoreAllMocks();
    jest.useRealTimers();
    Reflect.deleteProperty(window, 'EventSource');
  });

  it('opens no stream without the setting', () => {
    renderHook(() => useBroadcastEvents(jest.fn()));

    expect(FakeEventSource.opened).toHaveLength(0);
  });

  it('adds a broadcast to the history as unread and reports a write that fails', async () => {
    writeConfigBlock(JSON.stringify({ notificationEventsUrl: 'https://events.example' }));
    const report = jest.fn();
    const before = await inMemoryNotificationRepository.countUnread();
    const { result, unmount } = renderHook(() => useBroadcastEvents(report));
    FakeEventSource.last().open();

    act(() => emit(FakeEventSource.last(), frame()));
    await waitFor(() => expect(result.current).toBe(1));
    expect(await inMemoryNotificationRepository.countUnread()).toBe(before + 1);

    const failure = new Error('record failed');
    jest.spyOn(inMemoryNotificationRepository, 'record').mockRejectedValue(failure);
    act(() => emit(FakeEventSource.last(), frame()));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('app-shell:notifications-record', failure)
    );
    unmount();
    expect(FakeEventSource.last().readyState).toBe(FakeEventSource.CLOSED);
  });

  it('records the string values a broadcast sends and drops values that are not text', async () => {
    writeConfigBlock(JSON.stringify({ notificationEventsUrl: 'https://events.example' }));
    const record = jest.spyOn(inMemoryNotificationRepository, 'record');
    const { result, unmount } = renderHook(() => useBroadcastEvents(jest.fn()));
    const values = { window: '02:00' };
    FakeEventSource.last().open();

    act(() =>
      emit(FakeEventSource.last(), frame({ data: { code: 'maintenance_planned', values } }))
    );
    [[7], null, 'Google', { window: 2 }].forEach((dropped) =>
      act(() =>
        emit(FakeEventSource.last(), frame({ data: { code: 'new_version', values: dropped } }))
      )
    );
    await waitFor(() => expect(result.current).toBe(5));

    const drafts = record.mock.calls.map(([set]) => set.items[0]);
    expect(drafts[0]).toMatchObject({
      messageValues: { items: [{ name: 'window', value: '02:00' }] },
    });
    drafts.slice(1).forEach((draft) => expect(draft).not.toHaveProperty('messageValues'));
    expect(drafts).toHaveLength(5);
    unmount();
  });

  it('drops unknown, repeated and unreadable events and resumes a closed stream', () => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const receive = jest.fn();
    const base = 'https://events.example';
    const stop = new Client({ base, parser: new Parser(), receive }).open();
    const source = FakeEventSource.last();
    source.open();

    const repeated = frame();
    const foreign = JSON.stringify({ ...buildBroadcastEvent(), type: 'other' });
    const noSuchDay = frame({ occurredAt: '2026-02-31T12:00:00Z' });
    [
      repeated,
      repeated,
      'garbage',
      foreign,
      frame({ id: '' }),
      frame({ data: null }),
      noSuchDay,
    ].forEach((text, index) => emit(source, text, String(index)));
    emit(source, foreign, '');
    Array.from({ length: 500 }, () => frame()).forEach((text) => emit(source, text, '900'));
    expect(receive).toHaveBeenCalledTimes(501);

    source.fail(FakeEventSource.CONNECTING);
    source.fail(FakeEventSource.CLOSED);
    jest.advanceTimersByTime(500);
    expect(FakeEventSource.last().url).toContain('lastEventId=900');
    stop();
  });
});
