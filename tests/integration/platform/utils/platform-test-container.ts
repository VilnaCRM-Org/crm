import 'reflect-metadata';

import { container, type DependencyContainer } from 'tsyringe';

import errorsRegistrar from '@/platform/errors/di';

const PLATFORM_REGISTRARS = [errorsRegistrar];

const platformTestContainer: DependencyContainer = container.createChildContainer();

PLATFORM_REGISTRARS.forEach((registrar) => registrar.register(platformTestContainer));

export default platformTestContainer;
