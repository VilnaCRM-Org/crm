import type { i18n as I18nType } from 'i18next';

import en from '@notifications/i18n/en.json';
import uk from '@notifications/i18n/uk.json';
import publisherMessages from '@tests/unit/modules/notifications/helpers/publisher-messages';

import addTestCatalog from './add-test-catalog';
import createContentI18n from './create-notification-content-locale-i18n';

const createNotificationCenterLocaleI18n = (
  ...args: Parameters<typeof createContentI18n>
): I18nType => {
  const instance = createContentI18n(...args);
  addTestCatalog(instance, { en, uk });
  addTestCatalog(instance, publisherMessages);

  return instance;
};

export default createNotificationCenterLocaleI18n;
