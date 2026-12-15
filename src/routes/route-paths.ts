const ROUTE_PATHS = {
  home: '/',
  forbidden: '/forbidden',
  serverError: '/server-error',
  boards: '/boards',
  products: '/products',
  orders: '/orders',
  contacts: '/contacts',
  analytics: '/analytics',
  settingsIntegrations: '/settings/integrations',
  settingsWebhooks: '/settings/webhooks',
  settingsBilling: '/settings/billing',
  notFound: '*',
} as const;

export default ROUTE_PATHS;
