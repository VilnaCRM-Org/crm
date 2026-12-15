import 'reflect-metadata';
import fs from 'fs';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const suite = new PlatformBoundGroupSuite('storybook-provider-story-isolation');
const SHARED_STATE_STUB_CALLS = [
  'withProfileProvider(',
  'withCurrentUserAnswer(',
  'withCurrentUserFailure(',
  'withNoSocialLinks',
  'withRaisedNotifications(',
  'withFreshNotificationRepository(',
  'new NotificationOutletActions(',
];

interface DocsStoryParameters {
  readonly inline?: boolean;
}

interface DocsParameters {
  readonly story?: DocsStoryParameters;
}

interface StoryMeta {
  readonly parameters?: { readonly docs?: DocsParameters };
}

interface StoryModule {
  readonly default: StoryMeta;
}

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const stubsSharedState = (source: string): boolean =>
  SHARED_STATE_STUB_CALLS.some((call) => source.includes(call));

const storiesStubbingSharedState = (): string[] =>
  walk(path.join(repoRoot, 'src'))
    .filter((file) => file.endsWith('.stories.tsx'))
    .filter((file) => stubsSharedState(fs.readFileSync(file, 'utf-8')))
    .map((file) => path.relative(repoRoot, file).split(path.sep).join('/'))
    .sort();

const rendersInOwnFrame = (meta: StoryMeta): boolean =>
  meta.parameters?.docs?.story?.inline === false;

suite.describe();

describe('stories that stub shared state render each story in its own frame', () => {
  const stories = storiesStubbingSharedState();

  it('finds exactly the bound stories that stub shared state', () => {
    expect(stories).toEqual([...suite.paths()].sort());
  });

  it.each(stories)('%s renders each story in its own frame on the docs page', async (file) => {
    const { default: meta } = (await import(path.join(repoRoot, file))) as StoryModule;

    expect(rendersInOwnFrame(meta)).toBe(true);
  });

  it('recognises a story that stubs shared state and ignores one that does not', () => {
    expect(stubsSharedState('const actions = new NotificationOutletActions(store, now);')).toBe(
      true
    );
    expect(stubsSharedState('export const Default = {};')).toBe(false);
  });

  it('fails a story whose docs render inline or that sets no docs parameters', () => {
    expect(rendersInOwnFrame({ parameters: { docs: { story: { inline: true } } } })).toBe(false);
    expect(rendersInOwnFrame({})).toBe(false);
  });
});
