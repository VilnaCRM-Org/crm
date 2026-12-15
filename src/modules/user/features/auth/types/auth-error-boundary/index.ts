import type { ErrorInfo, ReactNode } from 'react';

import type { ErrorFallbackProps } from '@vilnacrm/platform-module/ui/error-boundary/types';

export interface AuthFallbackRenderArgs {
  error?: Error | undefined;
  reset: () => void;
}

export type AuthErrorFallbackContent = ReactNode | ((args: AuthFallbackRenderArgs) => ReactNode);

export interface AuthErrorBoundaryProps {
  children: ReactNode;
  fallback?: AuthErrorFallbackContent;
  onError?: ((error: Error, info: ErrorInfo) => void) | undefined;
}

export type AuthErrorFallbackBaseProps = Pick<
  ErrorFallbackProps,
  'error' | 'recovery' | 'reset' | 'reload'
>;

export interface AuthErrorFallbackProps extends AuthErrorFallbackBaseProps {
  fallback?: AuthErrorFallbackContent;
}

export interface ErrorDetailsProps {
  error: Error;
}
