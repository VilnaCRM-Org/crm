import shellRegistrars from '@/config/dependency-injection-config';
import notificationsRegistrar from '@/modules/notifications/config/di';
import userRegistrarSource from '@tests/unit/modules/user/helpers/user-registrars';
import type { ModuleRegistrar } from '@vilnacrm/platform-module/di/types';

const registrarNames = (registrars: readonly ModuleRegistrar[]): string[] =>
  registrars.map((registrar) => registrar.constructor.name);

describe('user registrar source', () => {
  const expected = shellRegistrars.items.filter(
    (registrar) => registrar !== notificationsRegistrar
  );

  it('drops only the notifications registrar from the shell aggregator', () => {
    expect(expected).toHaveLength(shellRegistrars.items.length - 1);
  });

  it('registers the shell aggregator list minus notifications, in the same order', async () => {
    const { items } = await userRegistrarSource.load();

    expect(registrarNames(items)).toEqual(registrarNames(expected));
    expect(items.every((registrar, index) => registrar === expected[index])).toBe(true);
  });
});
