const USER_ROUTE_PATHS = {
  signUp: '/sign-up',
  signIn: '/sign-in',
  twoFactorChallenge: '/sign-in/two-factor',
  passwordRecovery: '/password-recovery',
  passwordReset: '/password-reset',
  socialCallback: '/auth/callback/:provider',
  socialLinkReturn: '/auth/social-link',
  confirmEmail: '/confirm-email',
  emailChangeConfirm: '/email-change/confirm',
  emailChangeCancel: '/email-change/cancel',
  settings: '/settings',
} as const;

export default USER_ROUTE_PATHS;
