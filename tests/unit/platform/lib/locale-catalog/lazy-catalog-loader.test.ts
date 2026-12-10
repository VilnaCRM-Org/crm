import i18next, { type i18n as I18nInstance } from 'i18next';

import type { LocaleCatalogPair } from '@/platform/types/locale-catalog/locale-catalog-pair';
import lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';

import createPlatformI18n from '../../utils/create-platform-i18n';

const FIXTURE_CATALOG: LocaleCatalogPair = {
  en: { fixture: { title: 'Forgot your password?', back: 'Back' } },
  uk: { fixture: { title: 'Забули пароль?', back: 'Назад' } },
};

const createInstance = (seeded: Record<string, unknown> = {}): I18nInstance =>
  createPlatformI18n('uk', ['en'], { en: seeded, uk: seeded });

describe('LazyCatalogLoader', () => {
  it('registers a catalog for both locales in the translation namespace', () => {
    const instance = createInstance();

    lazyCatalogLoader.register(instance, FIXTURE_CATALOG);

    expect(instance.getResourceBundle('en', 'translation')).toEqual(FIXTURE_CATALOG.en);
    expect(instance.getResourceBundle('uk', 'translation')).toEqual(FIXTURE_CATALOG.uk);
    expect(instance.t('fixture.title')).toBe('Забули пароль?');
    expect(instance.t('fixture.title', { lng: 'en' })).toBe('Forgot your password?');
  });

  it.each([
    ['en', 'Back'],
    ['uk', 'Назад'],
  ])('merges the %s copy into an existing namespace instead of replacing it', (locale, back) => {
    const instance = createInstance({
      sign_in: { title: 'Authentication' },
      fixture: { seeded: 'kept' },
    });

    lazyCatalogLoader.register(instance, FIXTURE_CATALOG);

    expect(instance.getResource(locale, 'translation', 'sign_in.title')).toBe('Authentication');
    expect(instance.getResource(locale, 'translation', 'fixture.seeded')).toBe('kept');
    expect(instance.getResource(locale, 'translation', 'fixture.back')).toBe(back);
  });

  it('waits for an instance that is not initialized yet and registers once it is', () => {
    const instance = i18next.createInstance();

    lazyCatalogLoader.register(instance, FIXTURE_CATALOG);

    expect(instance.isInitialized).toBeUndefined();
    expect('getResourceBundle' in instance).toBe(false);
    instance.init({ lng: 'uk', fallbackLng: 'uk', resources: {}, initAsync: false });

    expect(instance.getResourceBundle('en', 'translation')).toEqual(FIXTURE_CATALOG.en);
    expect(instance.getResourceBundle('uk', 'translation')).toEqual(FIXTURE_CATALOG.uk);
  });
});
