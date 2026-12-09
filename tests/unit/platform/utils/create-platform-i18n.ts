import i18n, { type i18n as I18nType } from 'i18next';
import { initReactI18next } from 'react-i18next';

type PlatformLocale = 'en' | 'uk';
type PlatformTranslation = Record<string, unknown>;
type PlatformResources = Partial<Record<PlatformLocale, PlatformTranslation>>;

const createPlatformI18n = (
  locale: PlatformLocale,
  alsoLoaded: readonly PlatformLocale[] = [],
  resources: PlatformResources = {}
): I18nType => {
  const instance = i18n.createInstance();
  instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: locale,
    resources: Object.fromEntries(
      [locale, ...alsoLoaded].map((loaded) => [
        loaded,
        { translation: structuredClone(resources[loaded] ?? {}) },
      ])
    ),
    interpolation: { escapeValue: false },
    initAsync: false,
  });

  return instance;
};

export default createPlatformI18n;
