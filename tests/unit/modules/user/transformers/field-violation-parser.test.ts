import { faker } from '@faker-js/faker';

import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import loadIsolated from '@tests/unit/utils/isolated-module';

const loadParser = async (): Promise<FieldViolationParser> => {
  const Parser = await loadIsolated(
    async () => (await import('@/modules/user/transformers/field-violation-parser')).default
  );
  return new Parser();
};

const parser = new FieldViolationParser();

const entry = (path: unknown, code?: unknown): Record<string, unknown> => ({
  path,
  message: faker.lorem.sentence(),
  ...(code === undefined ? {} : { code }),
});

describe('FieldViolationParser', () => {
  it.each(['email', 'token', 'newPassword', 'initials', 'twoFactorCode', 'clientMutationId'])(
    'reads a %s violation as an other violation on that path',
    (path) => {
      expect(parser.parse({ violations: [entry(path)] })).toEqual({
        items: [{ path, reason: 'other' }],
        complete: true,
      });
    }
  );

  it('reads an EMAIL_ALREADY_REGISTERED violation, loaded in the test, as taken', async () => {
    const loaded = await loadParser();

    expect(loaded.parse({ violations: [entry('email', 'EMAIL_ALREADY_REGISTERED')] })).toEqual({
      items: [{ path: 'email', reason: 'taken' }],
      complete: true,
    });
  });

  it('keeps reason other for any other violation code', () => {
    expect(parser.parse({ violations: [entry('email', 'SOME_OTHER_CODE')] }).items).toEqual([
      { path: 'email', reason: 'other' },
    ]);
  });

  it('never reads the message text for meaning', () => {
    const violations = [{ path: 'email', message: 'This email address is already registered' }];

    expect(parser.parse({ violations }).items).toEqual([{ path: 'email', reason: 'other' }]);
  });

  it('keeps every violation in order', () => {
    const violations = [entry('initials'), entry('email', 'EMAIL_ALREADY_REGISTERED')];

    expect(parser.parse({ violations })).toEqual({
      items: [
        { path: 'initials', reason: 'other' },
        { path: 'email', reason: 'taken' },
      ],
      complete: true,
    });
  });

  it.each([
    ['a missing path', { message: 'bad' }],
    ['a numeric path', entry(42)],
    ['a null entry', null],
    ['a string entry', 'email: bad'],
  ])('skips %s and flags the set incomplete', (_name, malformed) => {
    expect(parser.parse({ violations: [entry('initials'), malformed] })).toEqual({
      items: [{ path: 'initials', reason: 'other' }],
      complete: false,
    });
  });

  it.each([
    ['no extensions', undefined],
    ['null extensions', null],
    ['extensions without violations', { code: 'VALIDATION_FAILED' }],
    ['a non-array violations value', { violations: 'email: bad' }],
    ['an empty violations list', { violations: [] }],
  ])('reads %s as an empty, complete set', (_name, extensions) => {
    expect(parser.parse(extensions)).toEqual({ items: [], complete: true });
  });
});
