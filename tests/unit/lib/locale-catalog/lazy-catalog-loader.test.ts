import type { i18n as I18nInstance } from 'i18next';

import policyEn from '@/components/ui-password-policy-rules/i18n/en.json';
import policyUk from '@/components/ui-password-policy-rules/i18n/uk.json';
import lazyCatalogLoader from '@/lib/locale-catalog/lazy-catalog-loader';
import type { LocaleCatalogPair } from '@/lib/locale-catalog/types/locale-catalog-pair';
import settingsEn from '@/modules/user/features/settings/i18n/en.json';
import settingsUk from '@/modules/user/features/settings/i18n/uk.json';
import noticeEn from '@auth/components/recovery-codes-notice/i18n/en.json';
import noticeUk from '@auth/components/recovery-codes-notice/i18n/uk.json';
import recoveryEn from '@auth/routes/recovery-catalog/i18n/en.json';
import recoveryUk from '@auth/routes/recovery-catalog/i18n/uk.json';
import twoFactorEn from '@auth/routes/two-factor-catalog/i18n/en.json';
import twoFactorUk from '@auth/routes/two-factor-catalog/i18n/uk.json';
import contentEn from '@notifications/components/ui-notification-content/i18n/en.json';
import contentUk from '@notifications/components/ui-notification-content/i18n/uk.json';
import addTestCatalog from '@tests/unit/utils/add-test-catalog';
import createLocaleI18n from '@tests/unit/utils/create-locale-i18n';

const createInstance = (seeded: Record<string, unknown> = {}): I18nInstance =>
  createLocaleI18n('uk', ['en'], seeded);

const CATALOGS: ReadonlyArray<[string, LocaleCatalogPair, string, string, string]> = [
  [
    'password recovery',
    { en: recoveryEn, uk: recoveryUk },
    'password_recovery.title',
    'Forgot your password?',
    'Забули пароль?',
  ],
  [
    'password policy',
    { en: policyEn, uk: policyUk },
    'password_policy.rules.digit',
    'At least one digit',
    'Принаймні одна цифра',
  ],
  ['settings', { en: settingsEn, uk: settingsUk }, 'settings.heading', 'Settings', 'Налаштування'],
  [
    'notification content',
    { en: contentEn, uk: contentUk },
    'ui_notification.close',
    'Close notification',
    'Закрити сповіщення',
  ],
  [
    'two-factor challenge',
    { en: twoFactorEn, uk: twoFactorUk },
    'two_factor.code_label',
    'Verification code',
    'Код підтвердження',
  ],
  [
    'recovery-codes notice',
    { en: noticeEn, uk: noticeUk },
    'recovery_codes_notice.open_settings',
    'Open settings',
    'Відкрити налаштування',
  ],
];

describe('LazyCatalogLoader', () => {
  it.each(CATALOGS)(
    'registers the %s copy for both locales in the translation namespace',
    (_name, catalog, key, english, ukrainian) => {
      const instance = createInstance();

      lazyCatalogLoader.register(instance, catalog);

      expect(instance.getResourceBundle('en', 'translation')).toEqual(catalog.en);
      expect(instance.getResourceBundle('uk', 'translation')).toEqual(catalog.uk);
      expect(instance.t(key)).toBe(ukrainian);
      expect(instance.t(key, { lng: 'en' })).toBe(english);
    }
  );

  it.each([
    ['en', 'Back'],
    ['uk', 'Назад'],
  ])('merges the %s copy into an existing namespace instead of replacing it', (locale, back) => {
    const instance = createInstance({
      sign_in: { title: 'Authentication' },
      password_recovery: { seeded: 'kept' },
    });

    lazyCatalogLoader.register(instance, { en: recoveryEn, uk: recoveryUk });

    expect(instance.getResource(locale, 'translation', 'sign_in.title')).toBe('Authentication');
    expect(instance.getResource(locale, 'translation', 'password_recovery.seeded')).toBe('kept');
    expect(instance.getResource(locale, 'translation', 'password_recovery.back')).toBe(back);
  });

  it('registers the same bundles as the test catalog helper', () => {
    const seed = { password_recovery: { seeded: 'kept' } };
    const loaded = createInstance(seed);
    const helped = createInstance(seed);
    const catalog = { en: recoveryEn, uk: recoveryUk };

    lazyCatalogLoader.register(loaded, catalog);
    addTestCatalog(helped, catalog);

    expect(helped.getResourceBundle('en', 'translation')).toEqual(
      loaded.getResourceBundle('en', 'translation')
    );
    expect(helped.getResourceBundle('uk', 'translation')).toEqual(
      loaded.getResourceBundle('uk', 'translation')
    );
  });

  it('ships the settings shell, avatar, profile, social, toasts and two-factor groups', () => {
    const groups = [
      'avatar',
      'errors',
      'heading',
      'profile',
      'social',
      'subtitle',
      'title',
      'toasts',
      'two_factor',
    ];

    expect(Object.keys(settingsEn.settings).sort()).toEqual(groups);
    expect(Object.keys(settingsUk.settings).sort()).toEqual(groups);
    expect(settingsEn.settings.profile.greeting).toBe('Welcome!');
    expect(settingsUk.settings.profile.greeting).toBe('Вітаємо!');
    expect(settingsUk.settings.social.heading).toBe('Соціальні мережі');
    expect(settingsEn.settings.avatar.change).toBe('Change profile photo');
  });
});
