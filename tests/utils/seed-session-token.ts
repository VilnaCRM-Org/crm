import useAuthStore from '@auth/stores/use-auth-store';

export default function seedSessionToken(token: string): void {
  useAuthStore.setState({ token });
}
