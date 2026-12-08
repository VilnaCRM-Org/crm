import 'reflect-metadata';

import { container, type DependencyContainer } from 'tsyringe';

import errorRegistrar from '@/platform/error/di';
import errorReportingRegistrar from '@/platform/error-reporting/di';
import errorsRegistrar from '@/platform/errors/di';
import httpClientRegistrar from '@/platform/https-client/di';
import localeFormatterRegistrar from '@/platform/locale-formatter/di';
import resilienceRegistrar from '@/platform/resilience/di';
import runtimeConfigRegistrar from '@/platform/runtime-config/di';
import securityEventRegistrar from '@/platform/security-events/di';
import observabilityRegistrar from '@/services/observability/di';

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

export default platformTestContainer;
