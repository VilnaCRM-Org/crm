export type SocialSignInErrorKind =
  | 'cancelled'
  | 'missing_parameters'
  | 'provider_mismatch'
  | 'unsupported_provider'
  | 'duplicate_email'
  | 'identity_unlinked'
  | 'expired'
  | 'email_unavailable'
  | 'email_unverified'
  | 'unavailable'
  | 'generic';
