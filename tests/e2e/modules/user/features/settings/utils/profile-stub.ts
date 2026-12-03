import type { Page, Request, Route } from '@playwright/test';

import { seedPreloadedAuthToken } from '@tests/utils/seed-preloaded-auth-token';

const GRAPHQL_URL = '**/graphql';

export type ProfileOperation =
  'CurrentUser' | 'UpdateUser' | 'SetPasswordUser' | 'ResendEmailToUser' | 'RemoveAvatarUser';

export type Reply = (route: Route) => Promise<void>;

export interface RecordedCall {
  readonly operation: ProfileOperation;
  readonly variables: Record<string, unknown>;
  readonly authorization: string | undefined;
  readonly url: string;
}

export interface StubbedProfile {
  readonly calls: RecordedCall[];
  readonly shellCalls: RecordedCall[];
  readonly count: (operation: ProfileOperation) => number;
}

export type ProfileReplies = Partial<Record<ProfileOperation, Reply[]>>;

/** The initials the chip shows for PROFILE_NODE; they lead the chip's accessible name. */
export const PROFILE_MONOGRAM = 'ОП';

export interface StubbedUser {
  readonly id: string;
  readonly email: string;
  readonly initials: string;
  readonly confirmed: boolean;
  readonly twoFactorEnabled: boolean | null;
  readonly hasPassword: boolean | null;
  readonly pendingEmail: string | null;
  readonly avatarUrl: string | null;
}

export const PROFILE_NODE: StubbedUser = {
  id: '/api/users/0193a9e2-7c1d-7d8e-9f3a-5b6c7d8e9f01',
  email: 'olena.petrenko@example.com',
  initials: 'Олена Петренко',
  confirmed: true,
  twoFactorEnabled: false,
  hasPassword: true,
  pendingEmail: null,
  avatarUrl: null,
};

const json = (route: Route, status: number, body: unknown): Promise<void> =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export const replyWithProfile = (overrides: Partial<StubbedUser> = {}): Reply => {
  const node = { ...PROFILE_NODE, ...overrides };
  return (route) => json(route, 200, { data: { meUser: node } });
};

export const replyWithSaved = (overrides: Partial<StubbedUser> = {}): Reply => {
  const user = { ...PROFILE_NODE, ...overrides };
  return (route) => json(route, 200, { data: { updateUser: { user } } });
};

export const replyWithPasswordSet = (overrides: Partial<StubbedUser> = {}): Reply => {
  const user = { ...PROFILE_NODE, ...overrides, hasPassword: true };
  return (route) => json(route, 200, { data: { setPasswordUser: { user } } });
};

export const replyWithUnparsedUpdate: Reply = (route) =>
  json(route, 200, { data: { updateUser: { user: null } } });

export const replyWithResent = (): Reply => (route) =>
  json(route, 200, { data: { resendEmailToUser: { user: { ...PROFILE_NODE } } } });

export const replyWithAvatarRemoved = (): Reply => (route) =>
  json(route, 200, {
    data: { removeAvatarUser: { user: { id: PROFILE_NODE.id, avatarUrl: null } } },
  });

export const replyWithNoSocialLinks: Reply = (route) =>
  json(route, 200, { data: { socialIdentities: { edges: [] } } });

export const replyWithGraphQLError = (message: string, status?: number): Reply => {
  const extensions = status === undefined ? undefined : { status };
  return (route) => json(route, 200, { data: null, errors: [{ message, extensions }] });
};

export interface StubbedViolation {
  readonly path: string;
  readonly message: string;
  readonly code?: string;
}

export const TAKEN_EMAIL_VIOLATION: StubbedViolation = {
  path: 'email',
  message: 'This email address is already registered',
  code: 'EMAIL_ALREADY_REGISTERED',
};

export const replyWithCodedError =
  (message: string, status: number, code: string): Reply =>
  (route) =>
    json(route, 200, { data: null, errors: [{ message, extensions: { code, status } }] });

export const replyWithViolations =
  (...violations: StubbedViolation[]): Reply =>
  (route) =>
    json(route, 200, {
      data: null,
      errors: [
        {
          message: violations.map(({ path, message }) => `${path}: ${message}`).join('\n'),
          extensions: { code: 'VALIDATION_FAILED', status: 422, violations },
        },
      ],
    });

export const replyWithStatus =
  (status: number): Reply =>
  (route) =>
    route.fulfill({ status, body: '' });

export const replyWithEndedSession: Reply = (route) =>
  route.fulfill({
    status: 401,
    contentType: 'application/problem+json',
    headers: { 'WWW-Authenticate': 'Bearer' },
    body: JSON.stringify({ title: 'Unauthorized', status: 401 }),
  });

const DEFAULT_REPLIES: Record<ProfileOperation, Reply> = {
  CurrentUser: replyWithProfile(),
  UpdateUser: replyWithSaved(),
  SetPasswordUser: replyWithPasswordSet(),
  ResendEmailToUser: replyWithResent(),
  RemoveAvatarUser: replyWithAvatarRemoved(),
};

const recordOf = (request: Request): RecordedCall => {
  const body = request.postDataJSON() as {
    operationName: ProfileOperation;
    variables?: Record<string, unknown>;
  };
  return {
    operation: body.operationName,
    variables: body.variables ?? {},
    authorization: request.headers().authorization,
    url: request.url(),
  };
};

const isProfileOperation = (name: string | undefined): name is ProfileOperation =>
  name === 'CurrentUser' ||
  name === 'UpdateUser' ||
  name === 'SetPasswordUser' ||
  name === 'ResendEmailToUser' ||
  name === 'RemoveAvatarUser';

const CURRENT_USER_CHUNK = /current-user[^/]*\.js(?:\?.*)?$/;

const CHIP_REPLY: Reply = replyWithProfile();

const chipReplies = new WeakMap<Page, Reply>();

/** Answers the app-shell chip's own read of the signed-in user with this profile instead. */
export function stubChipProfile(page: Page, overrides: Partial<StubbedUser>): void {
  chipReplies.set(page, replyWithProfile(overrides));
}

const settingsPages = new WeakSet<Page>();

type CurrentUserCaller = 'first-page-read' | 'chip' | 'page';

interface ChipReadSplit {
  readonly callerOfNextRead: () => CurrentUserCaller;
  readonly chipRead: Promise<void>;
}

type RouteHandler = (route: Route) => Promise<void>;

interface InstalledStub {
  readonly url: string | RegExp;
  readonly handler: RouteHandler;
}

const installedStubs = new WeakMap<Page, InstalledStub[]>();

async function install(page: Page, url: string | RegExp, handler: RouteHandler): Promise<void> {
  await page.route(url, handler);
  installedStubs.set(page, [...(installedStubs.get(page) ?? []), { url, handler }]);
}

async function removeInstalled(page: Page): Promise<void> {
  const stubs = installedStubs.get(page) ?? [];
  installedStubs.delete(page);
  await Promise.all(stubs.map(({ url, handler }) => page.unroute(url, handler)));
}

async function splitChipRead(page: Page): Promise<ChipReadSplit> {
  let reads = 0;
  let releaseChunk: () => void = () => undefined;
  let chipArrived: () => void = () => undefined;
  const chunkReleased = new Promise<void>((resolve) => {
    releaseChunk = resolve;
  });
  const chipRead = new Promise<void>((resolve) => {
    chipArrived = resolve;
  });
  await install(page, CURRENT_USER_CHUNK, async (route) => {
    await chunkReleased;
    await route.fallback();
  });
  const callerOfNextRead = (): CurrentUserCaller => {
    reads += 1;
    if (reads === 1) {
      releaseChunk();
      return 'first-page-read';
    }
    if (reads === 2) {
      chipArrived();
      return 'chip';
    }
    return 'page';
  };
  return { callerOfNextRead, chipRead };
}

export async function stubProfile(
  page: Page,
  replies: ProfileReplies = {}
): Promise<StubbedProfile> {
  const calls: RecordedCall[] = [];
  const shellCalls: RecordedCall[] = [];
  const count = (operation: ProfileOperation): number =>
    calls.filter((call) => call.operation === operation).length;
  await removeInstalled(page);
  const split = settingsPages.has(page) ? await splitChipRead(page) : null;

  await install(page, GRAPHQL_URL, async (route: Route) => {
    const name = (route.request().postDataJSON() as { operationName?: string }).operationName;
    if (name === 'SocialIdentities') return replyWithNoSocialLinks(route);
    if (!isProfileOperation(name)) return route.fallback();
    const caller = name === 'CurrentUser' && split ? split.callerOfNextRead() : 'page';
    if (caller === 'chip') {
      shellCalls.push(recordOf(route.request()));
      return (chipReplies.get(page) ?? CHIP_REPLY)(route);
    }
    calls.push(recordOf(route.request()));
    const queue = replies[name] ?? [];
    const reply = queue[Math.min(count(name), queue.length) - 1] ?? DEFAULT_REPLIES[name];
    if (caller === 'first-page-read' && split) await split.chipRead;
    return reply(route);
  });
  return { calls, shellCalls, count };
}

export async function signInToSettings(page: Page): Promise<void> {
  await seedPreloadedAuthToken(page);
  settingsPages.add(page);
}

export function watchContactedOrigins(page: Page): () => string[] {
  const urls: string[] = [];
  page.on('request', (request: Request) => {
    urls.push(request.url());
  });
  return () => urls;
}

export const configuredOrigin = (configuredUrl: string | undefined, documentUrl: string): string =>
  new URL(configuredUrl ?? documentUrl).origin;

export function originsOf(urls: readonly string[]): string[] {
  return [...new Set(urls.filter((url) => /^https?:/.test(url)).map((url) => new URL(url).origin))];
}

export interface ReleaseGate {
  readonly reply: Reply;
  readonly release: () => void;
}

export function holdReply(reply: Reply): ReleaseGate {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    reply: async (route): Promise<void> => {
      await released;
      await reply(route);
    },
    release: () => release(),
  };
}
