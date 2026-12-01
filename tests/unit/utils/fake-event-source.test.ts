import { faker } from '@faker-js/faker';

import FakeEventSource from '@tests/unit/utils/fake-event-source';

interface Seen {
  readonly data: string;
  readonly lastEventId: string;
}

const track = (source: FakeEventSource, name: string): Seen[] => {
  const seen: Seen[] = [];
  source.addEventListener(name, (frame) => seen.push(frame));
  return seen;
};

const opened = (url = faker.internet.url()): FakeEventSource => {
  const source = new FakeEventSource(url);
  source.open();
  return source;
};

describe('FakeEventSource', () => {
  beforeEach(() => {
    FakeEventSource.opened = [];
  });

  it('exposes the readyState constants, records instances and returns the last one', () => {
    const [first, second] = [new FakeEventSource('a'), new FakeEventSource('b')];

    expect([FakeEventSource.CONNECTING, FakeEventSource.OPEN, FakeEventSource.CLOSED]).toEqual([
      0, 1, 2,
    ]);
    expect(FakeEventSource.opened).toEqual([first, second]);
    expect(FakeEventSource.last()).toBe(second);
  });

  it('throws from last() when nothing was opened', () => {
    expect(() => FakeEventSource.last()).toThrow('No EventSource was opened');
  });

  it('starts CONNECTING with no closes and reports the url and credentials of its init', () => {
    const url = faker.internet.url();
    const plain = new FakeEventSource(url);
    const credentialed = new FakeEventSource(url, { withCredentials: true });

    expect(plain.readyState).toBe(FakeEventSource.CONNECTING);
    expect(plain.closes).toBe(0);
    expect(plain.url).toBe(url);
    expect(plain.withCredentials).toBe(false);
    expect(credentialed.withCredentials).toBe(true);
  });

  it('opens by setting OPEN and running onopen and every open listener', () => {
    const source = new FakeEventSource(faker.internet.url());
    const onopen = jest.fn(() => expect(source.readyState).toBe(FakeEventSource.OPEN));
    const listened = jest.fn();
    source.onopen = onopen;
    source.addEventListener('open', listened);

    source.open();

    expect(source.readyState).toBe(FakeEventSource.OPEN);
    expect(onopen).toHaveBeenCalledTimes(1);
    expect(listened).toHaveBeenCalledTimes(1);
  });

  it('keeps every listener of a name and runs only those of the dispatched name', () => {
    const source = opened();
    const [first, second, other] = [
      track(source, 'next'),
      track(source, 'next'),
      track(source, 'complete'),
    ];
    const data = faker.string.alphanumeric(8);

    source.next(data);

    expect(first).toEqual([{ data, lastEventId: '' }]);
    expect(second).toEqual([{ data, lastEventId: '' }]);
    expect(other).toEqual([]);
  });

  it('replaces the id buffer, the empty string included, and keeps it without an id', () => {
    const source = opened();
    const seen = track(source, 'next');

    source.next('a', '41');
    source.next('b');
    source.next('c', '');
    source.next('d');
    source.next('e', '42');

    expect(seen.map(({ lastEventId }) => lastEventId)).toEqual(['41', '41', '', '', '42']);
  });

  it('starts every instance with an empty id buffer', () => {
    const first = opened();
    first.next('x', '99');
    const second = opened();
    const seen = track(second, 'next');

    second.next('y');

    expect(seen).toEqual([{ data: 'y', lastEventId: '' }]);
  });

  it('dispatches emit under any name and lets message reach onmessage too', () => {
    const source = opened();
    const named = track(source, 'crm.broadcast');
    const messages = track(source, 'message');
    const onmessage = jest.fn();
    source.onmessage = onmessage;

    source.emit('crm.broadcast', 'one', '7');
    source.emit('message', 'two');

    expect(named).toEqual([{ data: 'one', lastEventId: '7' }]);
    expect(messages).toEqual([{ data: 'two', lastEventId: '7' }]);
    expect(onmessage).toHaveBeenCalledTimes(1);
    expect(onmessage).toHaveBeenCalledWith({ data: 'two', lastEventId: '7' });
  });

  it('does not run onmessage for a name other than message', () => {
    const source = opened();
    const onmessage = jest.fn();
    source.onmessage = onmessage;

    source.next('x');
    source.emit('crm.broadcast', 'y');

    expect(onmessage).not.toHaveBeenCalled();
  });

  it('completes with empty data to the complete listeners', () => {
    const source = opened();
    const seen = track(source, 'complete');

    source.complete();

    expect(seen).toEqual([{ data: '', lastEventId: '' }]);
  });

  it.each(['next', 'complete', 'emit'] as const)(
    'throws from %s before the source opens',
    (driver) => {
      const source = new FakeEventSource(faker.internet.url());
      const run = {
        next: (): void => source.next('x'),
        complete: (): void => source.complete(),
        emit: (): void => source.emit('crm.broadcast', 'x'),
      }[driver];

      expect(run).toThrow(Error);
    }
  );

  it.each(['next', 'complete', 'emit'] as const)(
    'throws from %s between fail(CONNECTING) and the next open, and dispatches again after it',
    (driver) => {
      const source = opened();
      const seen = track(source, driver === 'emit' ? 'crm.broadcast' : driver);
      const run = {
        next: (): void => source.next('x'),
        complete: (): void => source.complete(),
        emit: (): void => source.emit('crm.broadcast', 'x'),
      }[driver];
      source.fail(FakeEventSource.CONNECTING);

      expect(run).toThrow(Error);
      expect(seen).toHaveLength(0);
      source.open();
      run();

      expect(seen).toHaveLength(1);
    }
  );

  it('runs nothing and adds a close for every driver after close()', () => {
    const source = opened();
    const seen = track(source, 'next');
    const [onopen, onerror, onmessage] = [jest.fn(), jest.fn(), jest.fn()];
    const [opening, failing, completing] = [
      track(source, 'open'),
      track(source, 'error'),
      track(source, 'complete'),
    ];
    source.close();
    source.onopen = onopen;
    source.onerror = onerror;
    source.onmessage = onmessage;

    source.next('x', '5');
    source.complete();
    source.emit('message', 'y');
    source.open();
    source.fail(FakeEventSource.CONNECTING);
    source.close();

    expect([seen, opening, failing, completing]).toEqual([[], [], [], []]);
    expect([onopen, onerror, onmessage].map((handler) => handler.mock.calls.length)).toEqual([
      0, 0, 0,
    ]);
    expect(source.readyState).toBe(FakeEventSource.CLOSED);
    expect(source.closes).toBe(2);
  });

  it('runs nothing after fail(CLOSED), a second fail included', () => {
    const source = opened();
    const seen = track(source, 'next');
    const onerror = jest.fn();
    const onopen = jest.fn();
    source.onerror = onerror;
    source.fail(FakeEventSource.CLOSED);
    source.onopen = onopen;

    source.next('x');
    source.complete();
    source.emit('crm.broadcast', 'x');
    source.open();
    source.fail(FakeEventSource.CLOSED);
    source.fail(FakeEventSource.CONNECTING);

    expect(seen).toEqual([]);
    expect(onopen).not.toHaveBeenCalled();
    expect(onerror).toHaveBeenCalledTimes(1);
    expect(source.readyState).toBe(FakeEventSource.CLOSED);
  });

  it('runs onerror once for fail(CLOSED) and lets the handler read CLOSED', () => {
    const source = opened();
    const states: number[] = [];
    const listened: number[] = [];
    source.onerror = (): void => {
      states.push(source.readyState);
    };
    source.addEventListener('error', () => listened.push(source.readyState));

    source.fail(FakeEventSource.CLOSED);

    expect(states).toEqual([FakeEventSource.CLOSED]);
    expect(listened).toEqual([FakeEventSource.CLOSED]);
  });

  it('runs onerror once for fail(CONNECTING) and lets the handler read CONNECTING', () => {
    const source = opened();
    const states: number[] = [];
    source.onerror = (): void => {
      states.push(source.readyState);
    };

    source.fail(FakeEventSource.CONNECTING);

    expect(states).toEqual([FakeEventSource.CONNECTING]);
    expect(source.readyState).toBe(FakeEventSource.CONNECTING);
  });

  it('allows fail on a source that is still connecting', () => {
    const source = new FakeEventSource(faker.internet.url());
    const onerror = jest.fn();
    source.onerror = onerror;

    source.fail(FakeEventSource.CLOSED);

    expect(onerror).toHaveBeenCalledTimes(1);
    expect(source.readyState).toBe(FakeEventSource.CLOSED);
  });
});
