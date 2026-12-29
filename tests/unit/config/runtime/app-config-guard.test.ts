import appConfigGuard from '@/config/runtime/app-config-guard';
import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';

const COMPLETE = {
  apiBaseUrl: 'https://api.vilnacrm.example',
  graphqlUrl: 'https://api.vilnacrm.example/api/graphql',
  notificationEventsUrl: 'https://events.vilnacrm.example',
};

const writeRequired = (text: string): void => {
  writeConfigBlock(text).dataset.required = Object.keys(COMPLETE).join(' ');
};

describe('appConfigGuard', () => {
  afterEach(() => {
    clearConfigBlock();
  });

  it('accepts a block that the mounted script filled in', () => {
    writeRequired(JSON.stringify({ ...COMPLETE, flags: {} }));

    expect(() => appConfigGuard.assertComplete()).not.toThrow();
  });

  it('names every setting when the mounted script never ran', () => {
    writeRequired('{ "flags": {} }');

    expect(() => appConfigGuard.assertComplete()).toThrow(
      new Error(
        'The #app-runtime-config runtime configuration block has no valid address for: ' +
          'apiBaseUrl, graphqlUrl, notificationEventsUrl.'
      )
    );
  });

  it.each([
    ['absent', { ...COMPLETE, graphqlUrl: undefined }],
    ['empty', { ...COMPLETE, graphqlUrl: ' ' }],
    ['not http(s)', { ...COMPLETE, graphqlUrl: 'ftp://flags' }],
  ])('names the one setting that is %s', (_label, values) => {
    writeRequired(JSON.stringify(values));

    expect(() => appConfigGuard.assertComplete()).toThrow(
      /has no valid address for: graphqlUrl\.$/
    );
  });

  it('requires nothing of a block without the attribute, or without a block', () => {
    writeConfigBlock('{ "flags": {} }');
    expect(() => appConfigGuard.assertComplete()).not.toThrow();

    clearConfigBlock();
    expect(() => appConfigGuard.assertComplete()).not.toThrow();
  });
});
