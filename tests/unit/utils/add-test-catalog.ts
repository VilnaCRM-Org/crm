import type { i18n as I18nType } from 'i18next';

import type lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';

type LocaleCatalogPair = Parameters<typeof lazyCatalogLoader.register>[1];

const addTestCatalog = (instance: I18nType, catalog: LocaleCatalogPair): void => {
  instance.addResourceBundle('en', 'translation', catalog.en, true);
  instance.addResourceBundle('uk', 'translation', catalog.uk, true);
};

export default addTestCatalog;
