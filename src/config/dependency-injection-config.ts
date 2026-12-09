import 'reflect-metadata';

import notificationsRegistrar from '@/modules/notifications/config/di';
import userModuleRegistrar from '@/modules/user/config/di';
import type { ModuleRegistrarSet } from '@vilnacrm/crm-platform/di/types';
import errorRegistrar from '@vilnacrm/crm-platform/error-handling/di';
import errorUtilsRegistrar from '@vilnacrm/crm-platform/error-parsing/di';
import errorReportingRegistrar from '@vilnacrm/crm-platform/error-reporting/di';
import httpClientRegistrar from '@vilnacrm/crm-platform/https-client/di';
import localeFormatterRegistrar from '@vilnacrm/crm-platform/locale-formatter/di';
import observabilityRegistrar from '@vilnacrm/crm-platform/observability/di';
import resilienceRegistrar from '@vilnacrm/crm-platform/resilience/di';
import runtimeConfigRegistrar from '@vilnacrm/crm-platform/runtime-config/di';
import securityEventRegistrar from '@vilnacrm/crm-platform/security-events/di';

const shellRegistrars: ModuleRegistrarSet = {
  items: [
    runtimeConfigRegistrar,
    errorUtilsRegistrar,
    errorRegistrar,
    errorReportingRegistrar,
    resilienceRegistrar,
    httpClientRegistrar,
    localeFormatterRegistrar,
    observabilityRegistrar,
    securityEventRegistrar,
    userModuleRegistrar,
    notificationsRegistrar,
  ],
};

export default shellRegistrars;
