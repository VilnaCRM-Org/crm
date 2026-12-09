import 'reflect-metadata';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { AuthRepository } from '@auth/types/auth-repository';
import container from '@tests/utils/shell-container';

describe('AuthRepository DI wiring (integration)', () => {
  it('resolves a working AuthRepository from the container', () => {
    const repo = container.resolve<AuthRepository>(AUTH_TOKENS.AuthRepository);

    expect(repo).not.toHaveProperty('login');
    expect(typeof repo.register).toBe('function');
  });
});
