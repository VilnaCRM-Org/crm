import type lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';

type LocaleCatalogPair = Parameters<typeof lazyCatalogLoader.register>[1];

const publisherMessages: LocaleCatalogPair = {
  en: {
    settings: {
      toasts: {
        saved: 'Changes saved',
        email_sent: 'We sent a confirmation link to the new address',
        password_changed: 'You have changed your password',
        save_failed_transient:
          'The changes could not be saved. Check your connection and try again.',
      },
      social: {
        linked: 'You have linked {{provider}}',
        unlinked: 'You have unlinked {{provider}}',
      },
    },
  },
  uk: {
    settings: {
      toasts: {
        saved: 'Зміни збережено',
        email_sent: 'Ми надіслали посилання для підтвердження на нову адресу',
        password_changed: 'Ви успішно змінили пароль',
        save_failed_transient:
          'Не вдалося зберегти зміни. Перевірте з’єднання та спробуйте ще раз.',
      },
      social: {
        linked: 'Ви успішно підключили {{provider}}',
        unlinked: 'Ви успішно відключили {{provider}}',
      },
    },
  },
};

export default publisherMessages;
