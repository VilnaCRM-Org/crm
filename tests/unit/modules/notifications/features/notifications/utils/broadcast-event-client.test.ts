import { faker } from '@faker-js/faker';

import Client from '@/modules/notifications/features/notifications/utils/broadcast-event-client';
import Parser from '@/modules/notifications/features/notifications/utils/broadcast-event-parser';
import Results from '@/modules/notifications/features/notifications/utils/broadcast-result-parser';
import Url from '@/modules/notifications/features/notifications/utils/broadcast-subscription-url';
import {
  buildBroadcastDocumentError,
  buildBroadcastEvent,
  buildBroadcastPosition,
  buildBroadcastReplay,
  buildBroadcastResult,
  buildBroadcastValidationError,
} from '@tests/builders/broadcast-event';
import FakeEventSource from '@tests/unit/utils/fake-event-source';

interface Started {
  readonly receive: jest.Mock;
  readonly refuse: jest.Mock;
  readonly stop: () => void;
  readonly source: () => FakeEventSource;
}

const BASE = 'https://notify.example';

const start = (receive = jest.fn(), refuse = jest.fn()): Started => {
  const events = new Parser();
  const client = new Client({
    address: new Url({ base: BASE, type: events.type }),
    results: new Results(events),
    receive,
    refuse,
  });

  return { receive, refuse, stop: client.open(), source: () => FakeEventSource.last() };
};

const send = (source: FakeEventSource, body: unknown, id?: string): void =>
  source.next(typeof body === 'string' ? body : JSON.stringify(body), id);

const resultOf = (envelope: unknown = buildBroadcastEvent()): unknown =>
  buildBroadcastResult({ envelope });

const variablesOf = (source: FakeEventSource): Record<string, unknown> =>
  JSON.parse(new URL(source.url).searchParams.get('variables') ?? 'null') as Record<
    string,
    unknown
  >;

const withId = (id: string): ReturnType<typeof buildBroadcastEvent> => buildBroadcastEvent({ id });

const advance = (ms: number): void => jest.advanceTimersByTime(ms);

const arriveAt = (source: FakeEventSource, envelope: unknown, position: string): void =>
  send(source, buildBroadcastResult({ envelope, position }), position);

describe('BroadcastEventClient', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    FakeEventSource.opened = [];
    Object.defineProperty(window, 'EventSource', { configurable: true, value: FakeEventSource });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    Reflect.deleteProperty(window, 'EventSource');
  });

  it('resolves the first address once and opens one source on it without init', () => {
    const resolve = jest.fn().mockReturnValue(`${BASE}/api/graphql?x=1`);

    new Client({
      address: { resolve },
      results: { parse: jest.fn() },
      receive: jest.fn(),
      refuse: jest.fn(),
    }).open();

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith('');
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(FakeEventSource.last().url).toBe(`${BASE}/api/graphql?x=1`);
    expect(FakeEventSource.last().init).toBeUndefined();
  });

  it('opens the first and each reopened source on /api/graphql with no credentials', () => {
    const { source } = start();

    source().fail(FakeEventSource.CLOSED);
    advance(500);
    source().fail(FakeEventSource.CLOSED);
    advance(1_000);

    expect(FakeEventSource.opened).toHaveLength(3);
    FakeEventSource.opened.forEach((opened) => {
      expect(new URL(opened.url).pathname).toBe('/api/graphql');
      expect(new URL(opened.url).origin).toBe(BASE);
      expect(opened.withCredentials).toBe(false);
    });
  });

  it('hands over the draft of a valid result', () => {
    const { receive, source } = start();
    source().open();

    send(source(), resultOf(buildBroadcastEvent({ data: { code: 'new_version' } })), '3');

    expect(receive).toHaveBeenCalledTimes(1);
    expect(receive).toHaveBeenCalledWith({
      kind: 'success',
      messageKey: 'notification_center.broadcast.new_version',
      createdAt: Date.parse('2026-11-23T12:00:00Z'),
    });
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['JSON that is not an object', '42'],
    ['an unknown code', resultOf(buildBroadcastEvent({ data: { code: 'password_changed' } }))],
    ['a code of the prototype', resultOf(buildBroadcastEvent({ data: { code: 'constructor' } }))],
    ['a foreign envelope type', resultOf(buildBroadcastEvent({ type: 'crm.personal' }))],
    ['an empty envelope id', resultOf(buildBroadcastEvent({ id: '' }))],
    ['an unreadable time', resultOf(buildBroadcastEvent({ occurredAt: 'yesterday' }))],
    [
      'a day that does not exist',
      resultOf(buildBroadcastEvent({ occurredAt: '2026-02-31T12:00:00Z' })),
    ],
    ['no envelope data', resultOf(buildBroadcastEvent({ data: null }))],
    ['an envelope sent as a JSON string', resultOf(JSON.stringify(buildBroadcastEvent()))],
    ['no data member', {}],
    ['data null', { data: null }],
    ['no events', { data: {} }],
    ['events null', { data: { events: null } }],
    ['no events data', { data: { events: { id: '1', type: 'crm.broadcast' } } }],
  ])('drops %s and leaves the source open', (_name, body) => {
    const { receive, refuse, source } = start();
    source().open();

    expect(() => send(source(), body, '5')).not.toThrow();

    expect(receive).not.toHaveBeenCalled();
    expect(refuse).not.toHaveBeenCalled();
    expect(source().readyState).toBe(FakeEventSource.OPEN);
    expect(source().closes).toBe(0);
  });

  it('keeps instants with an offset or fractions and extra members of the envelope data', () => {
    const { receive, source } = start();
    source().open();
    const instants = ['2026-11-23T12:00:00+00:00', '2026-11-23T12:00:00.123Z'];

    instants.forEach((occurredAt, index) =>
      send(source(), resultOf(buildBroadcastEvent({ occurredAt })), String(index))
    );
    send(
      source(),
      resultOf(buildBroadcastEvent({ data: { code: 'new_version', text: 'x' } })),
      '3'
    );

    expect(receive).toHaveBeenCalledTimes(3);
  });

  it('ignores a valid result under the name crm.broadcast and under message', () => {
    const { receive, source } = start();
    source().open();
    const text = JSON.stringify(resultOf());

    source().emit('crm.broadcast', text, '1');
    source().emit('message', text, '2');

    expect(receive).not.toHaveBeenCalled();
  });

  it('hands over one envelope id once even at two positions', () => {
    const { receive, source } = start();
    source().open();
    const envelope = withId(faker.string.uuid());

    arriveAt(source(), envelope, '7');
    arriveAt(source(), envelope, '8');

    expect(receive).toHaveBeenCalledTimes(1);
  });

  it('hands over two envelope ids at one position twice', () => {
    const { receive, source } = start();
    source().open();

    arriveAt(source(), withId('a'), '9');
    arriveAt(source(), withId('b'), '9');

    expect(receive).toHaveBeenCalledTimes(2);
  });

  it('remembers exactly the newest 500 envelope ids', () => {
    const { receive, source } = start();
    source().open();
    const arrive = (id: string): void => send(source(), resultOf(withId(id)), id);
    Array.from({ length: 500 }, (_unused, index) => `id-${index + 1}`).forEach(arrive);
    arrive('id-1');
    expect(receive).toHaveBeenCalledTimes(500);

    arrive('id-501');
    arrive('id-1');
    expect(receive).toHaveBeenCalledTimes(502);
    arrive('id-501');

    expect(receive).toHaveBeenCalledTimes(502);
  });

  it('does not let a dropped envelope block a valid one with the same id', () => {
    const { receive, source } = start();
    source().open();
    const id = faker.string.uuid();

    send(source(), resultOf(buildBroadcastEvent({ id, data: { code: 'unknown' } })), '1');
    send(source(), resultOf(withId(id)), '2');

    expect(receive).toHaveBeenCalledTimes(1);
  });

  it('closes on an error result, reports its refusal once and does not retry', () => {
    const { receive, refuse, source } = start();
    source().open();

    send(source(), buildBroadcastValidationError());

    expect(refuse).toHaveBeenCalledTimes(1);
    expect(refuse).toHaveBeenCalledWith({
      code: 'VALIDATION_FAILED',
      propertyPath: 'lastEventId',
      violation: 'format',
    });
    expect(receive).not.toHaveBeenCalled();
    expect(source().closes).toBe(1);
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
    advance(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it('reports a document error as document_error', () => {
    const { refuse, source } = start();
    source().open();

    send(source(), buildBroadcastDocumentError());

    expect(refuse).toHaveBeenCalledWith({
      code: 'document_error',
      propertyPath: undefined,
      violation: undefined,
    });
  });

  it('hands over a partial result and a result with an empty errors list, refusing neither', () => {
    const { receive, refuse, source } = start();
    source().open();
    const partial = { ...(resultOf() as object), errors: [{ message: faker.lorem.sentence() }] };

    send(source(), partial, '4');
    send(source(), { ...(resultOf() as object), errors: [] }, '5');

    expect(receive).toHaveBeenCalledTimes(2);
    expect(refuse).not.toHaveBeenCalled();
    expect(source().closes).toBe(0);
  });

  it.each([['x'], [''], [null], [42], [{}]])(
    'drops a result whose errors value is %p and stays open',
    (errors) => {
      const { receive, refuse, source } = start();
      source().open();

      send(source(), { ...(resultOf() as object), errors }, '4');

      expect(receive).not.toHaveBeenCalled();
      expect(refuse).not.toHaveBeenCalled();
      expect(source().closes).toBe(0);
    }
  );

  it('refuses once for an error result followed by complete and closes only once', () => {
    const { refuse, source } = start();
    source().open();

    send(source(), buildBroadcastValidationError());
    source().complete();

    expect(refuse).toHaveBeenCalledTimes(1);
    expect(source().closes).toBe(1);
  });

  it('closes on complete and neither hands over, reopens nor leaves a timer', () => {
    const { receive, refuse, source } = start();
    source().open();

    source().complete();

    expect(source().closes).toBe(1);
    expect(receive).not.toHaveBeenCalled();
    expect(refuse).not.toHaveBeenCalled();
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
    advance(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it('can be stopped after complete without throwing or reopening', () => {
    const { stop, source } = start();
    source().open();
    source().complete();

    expect(stop).not.toThrow();
    advance(60_000);

    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it('closes on a complete block with data that is not JSON', () => {
    const { receive, refuse, source } = start();
    source().open();

    expect(() => source().emit('complete', '{"data":')).not.toThrow();

    expect(source().closes).toBe(1);
    expect(receive).not.toHaveBeenCalled();
    expect(refuse).not.toHaveBeenCalled();
  });

  it('leaves a cut of an open stream to the browser', () => {
    const { refuse, source } = start();
    source().open();

    source().fail(FakeEventSource.CONNECTING);
    advance(60_000);

    expect(source().closes).toBe(0);
    expect(FakeEventSource.opened).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
    expect(refuse).not.toHaveBeenCalled();
  });

  it('doubles the delay of each source that fails closed, up to 15 s, and resets once open', () => {
    const { source } = start();
    const delays = [500, 1_000, 2_000, 4_000, 8_000, 15_000, 15_000];
    delays.forEach((delay, index) => {
      source().fail(FakeEventSource.CLOSED);
      advance(delay - 1);
      expect(FakeEventSource.opened).toHaveLength(index + 1);
      advance(1);
      expect(FakeEventSource.opened).toHaveLength(index + 2);
    });

    source().open();
    source().fail(FakeEventSource.CONNECTING);
    source().fail(FakeEventSource.CLOSED);
    advance(499);
    expect(FakeEventSource.opened).toHaveLength(delays.length + 1);
    advance(1);

    expect(FakeEventSource.opened).toHaveLength(delays.length + 2);
  });

  it.each([
    [0.5, 750],
    [0.998, 999],
  ])('spreads the delay: Math.random at %p gives %p ms', (random, delay) => {
    jest.mocked(Math.random).mockReturnValue(random);
    const { source } = start();

    source().fail(FakeEventSource.CLOSED);
    advance(delay - 1);
    expect(FakeEventSource.opened).toHaveLength(1);
    advance(1);

    expect(FakeEventSource.opened).toHaveLength(2);
  });

  it('leaves exactly one timer and opens exactly one source for one closed error', () => {
    const { source } = start();

    source().fail(FakeEventSource.CLOSED);
    expect(jest.getTimerCount()).toBe(1);
    advance(500);

    expect(FakeEventSource.opened).toHaveLength(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('reopens an open stream that the engine failed outright', () => {
    const { source } = start();
    source().open();

    source().fail(FakeEventSource.CLOSED);
    advance(500);

    expect(FakeEventSource.opened).toHaveLength(2);
  });

  it('reopens after the last id it saw, a dropped block included, again and again', () => {
    const { source } = start();
    source().open();
    send(source(), resultOf(), '41');
    send(source(), 'garbage', '42');

    source().fail(FakeEventSource.CONNECTING);
    source().fail(FakeEventSource.CLOSED);
    advance(500);
    expect(variablesOf(source()).lastEventId).toBe('42');
    source().fail(FakeEventSource.CLOSED);
    advance(1_000);

    expect(FakeEventSource.opened).toHaveLength(3);
    expect(variablesOf(source())).toEqual({ types: ['crm.broadcast'], lastEventId: '42' });
  });

  it.each([[''], ['abc'], ['4 1']])('sends no lastEventId after the id line %p', (id) => {
    const { source } = start();
    source().open();
    send(source(), resultOf(), id);

    source().fail(FakeEventSource.CLOSED);
    advance(500);

    expect(variablesOf(source())).toEqual({ types: ['crm.broadcast'] });
  });

  it('drops a replayed envelope id after a reopen and keeps a new one', () => {
    const { receive, source } = start();
    source().open();
    const position = buildBroadcastPosition();
    const recorded = buildBroadcastEvent();
    arriveAt(source(), recorded, position);

    source().fail(FakeEventSource.CLOSED);
    advance(500);
    source().open();
    send(source(), buildBroadcastReplay(position, recorded), String(Number(position) + 1));
    expect(receive).toHaveBeenCalledTimes(1);
    send(source(), buildBroadcastReplay(position), String(Number(position) + 2));

    expect(receive).toHaveBeenCalledTimes(2);
  });

  it('drops a replayed envelope id after a reconnect of the same source', () => {
    const { receive, source } = start();
    source().open();
    const position = buildBroadcastPosition();
    const recorded = buildBroadcastEvent();
    arriveAt(source(), recorded, position);

    source().fail(FakeEventSource.CONNECTING);
    source().open();
    send(source(), buildBroadcastReplay(position, recorded), String(Number(position) + 1));
    expect(receive).toHaveBeenCalledTimes(1);
    send(source(), buildBroadcastReplay(position), String(Number(position) + 2));

    expect(receive).toHaveBeenCalledTimes(2);
  });

  it('keeps its memory of envelope ids per client', () => {
    const recorded = buildBroadcastEvent();
    const first = start();
    first.source().open();
    send(first.source(), resultOf(recorded), '1');
    const second = start();
    second.source().open();

    send(second.source(), resultOf(recorded), '1');

    expect(first.receive).toHaveBeenCalledTimes(1);
    expect(second.receive).toHaveBeenCalledTimes(1);
  });

  it('reports nothing for a source that fails closed or a cut', () => {
    const { refuse, source } = start();

    source().fail(FakeEventSource.CLOSED);
    advance(500);
    source().open();
    source().fail(FakeEventSource.CONNECTING);

    expect(refuse).not.toHaveBeenCalled();
  });

  it('clears a waiting attempt when stopped', () => {
    const { stop, source } = start();
    source().fail(FakeEventSource.CLOSED);

    stop();
    advance(60_000);

    expect(jest.getTimerCount()).toBe(0);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it('closes an open source when stopped', () => {
    const { stop, source } = start();
    source().open();

    stop();

    expect(source().closes).toBe(1);
    expect(source().readyState).toBe(FakeEventSource.CLOSED);
  });

  it('closes the reopened source, not the first, when stopped after a reopen', () => {
    const { stop, source } = start();
    source().fail(FakeEventSource.CLOSED);
    advance(500);
    const [first, last] = [FakeEventSource.opened[0], FakeEventSource.last()];
    const firstCloses = first?.closes;

    stop();

    expect(FakeEventSource.opened).toHaveLength(2);
    expect(first?.closes).toBe(firstCloses);
    expect(last.closes).toBe(1);
    expect(last.readyState).toBe(FakeEventSource.CLOSED);
  });

  it('takes over a failed browser reconnect, closing the source and keeping the cursor', () => {
    const { source } = start();
    source().open();
    const position = buildBroadcastPosition();
    arriveAt(source(), buildBroadcastEvent(), position);
    source().fail(FakeEventSource.CONNECTING);
    expect(source().closes).toBe(0);
    expect(jest.getTimerCount()).toBe(0);

    source().fail(FakeEventSource.CONNECTING);

    expect(source().closes).toBe(1);
    expect(source().readyState).toBe(FakeEventSource.CLOSED);
    expect(jest.getTimerCount()).toBe(1);
    advance(499);
    expect(FakeEventSource.opened).toHaveLength(1);
    advance(1);
    expect(FakeEventSource.opened).toHaveLength(2);
    expect(variablesOf(source())).toEqual({ types: ['crm.broadcast'], lastEventId: position });
  });

  it('takes over a first request that cannot connect, with growing delays and no cursor', () => {
    const { source } = start();

    source().fail(FakeEventSource.CONNECTING);
    expect(source().closes).toBe(1);
    advance(499);
    expect(FakeEventSource.opened).toHaveLength(1);
    advance(1);
    expect(FakeEventSource.opened).toHaveLength(2);
    expect(variablesOf(source())).toEqual({ types: ['crm.broadcast'] });

    source().fail(FakeEventSource.CONNECTING);
    expect(source().closes).toBe(1);
    advance(999);
    expect(FakeEventSource.opened).toHaveLength(2);
    advance(1);

    expect(FakeEventSource.opened).toHaveLength(3);
  });

  it('leaves a cut to the browser again once a taken-over source has opened', () => {
    const { source } = start();
    source().open();
    source().fail(FakeEventSource.CONNECTING);
    source().fail(FakeEventSource.CONNECTING);
    advance(500);
    expect(FakeEventSource.opened).toHaveLength(2);

    source().open();
    source().fail(FakeEventSource.CONNECTING);
    advance(60_000);

    expect(source().closes).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
    expect(FakeEventSource.opened).toHaveLength(2);
    source().fail(FakeEventSource.CLOSED);
    advance(499);
    expect(FakeEventSource.opened).toHaveLength(2);
    advance(1);
    expect(FakeEventSource.opened).toHaveLength(3);
  });

  it('reports nothing for a take-over', () => {
    const { refuse, source } = start();
    source().open();

    source().fail(FakeEventSource.CONNECTING);
    source().fail(FakeEventSource.CONNECTING);
    advance(500);

    expect(refuse).not.toHaveBeenCalled();
  });
});
