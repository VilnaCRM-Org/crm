import notificationEn from '@/modules/notifications/features/notifications/i18n/en.json';
import notificationUk from '@/modules/notifications/features/notifications/i18n/uk.json';
import { NOTIFICATION_SEED } from '@/modules/notifications/features/notifications/repositories';

describe('notification seed copy', () => {
  it('pins the uk seed strings as golden text', () => {
    expect(notificationUk.notification_center.seed).toEqual({
      password_changed: 'Ви успішно змінили пароль',
      email_sent: 'Ми надіслали посилання для підтвердження на нову адресу',
      saved: 'Зміни збережено',
    });
  });

  it('pins the en seed strings as golden text', () => {
    expect(notificationEn.notification_center.seed).toEqual({
      password_changed: 'You have changed your password',
      email_sent: 'We sent a confirmation link to the new address',
      saved: 'Changes saved',
    });
  });

  it('holds exactly the three seed keys and no others', () => {
    [notificationEn, notificationUk].forEach((catalog) => {
      expect(Object.keys(catalog)).toEqual(['notification_center']);
      expect(Object.keys(catalog.notification_center)).toEqual([
        'seed',
        'broadcast',
        'history',
        'time',
        'bell',
      ]);
      expect(Object.keys(catalog.notification_center.seed).sort()).toEqual([
        'email_sent',
        'password_changed',
        'saved',
      ]);
    });
  });

  it('holds the five history strings and the time pattern in both locales', () => {
    [notificationEn, notificationUk].forEach((catalog) => {
      expect(Object.keys(catalog.notification_center.history).sort()).toEqual([
        'empty',
        'heading',
        'mark_all_read',
        'unread',
      ]);
      expect(catalog.notification_center.time).toBe('{{value, datetime}}');
    });
    expect(notificationUk.notification_center.history.heading).toBe('Сповіщення');
    expect(notificationEn.notification_center.history.heading).toBe('Notifications');
  });

  it('holds exactly the broadcast strings the parser can name, in both locales', () => {
    expect(notificationUk.notification_center.broadcast).toEqual({
      maintenance_planned: 'Заплановано технічні роботи',
      new_version: 'Доступна нова версія CRM',
    });
    expect(notificationEn.notification_center.broadcast).toEqual({
      maintenance_planned: 'Maintenance is planned',
      new_version: 'A new version of the CRM is available',
    });
  });

  it('holds the unread count in the CLDR plural families of each locale', () => {
    expect(notificationEn.notification_center.bell).toEqual({
      unread_count_one: '{{count}} unread notification',
      unread_count_other: '{{count}} unread notifications',
    });
    expect(notificationUk.notification_center.bell).toEqual({
      unread_count_one: '{{count}} непрочитане сповіщення',
      unread_count_few: '{{count}} непрочитані сповіщення',
      unread_count_many: '{{count}} непрочитаних сповіщень',
      unread_count_other: '{{count}} непрочитаного сповіщення',
    });
  });

  it('resolves every seed message key in both locales', () => {
    NOTIFICATION_SEED.items.forEach((record) => {
      const name = record.messageKey.replace('notification_center.seed.', '');

      [notificationEn, notificationUk].forEach((catalog) => {
        expect(Reflect.get(catalog.notification_center.seed, name)).toEqual(expect.any(String));
      });
    });
  });
});
