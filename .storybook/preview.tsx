import type { Preview } from '@storybook/react-webpack5';
import type { ViewportMap } from 'storybook/viewport';
import resources from '../src/i18n/localization.json';
import comingSoonEn from '@/components/coming-soon/i18n/en.json';
import comingSoonUk from '@/components/coming-soon/i18n/uk.json';
import appShellEn from '@/components/ui-app-shell/i18n/en.json';
import appShellUk from '@/components/ui-app-shell/i18n/uk.json';
import policyEn from '@/modules/user/components/ui-password-policy-rules/i18n/en.json';
import policyUk from '@/modules/user/components/ui-password-policy-rules/i18n/uk.json';
import notificationContentEn from '@/modules/notifications/features/notifications/components/ui-notification-content/i18n/en.json';
import notificationContentUk from '@/modules/notifications/features/notifications/components/ui-notification-content/i18n/uk.json';
import SidebarCollapseSource from '@/components/ui-sidebar/sidebar-collapse-source';
import lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';
import containerProvider from '@vilnacrm/platform-module/di/container';
import shellRegistrarSource from '@/config/shell-registrar-source';
import userMenuEn from '@/modules/user/features/settings/components/user-menu/i18n/en.json';
import userMenuUk from '@/modules/user/features/settings/components/user-menu/i18n/uk.json';
import notificationsEn from '@/modules/notifications/features/notifications/i18n/en.json';
import notificationsUk from '@/modules/notifications/features/notifications/i18n/uk.json';
import settingsEn from '@/modules/user/features/settings/i18n/en.json';
import settingsUk from '@/modules/user/features/settings/i18n/uk.json';
import noticeEn from '@auth/components/recovery-codes-notice/i18n/en.json';
import noticeUk from '@auth/components/recovery-codes-notice/i18n/uk.json';
import emailTokenEn from '@auth/routes/email-token-catalog/i18n/en.json';
import emailTokenUk from '@auth/routes/email-token-catalog/i18n/uk.json';
import recoveryEn from '@auth/routes/recovery-catalog/i18n/en.json';
import recoveryUk from '@auth/routes/recovery-catalog/i18n/uk.json';
import twoFactorEn from '@auth/routes/two-factor-catalog/i18n/en.json';
import twoFactorUk from '@auth/routes/two-factor-catalog/i18n/uk.json';
import { initReactI18next } from 'react-i18next';
import i18next from 'i18next';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import theme from '@vilnacrm/platform-module/ui/theme';
import '../src/styles/fonts.css';

const mainLanguage = process.env.REACT_APP_MAIN_LANGUAGE || 'uk';
const fallbackLanguage = process.env.REACT_APP_FALLBACK_LANGUAGE || 'en';

export const i18nInitPromise = i18next.isInitialized
  ? Promise.resolve()
  : i18next
      .use(initReactI18next)
      .init({
        resources,
        lng: mainLanguage,
        fallbackLng: fallbackLanguage,
        interpolation: { escapeValue: false },
      })
      .catch((error) => {
        console.error('Failed to initialize Storybook i18n', error);
        throw error;
      });

lazyCatalogLoader.register(i18next, { en: recoveryEn, uk: recoveryUk });
lazyCatalogLoader.register(i18next, { en: policyEn, uk: policyUk });
lazyCatalogLoader.register(i18next, { en: settingsEn, uk: settingsUk });
lazyCatalogLoader.register(i18next, { en: appShellEn, uk: appShellUk });
lazyCatalogLoader.register(i18next, { en: comingSoonEn, uk: comingSoonUk });
lazyCatalogLoader.register(i18next, { en: userMenuEn, uk: userMenuUk });
lazyCatalogLoader.register(i18next, { en: twoFactorEn, uk: twoFactorUk });
lazyCatalogLoader.register(i18next, { en: emailTokenEn, uk: emailTokenUk });
lazyCatalogLoader.register(i18next, { en: noticeEn, uk: noticeUk });
lazyCatalogLoader.register(i18next, { en: notificationsEn, uk: notificationsUk });
lazyCatalogLoader.register(i18next, { en: notificationContentEn, uk: notificationContentUk });

const customViewports: ViewportMap = {
  xs: {
    name: 'XS (320)',
    styles: { width: '320px', height: '568px' },
    type: 'mobile',
  },
  sm: {
    name: 'SM (480)',
    styles: { width: '480px', height: '800px' },
    type: 'mobile',
  },
  md: {
    name: 'MD (768)',
    styles: { width: '768px', height: '1024px' },
    type: 'tablet',
  },
  lg: {
    name: 'LG (1024)',
    styles: { width: '1024px', height: '768px' },
    type: 'desktop',
  },
  xl: {
    name: 'XL (1440)',
    styles: { width: '1440px', height: '900px' },
    type: 'desktop',
  },
};

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    viewport: {
      options: customViewports,
    },
  },
  initialGlobals: {
    viewport: { value: 'lg', isRotated: false },
  },
  beforeEach: () => {
    new SidebarCollapseSource().write(false);
  },
  loaders: [
    async () => {
      containerProvider.use('shell', shellRegistrarSource);
      await containerProvider.load('shell');
      await i18nInitPromise;
      document.documentElement.lang = i18next.language;
      return {};
    },
  ],
  decorators: [
    (Story) => (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Story />
      </ThemeProvider>
    ),
  ],
};

export default preview;
