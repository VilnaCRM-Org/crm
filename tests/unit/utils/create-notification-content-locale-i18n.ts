import type { i18n as I18nType } from 'i18next';

import contentEn from '@notifications/components/ui-notification-content/i18n/en.json';
import contentUk from '@notifications/components/ui-notification-content/i18n/uk.json';

import addTestCatalog from './add-test-catalog';
import createLocaleI18n from './create-locale-i18n';

const createNotificationContentLocaleI18n = (
  ...args: Parameters<typeof createLocaleI18n>
): I18nType => {
  const instance = createLocaleI18n(...args);
  addTestCatalog(instance, { en: contentEn, uk: contentUk });

  return instance;
};

export default createNotificationContentLocaleI18n;
