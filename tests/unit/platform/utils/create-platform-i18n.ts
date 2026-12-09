import i18n, { type i18n as I18nType } from 'i18next';
import { initReactI18next } from 'react-i18next';

import errorBoundaryEn from '@/platform/components/error-boundary/i18n/en.json';
import errorBoundaryUk from '@/platform/components/error-boundary/i18n/uk.json';
import routeFallbackEn from '@/platform/components/route-fallback/i18n/en.json';
import routeFallbackUk from '@/platform/components/route-fallback/i18n/uk.json';
import footerEn from '@/platform/components/ui-footer/i18n/en.json';
import footerUk from '@/platform/components/ui-footer/i18n/uk.json';

type PlatformLocale = 'en' | 'uk';
type PlatformTranslation = Record<string, unknown>;
type PlatformResources = Partial<Record<PlatformLocale, PlatformTranslation>>;

const PLATFORM_CATALOGS: PlatformResources = {
  en: { ...errorBoundaryEn, ...routeFallbackEn, ...footerEn },
  uk: { ...errorBoundaryUk, ...routeFallbackUk, ...footerUk },
};

const createPlatformI18n = (
  locale: PlatformLocale,
  alsoLoaded: readonly PlatformLocale[] = [],
  resources: PlatformResources = PLATFORM_CATALOGS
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
