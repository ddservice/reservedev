import { chromium } from 'playwright';
import { validateSafeHttpUrl } from '@reserve/core';

export interface PlaywrightProbeResult {
  url: string;
  finalUrl: string;
  title: string;
  status: number | null;
  hasCaptchaOrChallenge: boolean;
  htmlSnippet: string;
  consoleErrors: string[];
}

/**
 * Deterministic Playwright read-only page inspector for production dynamic JS targets.
 * Respects anti-bot and CAPTCHA gates without attempting bypasses.
 */
export async function probePageWithPlaywright(
  rawUrl: string,
  timeoutMs = 15000,
): Promise<PlaywrightProbeResult> {
  const safeUrl = validateSafeHttpUrl(rawUrl);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'th-TH',
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  try {
    const response = await page.goto(safeUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    await page.waitForTimeout(800);
    const title = await page.title();
    const html = await page.content();
    const hasCaptchaOrChallenge =
      /recaptcha|cf-browser-verification|turnstile|hcaptcha|verify you are human/i.test(html);

    return {
      url: safeUrl,
      finalUrl: page.url(),
      title,
      status: response?.status() ?? null,
      hasCaptchaOrChallenge,
      htmlSnippet: html.slice(0, 4000),
      consoleErrors,
    };
  } finally {
    await context.close();
    await browser.close();
  }
}
