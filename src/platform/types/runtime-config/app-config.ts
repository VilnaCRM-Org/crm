import type { FeatureFlagValues } from './feature-flag';

export type RemoteName = 'user';

export interface AppConfigRemotes {
  readonly user: string;
}

export interface AppConfigValues {
  readonly apiBaseUrl?: string | undefined;
  readonly graphqlUrl?: string | undefined;
  readonly notificationEventsUrl?: string | undefined;
  readonly flags?: FeatureFlagValues | undefined;
  readonly remotes?: AppConfigRemotes | undefined;
}

export type AppConfigUrlKey = 'apiBaseUrl' | 'graphqlUrl' | 'notificationEventsUrl';

export type AppConfigParse = (raw: unknown) => AppConfigValues;

export interface AppConfigReader {
  get(): AppConfigValues;
  apiBaseUrl(): string | undefined;
  graphqlUrl(): string | undefined;
}
