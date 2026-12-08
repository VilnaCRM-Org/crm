import { faker } from '@faker-js/faker';

import loadIsolated from '@tests/unit/utils/isolated-module';

interface UrlModule {
  readonly default: new (options: { base: string; type: string }) => {
    resolve(cursor: string): string;
  };
}

const DOCUMENT =
  'subscription ($types: [String!]!, $lastEventId: String) ' +
  '{ events(types: $types, lastEventId: $lastEventId) { id type data } }';

const MAXIMUM_CURSOR = '18446744073709551615';

const TWENTY_DIGITS = '12345678901234567890';

const build = async (base: string, type: string): Promise<{ resolve(cursor: string): string }> => {
  const Url = await loadIsolated(
    async () =>
      jest.requireActual<UrlModule>(
        '@/modules/notifications/features/notifications/utils/broadcast-subscription-url'
      ).default
  );

  return new Url({ base, type });
};

const variablesOf = (url: string): Record<string, unknown> =>
  JSON.parse(new URL(url).searchParams.get('variables') ?? 'null') as Record<string, unknown>;

describe('BroadcastSubscriptionUrl', () => {
  const type = faker.lorem.word();

  it('targets /api/graphql with exactly the query and variables parameters', async () => {
    const url = new URL((await build('https://notify.example', type)).resolve(''));

    expect(url.origin).toBe('https://notify.example');
    expect(url.pathname).toBe('/api/graphql');
    expect([...url.searchParams.keys()].sort()).toEqual(['query', 'variables']);
  });

  it('sends the constant one-line document with one unaliased root field', async () => {
    const url = new URL((await build('https://notify.example', type)).resolve(''));
    const query = url.searchParams.get('query');

    expect(query).toBe(DOCUMENT);
    expect(query?.match(/\bevents\(/gu)).toHaveLength(1);
    expect(query).not.toMatch(/\w+\s*:\s*events/u);
  });

  it('sends only the types variable when there is no cursor', async () => {
    const variables = variablesOf((await build('https://notify.example', type)).resolve(''));

    expect(variables).toEqual({ types: [type] });
    expect(Object.keys(variables)).toEqual(['types']);
  });

  it('sends the one given type name as the whole type list', async () => {
    const other = faker.string.alpha(12);

    expect(variablesOf((await build('https://notify.example', other)).resolve('')).types).toEqual([
      other,
    ]);
  });

  it('drops a path prefix of the base and keeps its port', async () => {
    const prefixed = new URL((await build('https://notify.example/gateway/', type)).resolve(''));
    const ported = new URL((await build('https://notify.example:8443', type)).resolve(''));

    expect(prefixed.pathname).toBe('/api/graphql');
    expect(prefixed.origin).toBe('https://notify.example');
    expect(ported.pathname).toBe('/api/graphql');
    expect(ported.port).toBe('8443');
  });

  it('sends an admitted cursor as the lastEventId variable beside the types', async () => {
    const variables = variablesOf((await build('https://notify.example', type)).resolve('41'));

    expect(variables).toEqual({ types: [type], lastEventId: '41' });
  });

  it.each([
    ['empty', ''],
    ['letters', 'abc'],
    ['a leading letter', 'x41'],
    ['a trailing letter', '41x'],
    ['negative', '-1'],
    ['a space', '4 1'],
    ['a fraction', '1.5'],
    ['21 digits', `${TWENTY_DIGITS}1`],
    ['one above the maximum', '18446744073709551616'],
  ])('leaves an inadmissible cursor out of the variables: %s', async (_name, cursor) => {
    const variables = variablesOf((await build('https://notify.example', type)).resolve(cursor));

    expect(variables).toEqual({ types: [type] });
    expect(Object.keys(variables)).not.toContain('lastEventId');
  });

  it.each([
    ['zero', '0'],
    ['a single digit', '7'],
    ['the maximum', MAXIMUM_CURSOR],
    ['a 20-digit value below the maximum', TWENTY_DIGITS],
  ])('sends an admitted cursor unchanged: %s', async (_name, cursor) => {
    const variables = variablesOf((await build('https://notify.example', type)).resolve(cursor));

    expect(variables.lastEventId).toBe(cursor);
  });

  it.each(['', '41', MAXIMUM_CURSOR])(
    'sets no identity or reserved parameter and no REST stream path for the cursor %p',
    async (cursor) => {
      const url = new URL((await build('https://notify.example', type)).resolve(cursor));
      const names = [...url.searchParams.keys()];

      expect(names).not.toContain('userId');
      expect(names).not.toContain('projectId');
      expect(names).not.toContain('types');
      expect(names).not.toContain('lastEventId');
      expect(url.pathname).not.toBe('/api/events/stream');
    }
  );
});
