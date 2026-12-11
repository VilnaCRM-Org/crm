import 'reflect-metadata';

import { container } from 'tsyringe';

import shellRegistrars from '@/config/dependency-injection-config';
import containerProvider from '@vilnacrm/platform-module/di/container';

shellRegistrars.items.forEach((registrar) => registrar.register(container));
containerProvider.use('shell', { load: async () => ({ items: [] }) });

export const shellContainerLoaded = containerProvider.load('shell');

export default container;
