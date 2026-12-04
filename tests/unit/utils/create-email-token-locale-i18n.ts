import type { i18n as I18nType } from 'i18next';

import emailTokenEn from '@auth/routes/email-token-catalog/i18n/en.json';
import emailTokenUk from '@auth/routes/email-token-catalog/i18n/uk.json';

import addTestCatalog from './add-test-catalog';
import createRecoveryLocaleI18n from './create-recovery-locale-i18n';

const createEmailTokenLocaleI18n = (
  ...args: Parameters<typeof createRecoveryLocaleI18n>
): I18nType => {
  const instance = createRecoveryLocaleI18n(...args);
  addTestCatalog(instance, { en: emailTokenEn, uk: emailTokenUk });

  return instance;
};

export default createEmailTokenLocaleI18n;
