import 'reflect-metadata';

import notificationsRegistrar from '@/modules/notifications/config/di';
import userModuleRegistrar from '@/modules/user/config/di';
import type { ModuleRegistrarSet } from '@vilnacrm/platform-module/di/types';
import errorRegistrar from '@vilnacrm/platform-module/error-handling/di';
import errorUtilsRegistrar from '@vilnacrm/platform-module/error-parsing/di';
import errorReportingRegistrar from '@vilnacrm/platform-module/error-reporting/di';
import httpClientRegistrar from '@vilnacrm/platform-module/https-client/di';
import localeFormatterRegistrar from '@vilnacrm/platform-module/locale-formatter/di';
import observabilityRegistrar from '@vilnacrm/platform-module/observability/di';
import resilienceRegistrar from '@vilnacrm/platform-module/resilience/di';
import runtimeConfigRegistrar from '@vilnacrm/platform-module/runtime-config/di';
import securityEventRegistrar from '@vilnacrm/platform-module/security-events/di';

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
