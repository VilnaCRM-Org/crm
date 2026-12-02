import { faker } from '@faker-js/faker';

import { buildBroadcastReplay, buildBroadcastStreamBody } from '@tests/builders/broadcast-event';

describe('buildBroadcastStreamBody', () => {
  it('opens with a comment and ends with nothing for no blocks', () => {
    expect(buildBroadcastStreamBody([])).toBe(':\n\n');
  });

  it('writes a next block with its id and one line of JSON data', () => {
    const data = { word: faker.lorem.word() };

    expect(buildBroadcastStreamBody([{ event: 'next', id: '7', data }])).toBe(
      `:\n\nevent: next\nid: 7\ndata: ${JSON.stringify(data)}\n\n`
    );
  });

  it('leaves the id line out of a next block without an id', () => {
    expect(buildBroadcastStreamBody([{ event: 'next', data: null }])).toBe(
      ':\n\nevent: next\ndata: null\n\n'
    );
  });

  it('writes a complete block with an empty data line, whatever else is given', () => {
    expect(buildBroadcastStreamBody([{ event: 'complete', id: '9', data: { x: 1 } }])).toBe(
      ':\n\nevent: complete\ndata:\n\n'
    );
  });

  it('keeps the blocks in order', () => {
    const body = buildBroadcastStreamBody([
      { event: 'next', id: '1', data: 'a' },
      { event: 'complete' },
    ]);

    expect(body).toBe(':\n\nevent: next\nid: 1\ndata: "a"\n\nevent: complete\ndata:\n\n');
  });
});

describe('buildBroadcastReplay', () => {
  it('throws for a cursor at the maximum safe integer, which leaves no room above it', () => {
    const cursor = String(Number.MAX_SAFE_INTEGER);

    expect(() => buildBroadcastReplay(cursor)).toThrow(
      `A replay needs a safe integer cursor with room above it, got ${cursor}`
    );
  });

  it('throws for a cursor that is not a number', () => {
    expect(() => buildBroadcastReplay('abc')).toThrow(
      'A replay needs a safe integer cursor with room above it, got abc'
    );
  });

  it.each(['0x10', '1e3', ' 7', '', '-1'])(
    'throws for %j, which Number() would coerce but is not a decimal cursor',
    (cursor) => {
      expect(() => buildBroadcastReplay(cursor)).toThrow(
        `A replay needs a safe integer cursor with room above it, got ${cursor}`
      );
    }
  );
});
