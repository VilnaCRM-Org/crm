import { createElement } from 'react';

import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import type { Preview } from '@storybook/react-webpack5';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';

import errorBoundaryEn from '@vilnacrm/platform-module/ui/error-boundary/i18n/en.json';
import errorBoundaryUk from '@vilnacrm/platform-module/ui/error-boundary/i18n/uk.json';
import routeFallbackEn from '@vilnacrm/platform-module/ui/route-fallback/i18n/en.json';
import routeFallbackUk from '@vilnacrm/platform-module/ui/route-fallback/i18n/uk.json';
import footerEn from '@vilnacrm/platform-module/ui/ui-footer/i18n/en.json';
import footerUk from '@vilnacrm/platform-module/ui/ui-footer/i18n/uk.json';
import theme from '@vilnacrm/platform-module/ui/theme';

import { customViewports, initialViewport } from './viewports';

const mainLanguage = process.env.REACT_APP_MAIN_LANGUAGE || 'uk';
const fallbackLanguage = process.env.REACT_APP_FALLBACK_LANGUAGE || 'en';

const i18nInitPromise = i18next.isInitialized
  ? Promise.resolve()
  : i18next
      .use(initReactI18next)
      .init({
        resources: {
          en: { translation: { ...errorBoundaryEn, ...routeFallbackEn, ...footerEn } },
          uk: { translation: { ...errorBoundaryUk, ...routeFallbackUk, ...footerUk } },
        },
        lng: mainLanguage,
        fallbackLng: fallbackLanguage,
        interpolation: { escapeValue: false },
      })
      .then(() => undefined);

const preview: Preview = {
  parameters: {
    viewport: { options: customViewports },
  },
  initialGlobals: {
    viewport: initialViewport,
  },
  loaders: [
    async () => {
      await i18nInitPromise;
      document.documentElement.lang = i18next.language;
      return {};
    },
  ],
  decorators: [
    (Story) =>
      createElement(
        I18nextProvider,
        { i18n: i18next },
        createElement(ThemeProvider, { theme }, createElement(CssBaseline), createElement(Story))
      ),
  ],
};

export default preview;
