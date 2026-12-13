/* global document, navigator */
import { test, expect } from '@playwright/test';
import { renderSVG } from 'uqr';
import { AxeBuilder } from '@axe-core/playwright';

async function render(page, path) {
  // Stable data keeps names, dates and secrets out of reference images.
  const tag = await page.evaluate(() => navigator.language);
  const { language, region } = new Intl.Locale(tag);
  const data = {
    identify: { step: 'password' },
    settings: { verifyPasskey: path === '/verify/', registrationMode: path === '/register/' ? 'open' : 'invite-only', signedIn: path.startsWith('/add-') || path === '/recovery/', locale: { tag, language, region, selected: 'auto', country: 'auto' } },
    me: {
      name: 'Alex Taylor',
      email: 'alex@example.org',
      role: 'admin',
      roles: ['admin', 'user'],
      apps: [{ name: 'Documentation', slug: 'docs' }, { name: 'Metrics', slug: 'metrics' }],
      twoFactor: false,
    },
    keys: [],
    members: [{ email: 'alex@example.org', role: 'admin' }, { email: 'sam@example.org', role: 'user' }],
  };
  const key = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRST';
  await page.route('**/api/**', (route) => {
    const name = route.request().url().split('/').pop();
    if (name === 'setup-key') return route.fulfill({ body: key });
    if (name === 'setup-qr') return route.fulfill({
      contentType: 'image/svg+xml',
      body: renderSVG('otpauth://totp/example.org:alex@example.org?secret=' + key + '&issuer=example.org', { border: 4, ecc: 'M' }),
    });
    if (name === 'recovery-codes') return route.fulfill({ body: Array.from({ length: 10 }, (_, i) => 'DEMO' + i + '-ExampleForTesting').join('\n') });
    return route.fulfill({ json: data[name] });
  });
  if (path === '/register/') path = 'http://localhost:4323/register/';
  await page.goto(path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
}

for (const [name, path] of Object.entries({
  login: '/',
  password: '/password/',
  register: '/register/',
  passkeyOffer: '/add-passkey/',
  factorOffer: '/add-2fa/',
  recovery: '/recovery/',
  verify: '/verify/',
  verifyRecovery: '/verify-recovery/',
  denied: '/denied/',
  applications: '/account/',
  security: '/security/',
  members: '/admin/',
})) {
  test(name, async ({ page }) => {
    await render(page, path);
    if (name === 'security') await page.getByText('Set up an authenticator').click();
    for (const [colorScheme, width] of [['light', 1280], ['dark', 360]]) {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 840 });
      await expect(page).toHaveScreenshot(`${name}-${colorScheme}.png`);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
}

for (const locale of ['ru-RU', 'es-ES', 'en-GB', 'en-US']) {
  test.describe(locale, () => {
    test.use({ locale });
    test('language badge reflects the flag palette with a separate region choice', async ({ page }) => {
      await render(page, '/');
      await page.locator('.theme__trigger[popovertarget=locales]').click();
      await expect(page.locator('#locales')).toHaveScreenshot(`locale-${locale}.png`);
    });
  });
}

test.describe('Arabic', () => {
  test.use({ locale: 'ar-EG' });

  test('language preferences and mirrored sign-in', async ({ page }) => {
    await render(page, '/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', { name: 'اللغة والمنطقة' }).click();
    await expect(page).toHaveScreenshot('locale-ar.png');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
  });
});

test('searchable language and region menus', async ({ page }) => {
  await render(page, '/');
  await page.locator('.theme__trigger[popovertarget=locales]').click();
  await expect(page.locator('#locales')).toHaveCSS('translate', 'none');
  await page.locator('#languageTrigger').click();
  await expect(page.getByRole('combobox')).toBeFocused();
  await expect(page).toHaveScreenshot('locale-language.png');
  await page.keyboard.press('Escape');
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.locator('#locales')).toHaveAttribute('aria-modal', 'true');
  await expect(page).toHaveScreenshot('locale-drawer.png');
  await page.locator('#regionTrigger').click();
  await page.getByRole('combobox').fill('ireland');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page).toHaveScreenshot('locale-region.png');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
});

test('a shared role select validates and waits for explicit form submission', async ({ page }) => {
  await render(page, '/admin/');
  const role = page.locator('#roleTrigger');
  await page.getByLabel('Member email').fill('sam@example.org');
  await page.getByRole('button', { name: 'Update role' }).click();
  await expect(role).toBeFocused();
  await expect(role).toHaveAttribute('aria-invalid', 'true');
  await role.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeFocused();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(role).toContainText('user');
  await expect(role).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('input[name=role]')).toHaveValue('user');
  await expect(page.locator('#roleMenu')).toBeHidden();
  await expect(page).toHaveURL('/admin/');
});

test('mobile theme drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await render(page, '/');
  await page.getByRole('button', { name: 'Color theme' }).click();
  await expect(page.locator('#themes')).toHaveAttribute('aria-modal', 'true');
  await expect(page).toHaveScreenshot('theme-drawer.png');
});

test('mobile sign-in in light mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await render(page, '/');
  await expect(page).toHaveScreenshot('login-mobile-light.png');
});

test('email sign-in steps', async ({ page }) => {
  await render(page, '/');
  await page.getByLabel('Email address').fill('alex@example.org');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await expect(page).toHaveScreenshot('login-password.png');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});

test('desktop sign-in in dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await render(page, '/');
  await expect(page).toHaveScreenshot('login-desktop-dark.png');
});

test('narrow desktop keeps clouds clear of the card', async ({ page }) => {
  await render(page, '/');
  await page.setViewportSize({ width: 653, height: 913 });
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await expect(page).toHaveScreenshot(`login-narrow-${colorScheme}.png`);
  }
});

test('theme popup and system colors', async ({ page }) => {
  await render(page, '/');
  await page.getByRole('button', { name: 'Color theme' }).click();
  await expect(page).toHaveScreenshot('theme.png');
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await expect(page).toHaveScreenshot('forced-colors.png');
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCSS('transition-duration', '0s');
});

test('live registration requirements and error feedback', async ({ page }) => {
  await render(page, '/register/');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByLabel('Password', { exact: true }).fill('Secret123');
  await expect(page).toHaveScreenshot('registration-progress.png', { fullPage: true });
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page).toHaveScreenshot('registration-errors.png', { fullPage: true });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
});
