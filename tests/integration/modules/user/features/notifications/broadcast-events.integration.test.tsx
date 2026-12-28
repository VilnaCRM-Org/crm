import { act, renderHook, waitFor } from '@testing-library/react';

import useBroadcastEvents from '@/modules/user/features/notifications/hooks/use-broadcast-events';
import { inMemoryNotificationRepository } from '@/modules/user/features/notifications/repositories';
import {
  buildBroadcastDocumentError,
  buildBroadcastEvent,
  buildBroadcastPosition,
  buildBroadcastReplay,
  buildBroadcastResult,
  buildBroadcastValidationError,
} from '@tests/builders/broadcast-event';
import FakeEventSource from '@tests/unit/utils/fake-event-source';
import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';

const SUBSCRIBED = { broadcastEvents: true };

const MAXIMUM_CURSOR = '18446744073709551615';

const resultOf = (envelope = buildBroadcastEvent()): unknown => buildBroadcastResult({ envelope });

const withId = (id: string): ReturnType<typeof buildBroadcastEvent> => buildBroadcastEvent({ id });

const deliver = (body: unknown, id = '1'): void =>
  act(() =>
    FakeEventSource.last().next(typeof body === 'string' ? body : JSON.stringify(body), id)
  );

const variablesOf = (source: FakeEventSource): Record<string, unknown> =>
  JSON.parse(new URL(source.url).searchParams.get('variables') ?? 'null') as Record<
    string,
    unknown
  >;

const mount = (
  report = jest.fn()
): { report: jest.Mock; view: ReturnType<typeof renderHook<number, unknown>> } => {
  writeConfigBlock(
    JSON.stringify({
      notificationEventsUrl: 'https://events.example',
      flags: SUBSCRIBED,
    })
  );
  const view = renderHook(() => useBroadcastEvents(report));
  FakeEventSource.last().open();

  return { report, view };
};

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

  it.each([
    ['no setting', { flags: SUBSCRIBED }],
    [
      'a value that is not an absolute http(s) URL',
      { notificationEventsUrl: '/api/graphql', flags: SUBSCRIBED },
    ],
  ])('opens no stream for %s', (_name, block) => {
    writeConfigBlock(JSON.stringify(block));

    renderHook(() => useBroadcastEvents(jest.fn()));

    expect(FakeEventSource.opened).toHaveLength(0);
  });

  it('adds a result to the history as unread and reports a write that fails', async () => {
    const report = jest.fn();
    const before = await inMemoryNotificationRepository.countUnread();
    const { view } = mount(report);

    deliver(resultOf(), '1');
    await waitFor(() => expect(view.result.current).toBe(1));
    expect(await inMemoryNotificationRepository.countUnread()).toBe(before + 1);

    const failure = new Error('record failed');
    jest.spyOn(inMemoryNotificationRepository, 'record').mockRejectedValue(failure);
    deliver(resultOf(), '2');
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('app-shell:notifications-record', failure)
    );
    view.unmount();
    expect(FakeEventSource.last().readyState).toBe(FakeEventSource.CLOSED);
  });

  it('records only the valid, new envelopes of a mixed stream as unread', async () => {
    const before = await inMemoryNotificationRepository.countUnread();
    const { report, view } = mount();
    const repeated = withId('repeated');
    const valid = resultOf(buildBroadcastEvent());
    const bodies: unknown[] = [
      resultOf(repeated),
      resultOf(repeated),
      'not json',
      resultOf(buildBroadcastEvent({ type: 'other' })),
      resultOf(buildBroadcastEvent({ id: '' })),
      resultOf(buildBroadcastEvent({ data: null })),
      resultOf(buildBroadcastEvent({ occurredAt: '2026-02-31T12:00:00Z' })),
      resultOf(buildBroadcastEvent({ occurredAt: 'yesterday' })),
      { ...(valid as object), errors: 'x' },
      { ...(resultOf() as object), errors: [] },
      { ...(resultOf() as object), errors: [{ message: 'partial' }] },
    ];

    bodies.forEach((body, index) => deliver(body, String(index)));

    await waitFor(() => expect(view.result.current).toBe(3));
    expect(await inMemoryNotificationRepository.countUnread()).toBe(before + 3);
    expect(report).not.toHaveBeenCalled();
  });

  it('remembers exactly 500 envelope ids through the hook', async () => {
    const record = jest.spyOn(inMemoryNotificationRepository, 'record');
    const { view } = mount();
    const arrive = (id: string): void => deliver(resultOf(withId(id)), id);

    Array.from({ length: 500 }, (_unused, index) => `w-${index + 1}`).forEach(arrive);
    arrive('w-1');

    expect(record).toHaveBeenCalledTimes(500);

    arrive('w-501');
    arrive('w-1');
    arrive('w-501');

    expect(record).toHaveBeenCalledTimes(502);
    await waitFor(() => expect(view.result.current).toBe(502));
  });

  it('leaves a cut to the browser and reopens after a 503 at the last cursor', async () => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const position = buildBroadcastPosition();
    const { view } = mount();

    deliver(resultOf(), position);
    await waitFor(() => expect(view.result.current).toBe(1));
    act(() => FakeEventSource.last().fail(FakeEventSource.CONNECTING));
    act(() => jest.advanceTimersByTime(60_000));
    expect(FakeEventSource.opened).toHaveLength(1);
    act(() => FakeEventSource.last().fail(FakeEventSource.CLOSED));
    act(() => jest.advanceTimersByTime(500));

    expect(FakeEventSource.opened).toHaveLength(2);
    expect(variablesOf(FakeEventSource.last())).toEqual({
      types: ['crm.broadcast'],
      lastEventId: position,
    });
  });

  it('takes over a failed browser reconnect and keeps the cursor across take-overs', async () => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const position = buildBroadcastPosition();
    const { view } = mount();
    deliver(resultOf(), position);
    await waitFor(() => expect(view.result.current).toBe(1));

    act(() => FakeEventSource.last().fail(FakeEventSource.CONNECTING));
    act(() => FakeEventSource.last().open());
    act(() => FakeEventSource.last().fail(FakeEventSource.CONNECTING));
    act(() => jest.advanceTimersByTime(60_000));
    expect(FakeEventSource.opened).toHaveLength(1);
    act(() => FakeEventSource.last().fail(FakeEventSource.CONNECTING));
    act(() => jest.advanceTimersByTime(500));
    expect(FakeEventSource.opened).toHaveLength(2);
    expect(variablesOf(FakeEventSource.last()).lastEventId).toBe(position);
    act(() => FakeEventSource.last().fail(FakeEventSource.CLOSED));
    act(() => jest.advanceTimersByTime(999));
    expect(FakeEventSource.opened).toHaveLength(2);
    act(() => jest.advanceTimersByTime(1));

    expect(FakeEventSource.opened).toHaveLength(3);
    expect(variablesOf(FakeEventSource.last()).lastEventId).toBe(position);
  });

  it.each([
    ['no id', '', undefined],
    ['the maximum', MAXIMUM_CURSOR, MAXIMUM_CURSOR],
    ['one above the maximum', '18446744073709551616', undefined],
  ])('reopens after %s with the right lastEventId', async (_name, id, expected) => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const { view } = mount();
    deliver(resultOf(), id);
    await waitFor(() => expect(view.result.current).toBe(1));

    act(() => FakeEventSource.last().fail(FakeEventSource.CLOSED));
    act(() => jest.advanceTimersByTime(500));

    const variables = variablesOf(FakeEventSource.last());
    const keys = expected === undefined ? ['types'] : ['types', 'lastEventId'];
    expect(variables.lastEventId).toBe(expected);
    expect(Object.keys(variables)).toEqual(keys);
  });

  it('records a replayed envelope once after a reopen and records a new one', async () => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const position = buildBroadcastPosition();
    const recorded = buildBroadcastEvent();
    const { view } = mount();
    deliver(buildBroadcastResult({ envelope: recorded, position }), position);
    await waitFor(() => expect(view.result.current).toBe(1));

    act(() => FakeEventSource.last().fail(FakeEventSource.CLOSED));
    act(() => jest.advanceTimersByTime(500));
    FakeEventSource.last().open();
    deliver(buildBroadcastReplay(position, recorded), String(Number(position) + 1));
    deliver(buildBroadcastReplay(position), String(Number(position) + 2));

    await waitFor(() => expect(view.result.current).toBe(2));
  });

  it.each([
    [
      'a validation error',
      buildBroadcastValidationError(),
      'Notification subscription refused: VALIDATION_FAILED lastEventId format',
    ],
    [
      'a document error',
      buildBroadcastDocumentError(),
      'Notification subscription refused: document_error',
    ],
    [
      'a validation error with a property path out of bound',
      buildBroadcastValidationError({ propertyPath: 'not valid!' }),
      'Notification subscription refused: VALIDATION_FAILED format',
    ],
  ])('reports %s once, closes, and records and reopens nothing', async (_name, body, message) => {
    jest.useFakeTimers();
    const before = await inMemoryNotificationRepository.countUnread();
    const { report } = mount();

    deliver(body);
    act(() => jest.advanceTimersByTime(60_000));

    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith(
      'app-shell:notifications-subscription',
      expect.objectContaining({ message })
    );
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(FakeEventSource.last().closes).toBe(1);
    expect(await inMemoryNotificationRepository.countUnread()).toBe(before);
  });

  it('closes on complete with nothing recorded, reported or reopened', async () => {
    jest.useFakeTimers();
    const before = await inMemoryNotificationRepository.countUnread();
    const { report } = mount();

    act(() => FakeEventSource.last().complete());
    act(() => jest.advanceTimersByTime(60_000));

    expect(report).not.toHaveBeenCalled();
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(FakeEventSource.last().closes).toBe(1);
    expect(await inMemoryNotificationRepository.countUnread()).toBe(before);
  });

  it('records the string values a result sends and drops values that are not text', async () => {
    const record = jest.spyOn(inMemoryNotificationRepository, 'record');
    const { view } = mount();
    const values = { window: '02:00' };
    const sent = (data: unknown): unknown => resultOf(buildBroadcastEvent({ data }));

    deliver(sent({ code: 'maintenance_planned', values }), '1');
    [[7], null, 'Google', { window: 2 }].forEach((dropped, index) =>
      deliver(sent({ code: 'new_version', values: dropped }), String(index + 2))
    );
    await waitFor(() => expect(view.result.current).toBe(5));

    const drafts = record.mock.calls.map(([set]) => set.items[0]);
    expect(drafts[0]).toMatchObject({
      messageValues: { items: [{ name: 'window', value: '02:00' }] },
    });
    drafts.slice(1).forEach((draft) => expect(draft).not.toHaveProperty('messageValues'));
    expect(drafts).toHaveLength(5);
  });
});
