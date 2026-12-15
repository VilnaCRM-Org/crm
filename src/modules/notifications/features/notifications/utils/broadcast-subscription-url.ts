import type {
  BroadcastSubscriptionAddress,
  BroadcastSubscriptionUrlOptions,
} from '../types/broadcast-subscription';

const PATH = '/api/graphql';

const DOCUMENT =
  'subscription ($types: [String!]!, $lastEventId: String) ' +
  '{ events(types: $types, lastEventId: $lastEventId) { id type data } }';

const CURSOR = /^\d{1,20}$/u;

const MAXIMUM_CURSOR = '18446744073709551615';

export default class BroadcastSubscriptionUrl implements BroadcastSubscriptionAddress {
  constructor(private readonly options: BroadcastSubscriptionUrlOptions) {}

  public resolve(cursor: string): string {
    const url = new URL(PATH, this.options.base);
    url.searchParams.set('query', DOCUMENT);
    url.searchParams.set('variables', this.variables(cursor));
    return url.toString();
  }

  private variables(cursor: string): string {
    const types = [this.options.type];
    return JSON.stringify(this.resumes(cursor) ? { types, lastEventId: cursor } : { types });
  }

  private resumes(cursor: string): boolean {
    return (
      CURSOR.test(cursor) && (cursor.length < MAXIMUM_CURSOR.length || cursor <= MAXIMUM_CURSOR)
    );
  }
}
