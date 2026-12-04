import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import type { GraphQLSignInRepository } from '@auth/repositories';
import GraphQLSignInTransformer from '@auth/transformers/graphql-sign-in-transformer';

export interface GraphQLSignInProviderHarness {
  readonly provider: GraphQLSignInProvider;
  readonly signIn: jest.Mock;
  readonly refresh: jest.Mock;
  readonly complete: jest.Mock;
  readonly transformer: GraphQLSignInTransformer;
  readonly errors: UserServiceErrorTransformer;
}

const graphQLSignInProviderHarness = (): GraphQLSignInProviderHarness => {
  const signIn = jest.fn();
  const refresh = jest.fn();
  const complete = jest.fn();
  const repository = {
    signIn,
    refresh,
    completeChallenge: complete,
  } as unknown as GraphQLSignInRepository;
  const transformer = new GraphQLSignInTransformer();
  const errors = new UserServiceErrorTransformer(new FieldViolationParser());
  return {
    provider: new GraphQLSignInProvider(repository, transformer, errors),
    signIn,
    refresh,
    complete,
    transformer,
    errors,
  };
};

export default graphQLSignInProviderHarness;
