import 'reflect-metadata';

import { container, type DependencyContainer } from 'tsyringe';

import runtimeConfigRegistrar from '@/platform/config/runtime-config/di';
import errorRegistrar from '@/platform/lib/error-handling/di';
import errorReportingRegistrar from '@/platform/lib/error-reporting/di';
import httpClientRegistrar from '@/platform/lib/https-client/di';
import localeFormatterRegistrar from '@/platform/lib/locale-formatter/di';
import observabilityRegistrar from '@/platform/lib/observability/di';
import resilienceRegistrar from '@/platform/lib/resilience/di';
import securityEventRegistrar from '@/platform/lib/security-events/di';
import errorsRegistrar from '@/platform/utils/error-parsing/di';
import type { RegistrarSource } from '@vilnacrm/platform-module/di/types';

const PLATFORM_REGISTRARS = [
  runtimeConfigRegistrar,
  errorsRegistrar,
  errorRegistrar,
  errorReportingRegistrar,
  resilienceRegistrar,
  httpClientRegistrar,
  localeFormatterRegistrar,
  observabilityRegistrar,
  securityEventRegistrar,
];

const platformTestContainer: DependencyContainer = container.createChildContainer();

PLATFORM_REGISTRARS.forEach((registrar) => registrar.register(platformTestContainer));

export const platformTestRegistrarSource: RegistrarSource = {
  load: async () => ({ items: PLATFORM_REGISTRARS }),
};

export default platformTestContainer;
