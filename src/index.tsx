import * as React from 'react';
import { createRoot } from 'react-dom/client';

import '@/styles/fonts.css';

import errorPageLoader from '@/components/error-boundary/error-page-loader';
import ERROR_PAGE_FONT_FACES from '@/components/error-page/config/error-page-fonts';
import type { ErrorPageModule } from '@/components/types/error-page';
import sessionSeedSource from '@/config/env/session-seed-source';
import shellRegistrarSource from '@/config/shell-registrar-source';
import AppProviders from '@/providers/app-providers';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';
import Connectivity from '@vilnacrm/platform-module/connectivity/browser-connectivity-adapter';
import containerProvider from '@vilnacrm/platform-module/di/container';
import { boundaryErrorReporter } from '@vilnacrm/platform-module/error-reporting';
import observabilityCore from '@vilnacrm/platform-module/observability';
import FontFaceLoader from '@vilnacrm/platform-module/reliability/font-face-loader';
import pageReloadNavigator from '@vilnacrm/platform-module/reliability/page-reload-navigator';
import PostLoadPrefetcher from '@vilnacrm/platform-module/reliability/post-load-prefetcher';
import type { RecoverableError } from '@vilnacrm/platform-module/reliability/types';
import appConfigSource from '@vilnacrm/platform-module/runtime-config';
import sessionStore from '@vilnacrm/platform-module/session';
import UIErrorBoundary from '@vilnacrm/platform-module/ui/error-boundary';
import ErrorFallback from '@vilnacrm/platform-module/ui/error-boundary/error-fallback';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';

import App from './app';
import i18n from './i18n';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error(i18n.t('root_element_missing'));
}

const root = createRoot(rootElement);

observabilityCore.init();
muiThemeShellLoader.load().catch(() => undefined);
new Connectivity(useConnectivityStore).attach(window);
containerProvider.use('shell', shellRegistrarSource);
sessionStore.seed(sessionSeedSource.read());

const BOOTSTRAP_RECOVERY: RecoverableError = {
  recoverable: true,
  strategy: 'reload',
  messageKey: 'error_boundary.bootstrap',
  severity: 'fatal',
};

const reloadPage = (): void => {
  pageReloadNavigator.reload();
};

// Parse the runtime configuration before rendering so a malformed deployment fails loudly here
// instead of silently degrading to defaults (issue #145). This is a synchronous read of the
// inline JSON block in the HTML shell — no fetch, no await, no paint-path cost. An unhandled
// throw would leave an empty #root, which a screen reader cannot distinguish from "still
// loading", so the failure is rendered through the shell's own accessible error fallback.
let configError: Error | undefined;

try {
  appConfigSource.load();
} catch (cause) {
  configError = cause instanceof Error ? cause : new Error(String(cause));
  observabilityCore.report(configError, { source: 'bootstrap:runtime-config' });
}

if (configError) {
  root.render(
    <ErrorFallback
      error={configError}
      recovery={BOOTSTRAP_RECOVERY}
      reset={reloadPage}
      reload={reloadPage}
    />
  );
} else {
  root.render(
    <React.StrictMode>
      <UIErrorBoundary surface="app" reporter={boundaryErrorReporter}>
        <AppProviders>
          <App />
        </AppProviders>
      </UIErrorBoundary>
    </React.StrictMode>
  );
  new PostLoadPrefetcher<ErrorPageModule | void>({
    items: [errorPageLoader, new FontFaceLoader(document.fonts, ERROR_PAGE_FONT_FACES)],
  }).attach(window);
}
