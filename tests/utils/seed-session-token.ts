import sessionStore from '@vilnacrm/crm-platform/session';

export default function seedSessionToken(token: string): void {
  sessionStore.establish({ token, refreshToken: null });
}
