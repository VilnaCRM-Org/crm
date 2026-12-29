import { faker } from '@faker-js/faker';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';

import featureFlagService from '@/config/runtime/feature-flag-service';
import useBroadcastEvents from '@/modules/user/features/notifications/hooks/use-broadcast-events';
import * as seam from '@/modules/user/features/notifications/hooks/use-notification-repository';
import { InMemoryNotificationRepository } from '@/modules/user/features/notifications/repositories';
import Signal from '@/modules/user/features/notifications/utils/broadcast-refusal-signal';
import {
  buildBroadcastDocumentError,
  buildBroadcastEvent,
  buildBroadcastResult,
  buildBroadcastValidationError,
} from '@tests/builders/broadcast-event';
import FakeEventSource from '@tests/unit/utils/fake-event-source';
import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';

const { NotificationRepositoryContext: RepositoryContext } = seam;

const REPORT_SOURCE = 'app-shell:notifications-subscription';

const wrapperOf = (
  repository: InMemoryNotificationRepository
): (({ children }: { children: ReactNode }) => JSX.Element) =>
  function RepositoryWrapper({ children }: { children: ReactNode }): JSX.Element {
    return <RepositoryContext value={repository}>{children}</RepositoryContext>;
  };

const setup = (
  repository = new InMemoryNotificationRepository({ items: [] })
): {
  repository: InMemoryNotificationRepository;
  report: jest.Mock;
  view: ReturnType<typeof renderHook<number, unknown>>;
} => {
  const report = jest.fn();
  const wrapper = wrapperOf(repository);
  return { repository, report, view: renderHook(() => useBroadcastEvents(report), { wrapper }) };
};

const deliver = (body: unknown, id = '1'): void =>
  act(() => FakeEventSource.last().next(JSON.stringify(body), id));

const resultOf = (envelope = buildBroadcastEvent()): unknown => buildBroadcastResult({ envelope });

const variablesOf = (source: FakeEventSource): Record<string, unknown> =>
  JSON.parse(new URL(source.url).searchParams.get('variables') ?? 'null') as Record<
    string,
    unknown
  >;

describe('useBroadcastEvents', () => {
  let enabled: jest.SpyInstance;

  beforeEach(() => {
    FakeEventSource.opened = [];
    Object.defineProperty(window, 'EventSource', { configurable: true, value: FakeEventSource });
    writeConfigBlock(JSON.stringify({ notificationEventsUrl: 'https://events.example' }));
    enabled = jest.spyOn(featureFlagService, 'isEnabled').mockReturnValue(true);
  });

  afterEach(() => {
    clearConfigBlock();
    enabled.mockRestore();
    Reflect.deleteProperty(window, 'EventSource');
  });

  it.each([
    ['no setting', { flags: {} }],
    ['a value that is not a URL', { notificationEventsUrl: 'not a url' }],
    ['a value that is not http(s)', { notificationEventsUrl: 'ftp://events.example' }],
  ])('opens nothing for %s', (_name, block) => {
    writeConfigBlock(JSON.stringify(block));

    const { view } = setup();

    expect(FakeEventSource.opened).toHaveLength(0);
    expect(view.result.current).toBe(0);
  });

  it('opens nothing for a configured service while the flag is off', () => {
    enabled.mockReturnValue(false);

    const { view } = setup();

    expect(enabled).toHaveBeenCalledWith('broadcastEvents');
    expect(FakeEventSource.opened).toHaveLength(0);
    expect(view.result.current).toBe(0);
  });

  it('opens one source on the graphql path of the setting with only the types variable', () => {
    setup();

    expect(FakeEventSource.opened).toHaveLength(1);
    const url = new URL(FakeEventSource.last().url);
    expect(url.origin).toBe('https://events.example');
    expect(url.pathname).toBe('/api/graphql');
    expect(variablesOf(FakeEventSource.last())).toEqual({ types: ['crm.broadcast'] });
    expect(FakeEventSource.last().withCredentials).toBe(false);
  });

  it('records each result as unread and counts it once the write has settled', async () => {
    const { repository, report, view } = setup();
    FakeEventSource.last().open();

    deliver(resultOf(), '1');
    await waitFor(() => expect(view.result.current).toBe(1));
    deliver(resultOf(), '2');
    await waitFor(() => expect(view.result.current).toBe(2));

    expect(await repository.countUnread()).toBe(2);
    expect((await repository.list()).items[0]).toMatchObject({
      messageKey: 'notification_center.broadcast.new_version',
      read: false,
    });
    expect(report).not.toHaveBeenCalled();
  });

  it('reports a rejected write and does not write the same envelope id again', async () => {
    const repository = new InMemoryNotificationRepository({ items: [] });
    const failure = new Error('record failed');
    const record = jest.spyOn(repository, 'record').mockRejectedValue(failure);
    const { report } = setup(repository);
    FakeEventSource.last().open();
    const envelope = buildBroadcastEvent();

    deliver(resultOf(envelope), '1');
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith('app-shell:notifications-record', failure)
    );
    deliver(resultOf(envelope), '2');

    expect(record).toHaveBeenCalledTimes(1);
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
  ])('reports %s once as a bounded signal and closes the source', (_name, body, message) => {
    const { report } = setup();
    FakeEventSource.last().open();

    deliver(body);

    expect(report).toHaveBeenCalledTimes(1);
    const [source, signal] = report.mock.calls[0] as [string, Signal];
    expect(source).toBe(REPORT_SOURCE);
    expect(signal).toBeInstanceOf(Signal);
    expect(signal.message).toBe(message);
    expect(FakeEventSource.last().closes).toBe(1);
  });

  it('keeps the text of an error out of the reported signal', () => {
    const message = faker.string.uuid();
    const { report } = setup();
    FakeEventSource.last().open();

    deliver(buildBroadcastValidationError({ message }));

    expect(String((report.mock.calls[0] as unknown[])[1])).not.toContain(message);
    expect(JSON.stringify(report.mock.calls)).not.toContain(message);
  });

  it('reports nothing for a 503', () => {
    const { report } = setup();

    act(() => FakeEventSource.last().fail(FakeEventSource.CLOSED));

    expect(report).not.toHaveBeenCalled();
  });

  it('opens a new stream for a new reporter and closes the earlier one', async () => {
    const repository = new InMemoryNotificationRepository({ items: [] });
    const failure = new Error('record failed');
    jest.spyOn(repository, 'record').mockRejectedValue(failure);
    const [first, second] = [jest.fn(), jest.fn()];
    const view = renderHook(({ report }) => useBroadcastEvents(report), {
      initialProps: { report: first },
      wrapper: wrapperOf(repository),
    });

    view.rerender({ report: second });
    FakeEventSource.last().open();
    deliver(resultOf());

    await waitFor(() => expect(second).toHaveBeenCalledTimes(1));
    expect(first).not.toHaveBeenCalled();
    expect(FakeEventSource.opened.map(({ closes }) => closes)).toEqual([1, 0]);
  });

  it('closes the source on unmount', () => {
    const { view } = setup();

    view.unmount();

    expect(FakeEventSource.last().closes).toBe(1);
    expect(FakeEventSource.last().readyState).toBe(FakeEventSource.CLOSED);
  });

  it('keeps one stream across renders with the same reporter', () => {
    const { view } = setup();

    view.rerender(undefined);

    expect(FakeEventSource.opened).toHaveLength(1);
  });
});
