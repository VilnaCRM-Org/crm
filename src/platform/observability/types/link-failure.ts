export interface LinkGraphQLErrorList {
  readonly length: number;
}

export interface LinkFailure {
  readonly networkError?: Error | null | undefined;
  readonly graphQLErrors?: LinkGraphQLErrorList | undefined;
}
