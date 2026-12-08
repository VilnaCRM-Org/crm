import { faker } from '@faker-js/faker';

import {
  buildBroadcastDocumentError,
  buildBroadcastEvent,
  buildBroadcastResult,
  buildBroadcastValidationError,
} from '@tests/builders/broadcast-event';
import loadIsolated from '@tests/unit/utils/isolated-module';

interface Parsed {
  readonly refusal?: unknown;
  readonly event: { id: string } | null;
}

interface ResultReader {
  parse(text: string): Parsed;
}

interface EventReader {
  parse(envelope: unknown): null;
}

const ENVELOPE_TIME = Date.parse('2026-11-23T12:00:00Z');

const load = async (reader?: EventReader): Promise<ResultReader> => {
  const [Result, Event] = await loadIsolated(async () => [
    (await import('@/modules/notifications/features/notifications/utils/broadcast-result-parser'))
      .default,
    (await import('@/modules/notifications/features/notifications/utils/broadcast-event-parser'))
      .default,
  ]);

  return new Result(reader ?? new Event());
};

const parse = async (value: unknown): Promise<Parsed> =>
  (await load()).parse(JSON.stringify(value));

const errorWith = (extensions: unknown): unknown => ({
  data: null,
  errors: [{ message: faker.lorem.sentence(), extensions }],
});

const refusalWith = async (
  code: unknown,
  propertyPath: unknown,
  violation: unknown
): Promise<unknown> =>
  (await parse(errorWith({ code, violations: [{ propertyPath, code: violation }] }))).refusal;

describe('BroadcastResultParser', () => {
  it('reads a subscription result into its event and no refusal', async () => {
    const envelope = buildBroadcastEvent({ data: { code: 'new_version' } });

    const result = await parse(buildBroadcastResult({ envelope }));

    expect(result).toStrictEqual({
      event: {
        id: envelope.id,
        draft: {
          kind: 'success',
          messageKey: 'notification_center.broadcast.new_version',
          createdAt: ENVELOPE_TIME,
        },
      },
    });
    expect(result).not.toHaveProperty('refusal');
  });

  it('reads the event of a result that carries an empty errors list', async () => {
    const envelope = buildBroadcastEvent();

    const result = await parse({ ...buildBroadcastResult({ envelope }), errors: [] });

    expect(result.event?.id).toBe(envelope.id);
    expect(result).not.toHaveProperty('refusal');
  });

  it('reads the event of a partial result and reports no refusal', async () => {
    const envelope = buildBroadcastEvent();
    const errors = [{ message: faker.lorem.sentence() }];

    const result = await parse({ ...buildBroadcastResult({ envelope }), errors });

    expect(result.event?.id).toBe(envelope.id);
    expect(result).not.toHaveProperty('refusal');
  });

  it('gives no event and no refusal for text that is not JSON', async () => {
    expect((await load()).parse('{"data":')).toStrictEqual({ event: null });
  });

  it.each(['null', '42', '"text"', '[]'])('gives no event for the JSON %s', async (text) => {
    expect((await load()).parse(text)).toStrictEqual({ event: null });
  });

  it.each([
    ['no data', {}],
    ['data null', { data: null }],
    ['data a number', { data: 7 }],
    ['no events', { data: {} }],
    ['events null', { data: { events: null } }],
    ['no events data', { data: { events: { id: '1', type: 'crm.broadcast' } } }],
    ['events data null', { data: { events: { id: '1', type: 'crm.broadcast', data: null } } }],
  ])('gives no event and no refusal when there is %s', async (_name, value) => {
    expect(await parse(value)).toStrictEqual({ event: null });
  });

  it.each([
    ['an object', { id: 'a' }],
    ['a string', 'text'],
    ['an array', [1, 2]],
  ])('hands the envelope over as %s exactly as it is', async (_name, envelope) => {
    const reader = { parse: jest.fn().mockReturnValue(null) };

    await (await load(reader)).parse(JSON.stringify(buildBroadcastResult({ envelope })));

    expect(reader.parse).toHaveBeenCalledTimes(1);
    expect(reader.parse).toHaveBeenCalledWith(envelope);
  });

  it.each([['x'], [''], [null], [42], [{}]])(
    'gives no event for the errors value %p beside a valid result',
    async (errors) => {
      const result = await parse({ ...buildBroadcastResult(), errors });

      expect(result).toStrictEqual({ event: null });
    }
  );

  it('names the code, property path and violation of a validation error', async () => {
    const result = await parse(buildBroadcastValidationError());

    expect(result).toStrictEqual({
      refusal: { code: 'VALIDATION_FAILED', propertyPath: 'lastEventId', violation: 'format' },
      event: null,
    });
  });

  it('names only document_error for a document error', async () => {
    const result = await parse(buildBroadcastDocumentError());

    expect(result).toStrictEqual({
      refusal: { code: 'document_error', propertyPath: undefined, violation: undefined },
      event: null,
    });
  });

  it('never carries the error or violation message into the refusal', async () => {
    const [error, violation] = [faker.string.uuid(), faker.string.uuid()];
    const body = buildBroadcastValidationError({ message: violation });
    const message = { ...(body.errors[0] as object), message: error };

    const result = await parse({ ...body, errors: [message] });

    expect(JSON.stringify(result)).not.toContain(error);
    expect(JSON.stringify(result)).not.toContain(violation);
  });

  it.each([
    ['a numeric code', 7],
    ['a code with a space', 'VALIDATION FAILED'],
    ['a code starting with !', '!VALIDATION'],
    ['a code ending with !', 'VALIDATION!'],
    ['an empty code', ''],
    ['a code of 65 characters', 'a'.repeat(65)],
  ])('falls back to document_error for %s', async (_name, code) => {
    expect(await refusalWith(code, 'lastEventId', 'format')).toStrictEqual({
      code: 'document_error',
      propertyPath: 'lastEventId',
      violation: 'format',
    });
  });

  it.each([
    ['a numeric value', 7],
    ['a value with a space', 'last event'],
    ['a value starting with !', '!id'],
    ['a value ending with !', 'id!'],
    ['an empty value', ''],
    ['a value of 65 characters', 'a'.repeat(65)],
  ])('leaves out a property path and a violation that are %s', async (_name, value) => {
    expect(await refusalWith('VALIDATION_FAILED', value, value)).toStrictEqual({
      code: 'VALIDATION_FAILED',
      propertyPath: undefined,
      violation: undefined,
    });
  });

  it('leaves out only a property path that is out of bound', async () => {
    expect(await refusalWith('VALIDATION_FAILED', 'last event', 'format')).toStrictEqual({
      code: 'VALIDATION_FAILED',
      propertyPath: undefined,
      violation: 'format',
    });
  });

  it('keeps a 64-character value and every character the token allows', async () => {
    const value = `${'a'.repeat(32)}${'B'.repeat(16)}${'_.-'.repeat(5)}9`;

    expect(value).toHaveLength(64);
    expect(await refusalWith(value, value, value)).toStrictEqual({
      code: value,
      propertyPath: value,
      violation: value,
    });
  });

  it('lets the first of two errors decide and the first of its violations', async () => {
    const first = {
      extensions: {
        code: 'FIRST',
        violations: [
          { propertyPath: 'one', code: 'a' },
          { propertyPath: 'two', code: 'b' },
        ],
      },
    };
    const second = { extensions: { code: 'SECOND' } };

    const result = await parse({ data: null, errors: [first, second] });

    expect(result.refusal).toStrictEqual({ code: 'FIRST', propertyPath: 'one', violation: 'a' });
  });

  it.each([
    ['no violations', { code: 'CODE' }],
    ['an empty list', { code: 'CODE', violations: [] }],
    ['text', { code: 'CODE', violations: 'x' }],
    ['a null first entry', { code: 'CODE', violations: [null] }],
  ])('gives no property path or violation for %s', async (_name, extensions) => {
    expect((await parse(errorWith(extensions))).refusal).toStrictEqual({
      code: 'CODE',
      propertyPath: undefined,
      violation: undefined,
    });
  });

  it.each([
    ['errors that are not objects', { data: null, errors: ['x'] }],
    ['an error with no extensions', { data: null, errors: [{ message: 'x' }] }],
    ['extensions that are null', { data: null, errors: [{ extensions: null }] }],
  ])('refuses with document_error for %s', async (_name, body) => {
    expect((await parse(body)).refusal).toStrictEqual({
      code: 'document_error',
      propertyPath: undefined,
      violation: undefined,
    });
  });

  it.each([
    ['events null', { data: { events: null }, errors: [{ message: 'x' }] }],
    ['empty data', { data: {}, errors: [{ message: 'x' }] }],
    ['no data member', { errors: [{ message: 'x' }] }],
  ])('refuses when errors are not empty and there is %s', async (_name, body) => {
    const result = await parse(body);

    expect(result.refusal).toBeDefined();
    expect(result.event).toBeNull();
  });
});
