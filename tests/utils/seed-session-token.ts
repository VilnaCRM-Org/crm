import sessionStore from '@vilnacrm/platform-module/session';

export default function seedSessionToken(token: string): void {
  sessionStore.establish({ token, refreshToken: null });
}
