import type { i18n as I18nType } from 'i18next';

import policyEn from '@/modules/user/components/ui-password-policy-rules/i18n/en.json';
import policyUk from '@/modules/user/components/ui-password-policy-rules/i18n/uk.json';
import recoveryEn from '@auth/routes/recovery-catalog/i18n/en.json';
import recoveryUk from '@auth/routes/recovery-catalog/i18n/uk.json';

import addTestCatalog from './add-test-catalog';
import createLocaleI18n from './create-locale-i18n';

const createRecoveryLocaleI18n = (...args: Parameters<typeof createLocaleI18n>): I18nType => {
  const instance = createLocaleI18n(...args);
  addTestCatalog(instance, { en: recoveryEn, uk: recoveryUk });
  addTestCatalog(instance, { en: policyEn, uk: policyUk });

  return instance;
};

export default createRecoveryLocaleI18n;
