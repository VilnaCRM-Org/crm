import 'reflect-metadata';

import { container } from 'tsyringe';

import runtimeConfigRegistrar from '@/config/runtime/di';
import type { ModuleRegistrar } from '@/config/types/module-registrar';
import notificationsRegistrar from '@/modules/notifications/config/di';
import userModuleRegistrar from '@/modules/user/config/di';
import errorRegistrar from '@/services/error/di';
import errorReportingRegistrar from '@/services/error-reporting/di';
import httpClientRegistrar from '@/services/https-client/di';
import localeFormatterRegistrar from '@/services/locale-formatter/di';
import observabilityRegistrar from '@/services/observability/di';
import resilienceRegistrar from '@/services/resilience/di';
import securityEventRegistrar from '@/services/security-events/di';
import errorUtilsRegistrar from '@vilnacrm/crm-platform/errors/di';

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
