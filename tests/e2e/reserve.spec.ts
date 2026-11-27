import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  process.env.RESERVE_SCREENSHOT_DIR || path.resolve(process.cwd(), 'test-results', 'screenshots');

function shotPath(name: string): string {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

test.describe('RESERVE Web App Verification', () => {
  test('E2E flows: login, error states, spotlight, products, Omkoi calendar, cart, settings @e2e', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByText('RESERVE')).toBeVisible();
    await expect(page.getByRole('heading', { name: /PS5 Thailand Stock/i })).toBeVisible();
    await expect(page.getByText('Sony Store PlayStation 5 Console (1TB Disc)')).toBeVisible();
    await page.screenshot({ path: shotPath('01-desktop-light-products.png') });

    // Spotlight Cmd/Ctrl+K
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: 'Spotlight Search' })).toBeVisible();
    await page.screenshot({ path: shotPath('02-desktop-spotlight.png') });
    await page.keyboard.press('Escape');

    // Verify Error state on bad password, then sign in cleanly
    await page.getByRole('button', { name: /Sign In/i }).click();
    const authDialog = page.getByRole('dialog', { name: /Operator Sign In/i });
    await authDialog.getByPlaceholder(/reserve-local-2026/i).fill('wrong-password');
    await authDialog.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(authDialog.getByRole('alert')).toBeVisible();
    await page.screenshot({ path: shotPath('03-desktop-auth-error.png') });

    await authDialog.getByPlaceholder(/reserve-local-2026/i).fill('reserve-local-2026');
    await authDialog.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page.getByRole('button', { name: /admin/i })).toBeVisible();

    // Activity Monitor + run stock poll
    await page.getByRole('button', { name: 'Activity Monitor' }).click();
    await expect(page.getByRole('heading', { name: 'Activity Monitor' })).toBeVisible();
    await page.getByRole('button', { name: 'Run Stock Poll' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: shotPath('04-desktop-light-activity.png') });

    // Retailers coverage
    await page.getByLabel('Workspace navigation').getByRole('button', { name: /Retailers/i }).click();
    await expect(page.getByRole('heading', { name: 'Thailand Retailer Coverage' })).toBeVisible();
    await expect(page.getByText('unsupported').first()).toBeVisible();

    // Omkoi Nature Reservation Calendar
    await page.getByLabel('Workspace navigation').getByRole('button', { name: 'Omkoi Calendar' }).click();
    await expect(page.getByText(/เขตรักษาพันธุ์สัตว์ป่าอมก๋อย/)).toBeVisible();
    await page.screenshot({ path: shotPath('05-desktop-light-omkoi-calendar.png') });

    // Assisted Cart preparation from Stock & Products inspector
    await page.getByLabel('Workspace navigation').getByRole('button', { name: /Stock & Products/i }).click();
    await page.getByText('Sony Store PlayStation 5 Pro Console (2TB)').click();
    await page.getByRole('button', { name: /Prepare Assisted Cart Target/i }).click();
    await expect(page.getByRole('heading', { name: /Assisted Cart/i })).toBeVisible();
    await page.screenshot({ path: shotPath('06-desktop-light-cart-gate.png') });

    // System Settings + SSRF Error Banner verification
    await page.getByLabel('Workspace navigation').getByRole('button', { name: 'System Settings' }).click();
    await expect(page.getByRole('heading', { name: 'System Settings' })).toBeVisible();
    await page.getByPlaceholder(/hooks\.example\.com/i).fill('http://127.0.0.1:9999/hook');
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: /Blocked private or loopback host/i }),
    ).toBeVisible();
    await page.screenshot({ path: shotPath('07-desktop-settings-error-banner.png') });

    // Dark Mode verification
    await page.getByRole('button', { name: /Switch to Dark Mode/i }).click();
    await page.getByLabel('Workspace navigation').getByRole('button', { name: 'Omkoi Calendar' }).click();
    await page.screenshot({ path: shotPath('08-desktop-dark-omkoi-calendar.png') });

    await page.getByLabel('Workspace navigation').getByRole('button', { name: /Stock & Products/i }).click();
    await page.screenshot({ path: shotPath('09-desktop-dark-products.png') });

    expect(consoleErrors.filter((e) => !e.includes('401') && !e.includes('400'))).toEqual([]);
  });

  test('Accessibility audit in Light and Dark modes @a11y', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const lightScan = await new AxeBuilder({ page }).analyze();
    expect(lightScan.violations).toEqual([]);

    await page.getByRole('button', { name: /Switch to Dark Mode/i }).click();
    await page.waitForTimeout(200);
    const darkScan = await new AxeBuilder({ page }).analyze();
    expect(darkScan.violations).toEqual([]);
  });

  test('Responsive Tablet and Mobile layouts without horizontal overflow @responsive', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/');
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(tabletOverflow).toBe(false);
    await page.screenshot({ path: shotPath('10-tablet-products.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({ path: shotPath('11-mobile-products.png') });

    await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
    await page.getByRole('button', { name: 'Omkoi Calendar' }).click();
    await page.screenshot({ path: shotPath('12-mobile-omkoi-calendar.png') });
  });
});
