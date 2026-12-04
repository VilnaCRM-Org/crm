import createEmailTokenLocaleI18n from './create-email-token-locale-i18n';
import createLocaleI18n from './create-locale-i18n';

describe('createEmailTokenLocaleI18n', () => {
  it('resolves the e-mail token copy in uk', () => {
    const { t } = createEmailTokenLocaleI18n('uk');

    expect(t('email_token.confirm_email.pending')).toBe('Підтверджуємо вашу пошту…');
    expect(t('email_token.actions.retry')).toBe('Спробувати ще раз');
  });

  it('resolves the e-mail token copy in en', () => {
    const { t } = createEmailTokenLocaleI18n('en');

    expect(t('email_token.confirm_email.redeemed.title')).toBe('E-mail confirmed');
    expect(t('email_token.actions.sign_in')).toBe('Go to sign-in');
  });

  it('registers the recovery copy the card back control renders', () => {
    const { t } = createEmailTokenLocaleI18n('uk');

    expect(t('password_recovery.back')).toBe('Назад');
  });

  it('leaves an e-mail token key raw without the helper, because the catalog is lazy', () => {
    const { t } = createLocaleI18n('uk');

    expect(t('email_token.actions.retry')).toBe('email_token.actions.retry');
  });
});
