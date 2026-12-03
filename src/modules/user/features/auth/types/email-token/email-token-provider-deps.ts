import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { GraphQLEmailTokenRepository } from '@auth/repositories';
import type EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import type { EarlierSession } from '@auth/types/earlier-session';

export interface EmailTokenProviderDeps {
  readonly repository: GraphQLEmailTokenRepository;
  readonly transformer: EmailTokenTransformer;
  readonly errors: UserServiceErrorTransformer;
  readonly session: EarlierSession;
}
