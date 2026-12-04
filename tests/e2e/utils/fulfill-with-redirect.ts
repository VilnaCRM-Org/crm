import type { Route } from '@playwright/test';

export default function fulfillWithRedirect(route: Route, location: string): Promise<void> {
  return route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: `<!doctype html><script>location.replace(${JSON.stringify(location)});</script>`,
  });
}
