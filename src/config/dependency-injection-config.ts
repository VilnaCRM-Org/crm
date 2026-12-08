import 'reflect-metadata';

import { container } from 'tsyringe';

import notificationsRegistrar from '@/modules/notifications/config/di';
import userModuleRegistrar from '@/modules/user/config/di';
import errorRegistrar from '@/services/error/di';
import errorReportingRegistrar from '@/services/error-reporting/di';
import httpClientRegistrar from '@/services/https-client/di';
import localeFormatterRegistrar from '@/services/locale-formatter/di';
import observabilityRegistrar from '@/services/observability/di';
import resilienceRegistrar from '@/services/resilience/di';
import securityEventRegistrar from '@/services/security-events/di';
import type { ModuleRegistrar } from '@vilnacrm/crm-platform/di/types';
import errorUtilsRegistrar from '@vilnacrm/crm-platform/errors/di';
import runtimeConfigRegistrar from '@vilnacrm/crm-platform/runtime-config/di';

const registrars: ModuleRegistrar[] = [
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
];

registrars.forEach((registrar) => registrar.register(container));

export default container;
