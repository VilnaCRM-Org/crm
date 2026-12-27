import { test, expect } from '@tests/e2e/utils/fixtures';
import expectNoAxeViolations from '@tests/utils/a11y/expect-no-axe-violations';

const CANCEL = 'Скасувати';
const DISABLED_GREY = 'rgb(145, 150, 152)';
const READABLE = 'rgb(27, 35, 39)';

const pageWith = (
  style: string
): string => `<!doctype html><html lang="uk"><head><title>Scan</title>
  <style>button { background: #fff; color: ${DISABLED_GREY}; } ${style}</style></head>
  <body><main><h1>Scan</h1><button type="button">${CANCEL}</button></main></body></html>`;

test.describe('What an axe scan measures', () => {
  test('waits for a button that is still fading in from its disabled colour', async ({ page }) => {
    await page.setContent(
      pageWith(`button { transition: color 1s step-end; } .on button { color: ${READABLE}; }`)
    );
    const button = page.getByRole('button', { name: CANCEL });
    await expect(button).toHaveCSS('color', DISABLED_GREY);
    await page.evaluate(() => document.body.classList.add('on'));

    await expectNoAxeViolations(page);
    await expect(button).toHaveCSS('color', READABLE);
  });

  test('still fails on a colour that stays too light', async ({ page }) => {
    await page.setContent(pageWith(''));

    await expect(expectNoAxeViolations(page)).rejects.toThrow('color-contrast');
  });

  test('does not wait for an animation without an end', async ({ page }) => {
    await page.setContent(
      pageWith(`button { color: ${READABLE}; animation: turn 1s linear infinite; }
        @keyframes turn { to { outline-offset: 2px; } }`)
    );

    await expectNoAxeViolations(page);
  });
});
