/* global document, window, getComputedStyle */
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { URL } from 'node:url';
import { totp } from '../totp.mjs';
import { test, expect } from '@playwright/test';

const openSite = 'http://localhost:4323';
const trigger = page => page.getByRole('button', { name: 'Color theme' });
const scheme = page => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

// Layout and locale tests reload the same site dozens of times from one IP.
// Exercise the unsupported-browser fallback there without spending real challenges.
test.beforeEach(async ({ page }, info) => {
  if (info.tags.includes('@webauthn')) return;
  await page.addInitScript(() => {
    window.PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  });
});

test('desktop skies use only static artwork without JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    const images = new Set();
    page.on('response', (response) => {
      if (response.request().resourceType() === 'image' && response.ok()) images.add(response.url());
    });
    for (const site of [openSite, 'http://localhost:4321']) {
      await page.goto(site);
      await expect(page.getByRole('textbox').first()).toBeVisible();
      expect([...images].filter(url => url.startsWith(site + '/sky/'))).toHaveLength(2);
      for (const file of ['summer', 'summer-west']) {
        expect(images.has(site + '/sky/' + file + '.webp')).toBe(true);
      }
    }
    expect([...images].some(url => url.includes('/api/'))).toBe(false);
  }
  finally {
    await page.close();
  }
});

test('the first layout reserves passkeys and requests only the saved sky before the module runs', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
  const images = [];
  page.on('request', (request) => {
    if (request.url().includes('/sky/')) images.push(new URL(request.url()).pathname);
  });
  const gate = Promise.withResolvers();
  await page.route('**/_astro/*.js', async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('[data-passkey=login]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const card = page.locator('.content');
  const initial = await card.boundingBox();
  await expect(page.locator('.scene')).toHaveCSS('background-color', 'rgb(16, 39, 71)');
  gate.resolve();
  await page.waitForLoadState('networkidle');
  expect(await card.boundingBox()).toEqual(initial);
  expect(images.sort()).toEqual(['/sky/moonrise-east.webp', '/sky/moonrise-moon.webp', '/sky/moonrise.webp']);
});

test('clouds stay behind the card and stationary as the form changes height', async ({ page }) => {
  await page.route('**/api/identify', route => route.fulfill({ json: { step: 'password' } }));
  for (const [width, height] of [[1484, 910], [795, 910], [653, 913], [720, 665], [2180, 800]]) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto('/');
      const scene = page.locator('.scene');
      await expect(scene).toHaveCSS('position', 'fixed');
      await expect(scene).toHaveCSS('z-index', '-1');
      await expect(scene).toHaveCSS('pointer-events', 'none');
      const day = colorScheme === 'light';
      const layer = scene.locator(day ? '.scene__sky_day' : '.scene__sky_night');
      const geometry = () => layer.evaluate((element) => {
        const style = getComputedStyle(element, '::before');
        return {
          x: parseFloat(style.left),
          y: parseFloat(style.top),
          width: parseFloat(style.width),
          height: parseFloat(style.height),
          shiftY: new window.DOMMatrix(style.transform).m42,
        };
      });
      const cloud = await geometry();
      const card = await page.locator('.content').boundingBox();
      expect(cloud.width / cloud.height).toBeCloseTo(day ? 16 / 9 : 4 / 5, 3);
      if (day) {
        expect(cloud.x).toBeLessThanOrEqual(0);
        expect(cloud.width).toBeGreaterThanOrEqual(600);
        if (cloud.x + cloud.width > card.x) expect(cloud.y + cloud.shiftY + cloud.height).toBeLessThan(card.y);
        const tower = await layer.evaluate((element) => {
          const sky = getComputedStyle(element);
          return parseFloat(sky.backgroundPositionX) + parseFloat(sky.backgroundSize) * 0.6;
        });
        expect(tower).toBeGreaterThan(card.x + card.width);
        expect(tower).toBeLessThan(width);
      }
      else {
        // The bank's illuminated shoulder begins 41% across the transparent artwork.
        const shoulder = cloud.x + cloud.width * 0.41;
        expect(shoulder).toBeGreaterThan(card.x + card.width);
        expect(shoulder).toBeLessThan(width - 50);
        expect(cloud.x + cloud.width).toBeGreaterThanOrEqual(width - 1);
        if (height >= 900) {
          expect(cloud.width).toBeGreaterThan(650);
          const moon = await layer.evaluate(element => parseFloat(getComputedStyle(element).backgroundSize));
          expect(moon).toBeGreaterThan(285);
        }
      }
      const email = page.getByLabel('Email address');
      await email.press('Enter');
      await expect(page.locator('#email-error')).toBeVisible();
      expect(await geometry()).toEqual(cloud);
      await email.fill('test@example.org');
      await email.press('Enter');
      await expect(page.locator('#password')).toBeFocused();
      expect(await geometry()).toEqual(cloud);
    }
  }
});

test('the passkey button uses one local decorative icon', async ({ page }) => {
  await page.goto(openSite);
  const button = page.getByRole('button', { name: 'Sign in with a passkey' });
  await expect(button).toBeEnabled();
  const icon = button.locator('svg');
  await expect(icon).toHaveCSS('width', '24px');
  await expect(icon).toHaveAttribute('aria-hidden', 'true');
  await expect(icon).toHaveAttribute('focusable', 'false');
  await page.emulateMedia({ contrast: 'more' });
  await expect(icon).toBeVisible();
});

test('keyboard, pointer, persistence, history and focus work without a page fade', async ({ page }) => {
  await page.goto(openSite);
  await page.keyboard.press('Tab');
  await expect(page.getByText('Skip to content')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(trigger(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'System' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(trigger(page)).toBeFocused();
  await trigger(page).click();
  await page.getByText('Dark', { exact: true }).click();
  await expect(page.locator('#themes')).toBeHidden();
  expect(await scheme(page)).toBe('dark');
  await page.reload();
  expect(await scheme(page)).toBe('dark');
  await page.evaluate(() => {
    window.navigationMarker = true;
    document.startViewTransition = () => {
      throw new Error('Unexpected crossfade');
    };
  });
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeFocused();
  expect(await page.evaluate(() => window.navigationMarker)).toBe(true);
  expect(await scheme(page)).toBe('dark');
  await expect(page.locator('.form__step')).toHaveCSS('height', '0px');
});

test('high contrast, reduced transparency and motion, blocked storage and narrow layouts', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage disabled');
      },
    });
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-contrast', value: 'more' },
    { name: 'prefers-reduced-motion', value: 'reduce' },
    { name: 'prefers-reduced-transparency', value: 'reduce' },
  ] });
  await page.goto('/#invalid');
  await expect(page.locator('#invalid')).toBeFocused();
  await trigger(page).click();
  await expect(page.locator('#themes')).toHaveCSS('box-shadow', 'none');
  await page.getByText('Dark', { exact: true }).click();
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(page.locator('.field__box').first()).toHaveCSS('border-width', '2px');
  await expect(page.locator('.action').first()).toHaveCSS('transition-duration', '0s');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('invite-only sign-in has no public signup and rejects direct visits and invalid links', async ({ page }) => {
  for (const path of ['/', '/open/', '/register/', '/register/index.html', '/register/?token=invalid']) {
    await page.goto(path);
    await expect(page).toHaveURL('/');
    await expect(page.locator('a[href="/register/"], input[name=code], form[action="/api/register"]')).toHaveCount(0);
  }
  await page.goto('/api/join?token=invalid');
  await expect(page).toHaveURL('/#invitation');
  await expect(page.locator('#invitation')).toBeVisible();
});

test('passkey discovery reaches the browser before enrollment and cancellation is quiet', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator.credentials, 'get', {
      value: async ({ publicKey }) => {
        window.discovery = { rpId: publicKey.rpId, count: publicKey.allowCredentials?.length ?? 0 };
        throw new window.DOMException('Cancelled', 'NotAllowedError');
      },
    });
  });
  await page.goto('/');
  const passkey = page.getByRole('button', { name: 'Sign in with a passkey' });
  await passkey.locator('svg').click();
  await expect.poll(() => page.evaluate(() => window.discovery)).toEqual({ rpId: 'localhost', count: 0 });
  await expect(passkey).toBeEnabled();
  await expect(page.locator('[data-error]')).toBeHidden();
  await expect(page.locator('.form__step')).toHaveCSS('height', '0px');
  expect((await page.request.get('/api/me')).status()).toBe(401);
});

test('theme changes animate colors and the backdrop unless motion is reduced', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.scene__sky_day')).toHaveCSS('background-image', /summer\.webp/);
  const night = page.locator('.scene__sky_night');
  await expect(night).toBeHidden();
  await expect(night).toHaveCSS('opacity', '0');
  await page.evaluate(() => {
    window.transitions = [];
    document.addEventListener('transitionrun', (event) => {
      if (event.target.matches('.content, .scene__sky_night')) window.transitions.push(event.propertyName);
    });
  });
  await trigger(page).click();
  await page.getByText('Dark', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.transitions)).toEqual(expect.arrayContaining(['background-color', 'opacity']));
  await expect(night).toHaveCSS('opacity', '1');
  await expect(night).toHaveCSS('background-image', /moonrise\.webp/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.content')).toHaveCSS('transition-duration', '0s');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.scene__sky_night')).transitionDuration)).toBe('0s');
});

test('switching between the solid surface and the sky is immediate', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.transitions = [];
    document.addEventListener('transitionrun', (event) => {
      if (event.target.matches('html, .content, .scene, .scene__sky')) window.transitions.push(event.propertyName);
    });
  });
  for (const width of [640, 641, 390, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    await expect(page.locator('.scene')).toHaveCSS('display', width <= 640 ? 'none' : 'block');
    await page.evaluate(() => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => window.transitions)).toEqual([]);
  }
});

test('enrollment and recovery keep the selected language on every route', async ({ page }) => {
  await page.context().addCookies([{ name: 'entrypact.locale', value: 'ru.RU', url: openSite }]);
  for (const [path, title] of Object.entries({
    'add-passkey': 'Добавить ключ доступа',
    'add-2fa': 'Двухфакторная аутентификация',
    'recovery': 'Резервные коды',
    'verify': 'Подтвердите личность',
    'verify-recovery': 'Использовать резервный код',
  })) {
    const response = await page.request.get(openSite + '/' + path + '/');
    expect(response.headers()['content-language']).toBe('ru-RU');
    const html = await response.text();
    expect(html).toContain('<title>' + title + '</title>');
    expect(html).toContain('Язык и регион');
  }
});

async function readSetup(page) {
  await expect(page.locator('input[type=password]')).toHaveCount(0);
  await expect(page.locator('img[src="/api/setup-qr"]')).toHaveJSProperty('complete', true);
  expect(await page.locator('.enrollment__qr').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  const output = page.locator('[data-enrollment]');
  await expect(output).toHaveText(/^[A-Z2-7]+$/);
  await expect(page.locator('[download]')).toHaveCount(0);
  return output.textContent();
}

async function saveCodes(page) {
  await expect(page.getByRole('heading', { name: 'Recovery codes' })).toBeVisible();
  const output = page.locator('[data-enrollment]');
  await expect(output).not.toBeEmpty();
  const codes = (await output.textContent()).split('\n');
  expect(codes).toHaveLength(10);
  await expect(page.locator('img[src="/api/setup-qr"]')).toHaveCount(0);
  await expect(page.locator('[download]')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  return codes[0];
}

test('native registration, password login and invitation management', async ({ browser, baseURL }) => {
  const email = 'alex@example.org';
  const password = randomBytes(24).toString('hex') + 'Aa1!';
  const native = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await native.goto('/register/');
  await expect(native).toHaveURL('/');
  const security = async () => (await native.context().cookies()).find(item => item.name === 'entrypact.security');
  const first = await security();
  expect(first).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  await expect(native.getByRole('link', { name: 'Create an account' })).toHaveCount(0);
  await native.goto('/api/join?token=' + process.env.ENTRYPACT_BOOTSTRAP_CODE);
  await expect(native).toHaveURL('/register/');
  await expect(native.getByLabel('Invitation code')).toHaveCount(0);
  await trigger(native).click();
  await native.getByText('Dark', { exact: true }).click();
  expect(await scheme(native)).toBe('dark');
  await native.keyboard.press('Escape');
  await native.getByLabel('Full name').fill('Alex');
  await native.getByLabel('Email address').fill(email);
  await native.getByLabel('Password', { exact: true }).fill(password);
  await native.getByRole('button', { name: 'Create account' }).click();
  await expect(native).toHaveURL('/add-passkey/');
  await native.getByRole('link', { name: 'Skip', exact: true }).click();
  await expect(native).toHaveURL('/add-2fa/');
  await expect(native.frameLocator('iframe').locator('body')).toHaveText(/^[A-Z2-7]+$/);
  await native.getByRole('button', { name: 'Skip' }).click();
  await expect(native).toHaveURL('/account/');
  await expect(native.frameLocator('iframe').locator('body')).toContainText('Documentation');
  await native.getByText('Sign out').click();
  await expect(native).toHaveURL('/');
  expect((await security()).value).not.toBe(first.value);
  await native.getByLabel('Email address').fill('unknown@example.org');
  await native.getByRole('button', { name: 'Continue' }).click();
  await expect(native.locator('#unknown')).toBeVisible();
  await native.getByLabel('Email address').fill(email);
  await native.getByRole('button', { name: 'Continue' }).click();
  await expect(native).toHaveURL('/password/');
  await native.getByLabel('Password', { exact: true }).fill(password);
  await native.getByRole('button', { name: 'Sign in' }).click();
  await expect(native).toHaveURL('/account/');
  await native.getByRole('link', { name: 'Members' }).click();
  const invited = 'member@example.org';
  await native.getByLabel('Email address').fill(invited);
  await native.getByText('Create invitation link').click();
  const invitation = native.frameLocator('[name=invite]').locator('body');
  await expect(invitation).toHaveText(/^http:\/\/localhost:4321\/api\/join\?token=[\w-]{32}$/);
  const member = await browser.newPage({ baseURL });
  await member.goto((await invitation.innerText()).trim());
  await expect(member).toHaveURL('/register/');
  await expect(member.getByLabel('Invitation code')).toHaveCount(0);
  await member.getByLabel('Full name').fill('Member');
  await member.getByLabel('Email address').fill(invited);
  await member.getByLabel('Password', { exact: true }).fill(password);
  await member.getByRole('button', { name: 'Create account' }).click();
  await expect(member).toHaveURL('/add-passkey/');
  await expect(member.locator('.intro').first()).toHaveCSS('text-wrap-style', 'balance');
  await member.locator('main img[alt=""]').evaluate(image => image.decode());
  await member.getByRole('link', { name: 'Skip', exact: true }).click();
  await expect(member).toHaveURL('/add-2fa/');
  await member.getByRole('button', { name: 'Skip' }).click();
  await expect(member.getByText('Documentation')).toBeVisible();
  await expect(member.getByText('Metrics')).toHaveCount(0);
  await member.goto('/admin/');
  await expect(member).toHaveURL('/denied/');
  await native.getByLabel('Member email').fill(invited);
  await native.locator('input[name=role]').fill('admin');
  await native.getByRole('button', { name: 'Update role' }).click();
  await expect(native).toHaveURL('/admin/#saved');
  expect((await member.request.get('/api/me')).status()).toBe(401);
  await member.close();
  await native.close();
});

// Each server enforces the real per-IP limit. Isolate the repeated sign-ins.
test.describe('Account security', () => {
  test.use({ baseURL: 'http://localhost:4324' });
  test('password verification, recovery and direct passkey sign-in', async ({ page, baseURL }) => {
    const email = 'alex@example.org';
    const password = randomBytes(24).toString('hex') + 'Aa1!';
    await page.goto('/register/');
    await page.getByLabel('Full name').fill('Alex');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('link', { name: 'Skip', exact: true }).click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByText('Sign out').click();
    const session = await page.context().newCDPSession(page);
    await session.send('WebAuthn.enable');
    await session.send('WebAuthn.addVirtualAuthenticator', {
      options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
    });
    await page.goto('/');
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('link', { name: 'Security' }).click();
    await page.getByText('Add a passkey').click();
    await expect(page.locator('#added')).toBeVisible();
    const discovery = await page.request.post('/api/passkey/generate-authenticate-options', {
      headers: { 'origin': baseURL, 'x-requested-with': 'fetch' },
      data: {},
    });
    expect(discovery.ok()).toBe(true);
    expect((await discovery.json()).allowCredentials ?? []).toEqual([]);
    await page.getByText('Set up an authenticator').click();
    await page.getByLabel('Current password', { exact: true }).filter({ visible: true }).fill(password);
    await page.getByText('Generate setup key').click();
    const key = await readSetup(page);
    await page.getByLabel('Verification code').fill(totp(key));
    await page.getByText('Enable two-factor authentication').click();
    const recovery = await saveCodes(page);
    await expect(page.locator('#saved')).toBeVisible();
    await page.getByText('Sign out').click();
    await page.getByText('Sign in with a passkey').click();
    await expect(page).toHaveURL('/account/');
    async function enterPassword() {
      await page.getByText('Sign out').click();
      await page.getByLabel('Email address').fill(email);
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page).toHaveURL('/verify/');
      expect((await page.request.get('/api/me')).status()).toBe(401);
    }
    const pending = async () => (await page.context().cookies()).some(cookie => cookie.name === 'entrypact.two_factor');
    await enterPassword();
    expect(await pending()).toBe(true);
    const options = page.waitForResponse('**/api/passkey/generate-verify-options');
    await page.getByText('Sign in with a passkey').click();
    expect((await (await options).json()).allowCredentials).toHaveLength(1);
    await expect(page).toHaveURL('/account/');
    expect(await pending()).toBe(false);
    await enterPassword();
    await expect(page.locator('main details, main a:not(.action_plain)')).toHaveCount(0);
    await page.getByRole('link', { name: 'Use a recovery code' }).click();
    await expect(page).toHaveURL('/verify-recovery/');
    await expect(page.getByLabel('Verification code')).toHaveCount(0);
    await page.getByLabel('One-time recovery code').fill('wrong');
    await page.getByRole('button', { name: 'Use recovery code' }).click();
    await expect(page).toHaveURL('/verify-recovery/#invalid');
    await page.getByLabel('One-time recovery code').fill(recovery);
    await page.getByRole('button', { name: 'Use recovery code' }).click();
    await expect(page).toHaveURL('/account/');
    await page.getByRole('link', { name: 'Security' }).click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: /Remove Passkey/ }).click();
    await expect(page.locator('#removed')).toBeVisible();
    expect(await (await page.request.get('/api/keys')).json()).toEqual([]);
    await enterPassword();
    expect((await (await page.request.get('/api/settings')).json()).verifyPasskey).toBe(false);
    await expect(page.locator('[data-verify-passkey]')).toBeHidden();
  });
});

test('hover hint is delayed and dismissible, arrows open the picker and focus the selected option', async ({ page }) => {
  await page.goto('/');
  const hint = page.getByRole('tooltip');
  await trigger(page).hover();
  await expect(hint).toBeHidden();
  await expect(hint).toHaveText('Change theme');
  await expect(hint).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(hint).toBeHidden();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'System' })).toBeFocused();
  await expect(page.locator('#themes')).not.toContainText('Color theme');
  await expect(hint).toBeHidden();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(trigger(page)).toBeFocused();
  await expect(page.locator('#themes')).toBeHidden();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('radio', { name: 'Light' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Language and region' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email address')).toBeFocused();
  await expect(page.locator('#themes')).toBeHidden();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#themes')).toBeHidden();
});

test('registration validates inline after navigation, without submitting incomplete forms', async ({ page }) => {
  let submissions = 0;
  await page.route('**/api/register', (route) => {
    submissions++;
    return route.fulfill({ json: { location: '/denied/' } });
  });
  await page.goto(openSite);
  await page.getByRole('link', { name: 'Create an account' }).click();
  const submit = page.getByRole('button', { name: 'Create account' });
  await expect(page.locator('.content .intro')).toHaveCount(0);
  await expect(submit.locator('svg')).toHaveCount(0);
  await expect(page.getByLabel('Invitation code')).toHaveCount(0);
  await expect(page.locator('[data-rule=length]')).toContainText('Minimum 12 characters');
  await expect(page.locator('#passwordRules')).not.toContainText('128');
  await expect(page.locator('form.form')).toHaveJSProperty('noValidate', true);
  await page.getByLabel('Email address').fill('bad@localhost');
  await submit.click();
  await expect(page.getByLabel('Full name')).toBeFocused();
  await expect(page.locator('[aria-invalid=true]')).toHaveCount(3);
  await expect(page.locator('#email-error')).toContainText('valid email');
  await page.getByLabel('Full name').fill('Example User');
  await page.getByLabel('Email address').fill('example@example.org');
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('Secret123');
  await expect(page.locator('[data-rule][data-met]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Show password' }).click();
  await submit.click();
  await expect(password).toBeFocused();
  await expect(page.locator('[aria-invalid=true]')).toHaveCount(1);
  expect(submissions).toBe(0);
  await password.fill('Example 123!');
  await expect(page.locator('[data-rule][data-met]')).toHaveCount(4);
  await expect(password).not.toHaveAttribute('aria-invalid');
  await password.fill('Example 1234');
  await expect(page.locator('[data-rule=symbol]')).not.toHaveAttribute('data-met');
  await password.fill('Пример пароля 1!');
  await submit.click();
  await expect(page).toHaveURL(openSite + '/denied/');
  expect(submissions).toBe(1);
});

test('mobile sign-in uses a plain surface and labels only respond over their text', async ({ page }) => {
  const images = [];
  page.on('request', (request) => {
    if (request.url().includes('/sky/')) images.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('.scene')).toBeHidden();
  await expect(page.locator('.shell_auth')).toHaveCSS('background-image', 'none');
  await expect(page.locator('.content')).toHaveCSS('box-shadow', 'none');
  await expect(page.locator('.content')).toHaveCSS('border-width', '0px');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  expect(images).toEqual([]);

  const field = page.getByLabel('Email address');
  const label = page.locator('label[for=email]');
  await expect(label).toHaveCSS('font-size', '16px');
  const row = await label.locator('..').boundingBox();
  const text = await label.boundingBox();
  await page.mouse.click(row.x + row.width - 12, text.y + text.height / 2);
  await expect(field).not.toBeFocused();
  await label.click();
  await expect(field).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 840 });
  await expect(page.locator('.scene')).toBeVisible();
  await expect(page.locator('.content')).toHaveCSS('border-color', 'rgba(0, 0, 0, 0)');
});

test('password expands and collapses with the form and respects reduced motion', async ({ page }) => {
  await page.route('**/api/identify', route => route.fulfill({ json: { step: 'password' } }));
  await page.goto('/');
  const step = page.locator('.form__step');
  const field = step.locator('.field');
  await expect(field).toHaveCSS('opacity', '0');
  await expect(field).toHaveCSS('scale', '0.94');
  await expect(step.locator('.form__fields')).toHaveCSS('overflow', 'visible');
  const email = page.getByLabel('Email address');
  await step.evaluate((element) => {
    element.addEventListener('focusin', () => {
      const style = getComputedStyle(element.querySelector('.field'));
      element.dataset.atFocus = [style.opacity, style.scale].join('/');
    });
    element.addEventListener('transitionend', (event) => {
      if (event.target === element && event.propertyName === 'grid-template-rows') {
        element.dataset.finished = element.hasAttribute('aria-hidden') ? 'closed' : 'open';
      }
    });
  });
  await email.fill('example@example.org');
  await email.press('Enter');
  await expect(step).toHaveAttribute('data-finished', 'open');
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await expect(step).toHaveAttribute('data-at-focus', '1/none');
  await email.fill('changed@example.org');
  await expect(step).toHaveAttribute('data-finished', 'closed');
  await expect(step).toHaveCSS('height', '0px');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await email.press('Enter');
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await expect(step).toHaveCSS('transition-duration', '0s');
  await expect(field).toHaveCSS('transition-duration', '0s');
  await email.fill('another@example.org');
  await expect(step).toHaveCSS('transition-duration', '0s');
  await expect(step).toHaveCSS('height', '0px');
});

test('password manager popovers are fully opaque as soon as the extension reveals them', async ({ page }) => {
  await page.goto('/');
  await page.locator('#email').focus();
  const state = await page.evaluate(() => {
    // Password managers can open an empty popover before showing suggestions.
    // iCloud Passwords dismisses its list if computed opacity is below one.
    const list = document.createElement('div');
    list.popover = 'manual';
    list.style.setProperty('opacity', '0', 'important');
    list.style.setProperty('visibility', 'hidden', 'important');
    document.body.append(list);
    list.showPopover();
    const style = getComputedStyle(list);
    const hidden = style.opacity;
    list.style.setProperty('opacity', '1', 'important');
    list.style.setProperty('visibility', 'visible', 'important');
    const result = { hidden, opacity: style.opacity, translate: style.translate };
    list.remove();
    return result;
  });
  expect(state).toEqual({ hidden: '0', opacity: '1', translate: 'none' });
  await expect(page.locator('#email')).toBeFocused();
});

test('email feedback waits for Continue and keeps the autofill anchor stable during edits', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('.content')).toHaveCSS('background-color', 'rgb(27, 30, 38)');
  await expect(page.locator('h1')).toHaveCSS('margin-bottom', '32px');
  const email = page.locator('#email');
  const error = page.locator('#email-error');
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(email).toHaveAttribute('autocomplete', 'username webauthn');
  await expect(page.locator('#password')).toHaveAttribute('autocomplete', 'current-password');
  await next.click();
  for (const text of ['ce', 'r']) {
    await expect(error).toBeVisible();
    expect(await error.evaluate(el => getComputedStyle(el, '::before').maskImage)).toContain('error');
    const anchor = await email.boundingBox();
    await email.click();
    await email.pressSequentially(text);
    await expect(email).toBeFocused();
    expect(await email.boundingBox()).toEqual(anchor);
    await expect(error).toBeEmpty();
    await expect(error).toBeHidden();
    await expect(email).not.toHaveAttribute('aria-invalid');
    await email.blur();
    await expect(error).toBeEmpty();
    await next.click();
    await expect(error).toContainText('valid email');
  }
});

test('only the filled sign-in action has a gap around its focus ring', async ({ page }) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('h1')).toHaveText('Sign in');
    await expect(page.locator('.intro, .field__box > svg, .choice__search svg, [data-sign-in] .action svg')).toHaveCount(0);
    const email = page.getByLabel('Email address');
    const next = page.getByRole('button', { name: 'Continue' });
    const passkey = page.getByRole('button', { name: 'Sign in with a passkey' });
    await email.focus();
    await expect(email).toHaveCSS('outline-style', 'none');
    const box = page.locator('.field__box:has(#email)');
    await expect(box).toHaveCSS('outline-width', '2px');
    await expect(box).toHaveCSS('outline-offset', '-1px');
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await expect(next).toHaveCSS('outline-offset', '3px');
    await page.keyboard.press('Enter');
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(next).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(passkey).toBeFocused();
    await expect(passkey).toHaveCSS('outline-width', '2px');
    await expect(passkey).toHaveCSS('outline-offset', '-1px');
  }
});

test('a saved login can fill both fields before Continue without submitting or moving focus', async ({ page }) => {
  const requests = [];
  await page.route('**/api/{identify,login}', (route) => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ json: { location: '/#invalid' } });
  });
  await page.goto('/');
  const email = page.locator('#email');
  const password = page.locator('#password');
  await expect(password).toBeEditable();
  await expect(password).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('.form__step')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.form__step .field')).toHaveCSS('opacity', '0');
  await email.fill('saved@example.org');
  await password.evaluate((input) => {
    input.value = 'saved-test-value';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await expect(email).toBeFocused();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveValue('saved-test-value');
  await expect(page.locator('.form__step .field')).toHaveCSS('opacity', '1');
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#password-error')).toContainText('Incorrect password');
  expect(requests).toEqual(['/api/login']);
});

test('silent password fills reveal the masked field even with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#email').evaluate((input) => {
    input.value = 'saved@example.org';
  });
  const password = page.locator('#password');
  await password.evaluate((input) => {
    input.value = 'silent-test-value';
  });
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.locator('.form__step .field')).toHaveCSS('opacity', '1');
  await expect(password).toHaveValue('silent-test-value');
  await page.locator('#email').fill('changed@example.org');
  await expect(password).toHaveValue('');
  await expect(page.locator('.form__step')).toHaveCSS('height', '0px');
});

test('sign-in asks for email first, resets on edits and keeps registration rules separate', async ({ page }) => {
  await page.goto('/');
  const password = page.locator('input[name=password]');
  const email = page.getByLabel('Email address');
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(page.locator('.form__step')).toHaveCSS('height', '0px');
  await next.click();
  await expect(next).toBeFocused();
  await expect(email).toHaveAccessibleDescription('Fill in this field');
  await email.fill('bad@localhost');
  await next.click();
  await expect(next).toBeFocused();
  await expect(email).toHaveAccessibleDescription('Enter a valid email address, such as you@example.com');
  await email.fill('missing@example.org');
  const lookup = page.waitForRequest('**/api/identify');
  await next.click();
  expect((await lookup).postDataJSON()).toEqual({ email: 'missing@example.org' });
  await expect(email).toHaveAccessibleDescription('No account was found for this email address');
  await expect(next).toBeFocused();
  await expect(page.locator('.form__step')).toHaveCSS('height', '0px');
  await page.route('**/api/identify', route => route.fulfill({ json: { step: 'password' } }));
  await email.fill('known@example.org');
  await email.press('Enter');
  await expect(password).toBeFocused();
  await password.fill('short');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await email.fill('another@example.org');
  await expect(page.locator('.form__step')).toHaveCSS('height', '0px');
  await expect(password).toHaveValue('');
  await next.click();
  await expect(password).toHaveAttribute('type', 'password');
  await password.fill('short');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#password-error')).toContainText('Incorrect password');
  await expect(password).toBeFocused();
});

test('verification has inline errors', async ({ page }) => {
  await page.goto('/verify/');
  await expect(page.locator('[data-verify-passkey]')).toBeHidden();
  await page.getByLabel('Verification code').fill('abc123');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByLabel('Verification code')).toBeFocused();
  await expect(page.locator('#code-error')).toContainText('six-digit');
});

test('the globe has a delayed tooltip and the dialog only shows the two labeled controls', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const globe = page.getByRole('button', { name: 'Language and region' });
  const hint = page.locator('#localeHint');
  await globe.hover();
  await expect(hint).toBeHidden();
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('Language and region');
  await page.keyboard.press('Escape');
  await expect(hint).toBeHidden();
  await globe.click();
  const dialog = page.getByRole('dialog', { name: 'Language and region' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading')).toHaveCount(0);
  await expect(hint).toBeHidden();
});

test('the search field stays above the list throughout the exit transition', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('.theme__trigger[popovertarget=locales]').click();
  await page.locator('#languageTrigger').click();
  const menu = page.locator('#languageMenu');
  await expect(page.getByRole('combobox')).toBeFocused();
  await expect(menu).toHaveCSS('translate', 'none');
  const layout = await menu.evaluate((popup) => {
    const measure = () => [...popup.querySelectorAll('.choice__search, .choice__options')]
      .map(node => [node.offsetLeft, node.offsetTop, node.offsetWidth, node.offsetHeight]);
    const before = measure();
    popup.hidePopover();
    for (const animation of popup.getAnimations()) {
      animation.pause();
      animation.currentTime = Number(animation.effect.getTiming().duration) / 2;
    }
    return { before, during: measure() };
  });
  expect(layout.during).toEqual(layout.before);
});

test('language badges use pastel meshes and popup and hover transitions respect preferences', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.motion = [];
    document.addEventListener('transitionrun', (event) => {
      if (event.target.id === 'languageMenu') window.motion.push(event.propertyName);
      if (event.target.matches('#languageList button[value=ru]')) window.motion.push('option-' + event.propertyName);
    });
  });
  const motion = () => page.evaluate(() => window.motion);
  await page.locator('.theme__trigger[popovertarget=locales]').click();
  await page.locator('#languageTrigger').click();
  const icons = page.locator('#languageList [data-icon]');
  await expect(icons).toHaveCount(15);
  expect(await icons.evaluateAll(items => items.every(item =>
    getComputedStyle(item).backgroundImage.split('radial-gradient').length > 2))).toBe(true);
  await expect.poll(motion).toContain('translate');
  await page.locator('#languageList button[value=ru]').hover();
  await expect.poll(motion).toContain('option-background-color');
  await page.keyboard.press('Escape');
  await expect(page.locator('#languageMenu')).toBeHidden();
  expect((await motion()).filter(name => name === 'translate')).toHaveLength(2);
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
  await page.locator('#languageTrigger').click();
  await expect(page.locator('#languageMenu')).toHaveCSS('transition-duration', '0s');
  await expect(icons.first()).toHaveCSS('background-image', 'none');
  await expect(page.locator('#languageList button').first()).toHaveCSS('transition-duration', '0s');
});

test('language and region apply immediately and persist independently across navigation', async ({ page }) => {
  await page.goto(openSite, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    window.navigationMarker = true;
  });
  const picker = page.locator('.theme__trigger[popovertarget=locales]');
  await page.locator('#email').fill('pending@example.org');
  await picker.click();
  const panel = page.locator('#locales');
  await expect(panel.locator('select')).toHaveCount(0);
  await expect(panel).not.toContainText('Browser default');
  await expect(panel.getByRole('button', { name: 'Apply' })).toHaveCount(0);
  await expect(page.locator('#languageLabel')).toHaveCSS('font-size', '16px');
  await expect(page.locator('#languageTrigger')).toContainText('English');
  await expect(page.locator('#regionTrigger')).toContainText('United States');
  await expect(panel).toHaveCSS('translate', 'none');
  const original = await page.locator('#regionTrigger').boundingBox();
  await page.locator('#languageTrigger').click();
  await expect(page.locator('#languageMenu')).toBeVisible();
  expect(await page.locator('#regionTrigger').boundingBox()).toEqual(original);
  const languageButton = await page.locator('#languageTrigger').boundingBox();
  await expect(page.locator('#languageMenu')).toHaveCSS('translate', 'none');
  const menu = await page.locator('#languageMenu').boundingBox();
  expect(menu.x).toBeCloseTo(languageButton.x);
  expect(menu.width).toBeCloseTo(languageButton.width);
  expect(menu.y).toBeGreaterThan(languageButton.y + languageButton.height);
  expect(menu.y).toBeLessThan(original.y);
  expect(page.viewportSize().height - menu.y - menu.height).toBeLessThanOrEqual(20);
  const search = panel.getByRole('combobox');
  await expect(search).toBeFocused();
  await search.fill('zzzz');
  await expect(panel.getByRole('status')).toHaveText('No results');
  await search.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  await search.fill('russian');
  await expect(panel.getByRole('option')).toHaveCount(1);
  await search.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru-US');
  await expect(page.locator('#email')).toHaveValue('pending@example.org');
  await expect(page.locator('#languageTrigger')).toBeFocused();
  await page.locator('#regionTrigger').press('ArrowDown');
  await expect(search).toBeFocused();
  await search.fill('Ирланд');
  await panel.getByRole('option', { name: 'Ирландия', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru-IE');
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible();
  expect(await page.evaluate(() => window.navigationMarker)).toBe(true);
  await expect(page.locator('#regionTrigger')).toContainText('Ирландия');
  await page.keyboard.press('Escape');
  await page.locator('#email').fill('bad@localhost');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.locator('#email-error')).toContainText('Укажите корректный адрес');
  await page.getByRole('link', { name: 'Создать аккаунт' }).click();
  await expect(page.locator('#passwordRules')).toContainText('Минимум 12 символов');
  await page.reload();
  await picker.click();
  await expect(page.locator('#languageTrigger')).toContainText('Русский');
  await expect(page.locator('#regionTrigger')).toContainText('Ирландия');
  await expect(panel.getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Создать аккаунт' })).toBeVisible();
});

test('locale search resolves aliases and translated names to the same option', async ({ page }) => {
  await page.goto(openSite, { waitUntil: 'networkidle' });
  await page.locator('.theme__trigger[popovertarget=locales]').click();
  await page.locator('#regionTrigger').click();
  const search = page.getByRole('combobox');
  const results = page.getByRole('option');
  for (const query of ['UK', 'u.k.']) {
    await search.fill(query);
    await expect(results).toHaveText(['United Kingdom', 'Ukraine']);
    await search.press('ArrowDown');
    await expect(results.nth(1)).toHaveAttribute('data-active', '');
  }
  for (const query of ['GBR', 'England', 'вЕлИкОбРиТаНиЯ']) {
    await search.fill(query);
    await expect(results).toHaveCount(1);
    await expect(results).toHaveAccessibleName('United Kingdom');
  }
  await search.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await page.locator('#languageTrigger').click();
  for (const query of ['английский', 'eng']) {
    await search.fill(query);
    await expect(results).toHaveAccessibleName('English');
  }
  for (const query of ['castellano', 'испанский', 'Espanol']) {
    await search.fill(query);
    await expect(results).toHaveAccessibleName('Español');
  }
  await search.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-GB');
});

test('keyboard search, selection and dismissal work on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('.theme__trigger[popovertarget=locales]').click();
  await page.locator('#languageTrigger').press('Enter');
  const search = page.getByRole('combobox');
  await expect(search).toBeFocused();
  await expect(search).toHaveAttribute('aria-activedescendant', 'language-option-0');
  await search.fill('sr');
  await search.press('ArrowDown');
  await expect(search).toHaveAttribute('aria-activedescendant', 'language-option-3');
  await search.press('ArrowUp');
  await expect(search).toHaveAttribute('aria-activedescendant', 'language-option-2');
  await search.press('Escape');
  await expect(page.locator('#languageTrigger')).toBeFocused();
  await page.locator('#regionTrigger').click();
  const menu = page.locator('#regionMenu');
  await expect(menu).toHaveAttribute('aria-modal', 'true');
  await expect(menu).toHaveCSS('translate', '0px');
  const region = await menu.boundingBox();
  expect(region.y + region.height).toBeCloseTo(640);
  expect(region.width).toBe(320);
  await page.setViewportSize({ width: 640, height: 360 });
  await expect.poll(async () => (await menu.boundingBox()).y).toBeLessThan(20);
  const rotated = await menu.boundingBox();
  expect(rotated.y).toBeGreaterThanOrEqual(0);
  expect(rotated.y + rotated.height).toBeCloseTo(360);
  await expect(menu.getByRole('button', { name: 'Back' })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await search.fill('IE');
  await search.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-IE');
  await expect(page.locator('#regionTrigger')).toContainText('Ireland');
  await expect(page.locator('#locales')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.keyboard.press('Escape');
  await expect(page.locator('#locales')).toBeHidden();
});

test('a drawer supports back, scrolling, swipe dismissal and desktop resizing', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const session = await page.context().newCDPSession(page);
  async function swipe(locator, dy) {
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const send = (type, delta) => session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + delta }],
    });
    await send('touchStart', 0);
    for (const step of [0.25, 0.5, 0.75, 1]) await send('touchMove', dy * step);
    await send('touchEnd', dy);
  }

  await page.goto('/', { waitUntil: 'networkidle' });
  const drawer = page.locator('#locales');
  const menu = page.locator('#regionMenu');
  const region = page.locator('#regionTrigger');
  const globe = page.locator('.theme__trigger[popovertarget=locales]');
  await globe.tap();
  await expect(drawer).toHaveAttribute('aria-modal', 'true');
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await region.tap();
  await page.getByRole('combobox').fill('UK');
  await menu.getByRole('button', { name: 'Back' }).tap();
  await expect(menu).toBeHidden();
  await expect(region).toBeFocused();
  await expect(region).toContainText('United States');
  await region.tap();
  await expect(page.getByRole('combobox')).toHaveValue('');
  await expect(menu).toHaveCSS('translate', '0px');
  const list = page.locator('#regionList');
  const initialScroll = await list.evaluate(node => node.scrollTop);
  await swipe(list, -120);
  await expect.poll(() => list.evaluate(node => node.scrollTop)).toBeGreaterThan(initialScroll);
  await swipe(menu.locator('.drawer__handle'), 108);
  await expect(drawer).toBeHidden();
  await expect(menu).toBeHidden();
  await expect(page.locator('main')).not.toHaveAttribute('inert', '');
  await trigger(page).tap();
  const themes = page.locator('#themes');
  await expect(themes).toHaveCSS('translate', '0px');
  await swipe(themes.locator('.drawer__handle'), 90);
  await expect(themes).toBeHidden();

  await globe.tap();
  await region.tap();
  await page.setViewportSize({ width: 1024, height: 760 });
  await expect(menu).not.toHaveAttribute('aria-modal', 'true');
  await expect(menu.locator('.drawer__header')).toBeHidden();
  await expect.poll(async () => (await menu.boundingBox()).width).toBeLessThan(340);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(menu).toHaveCSS('width', '390px');
  await page.close();
});

for (const [system, chosen] of [['dark', 'light'], ['light', 'dark']]) {
  test(`changing locale never paints the system ${system} theme over ${chosen}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.addInitScript(theme => window.localStorage.setItem('theme', theme), chosen);
    await page.goto(openSite, { waitUntil: 'networkidle' });
    await page.locator('.theme__trigger[popovertarget=locales]').click();
    await page.evaluate(() => {
      window.paints = new Set();
      function sample() {
        const root = getComputedStyle(document.documentElement);
        const scene = getComputedStyle(document.querySelector('.scene__sky_night'));
        window.paints.add([root.colorScheme, root.backgroundColor, scene.opacity].join('/'));
        window.requestAnimationFrame(sample);
      }
      sample();
    });
    for (const [field, query, tag] of [['language', 'ru', 'ru-US'], ['region', 'UK', 'ru-GB']]) {
      await page.locator('#' + field + 'Trigger').click();
      const search = page.getByRole('combobox');
      await search.fill(query);
      await search.press('Enter');
      await expect(page.locator('html')).toHaveAttribute('lang', tag);
      await expect(page.locator('#' + field + 'Trigger')).toBeFocused();
    }
    await page.evaluate(() => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => [...window.paints])).toHaveLength(1);
    expect(await scheme(page)).toBe(chosen);
  });
}

test('native locale selection preserves independent choices and private registration', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, locale: 'ar-EG', baseURL });
  const response = await page.goto('/');
  expect(response.headers()['content-language']).toBe('ar-EG');
  expect(response.headers().vary).toContain('Accept-Language');
  expect(response.headers().vary).toContain('Cookie');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('h1')).toHaveText('تسجيل الدخول');
  await page.goto('/translations/ru/register/');
  await expect(page).toHaveURL(baseURL + '/');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('.theme__trigger[popovertarget=locales]').click();
  await page.locator('#languageTrigger').click();
  await page.getByRole('button', { name: 'رجوع' }).click();
  await expect(page.locator('#languageMenu')).toBeHidden();
  await expect(page.locator('#locales')).toBeVisible();
  for (const [id, value] of [['language', 'sr-Latn'], ['region', 'RS']]) {
    if (id === 'region') await page.locator('.theme__trigger[popovertarget=locales]').click();
    await page.locator('#' + id + 'Trigger').click();
    await page.locator(`button[name="${id}"][value="${value}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'sr-Latn');
  }
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  expect((await page.reload()).headers()['content-language']).toBe('sr-Latn-RS');
  await page.goto('/register/');
  await expect(page).toHaveURL(baseURL + '/');
  await page.close();
});

test('registration retains native constraints when scripts are unavailable', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto(openSite);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page).toHaveURL(openSite + '/register/');
  const password = page.getByLabel('Password', { exact: true });
  await expect(page.locator('form.form')).toHaveJSProperty('noValidate', false);
  await password.fill('NoSymbols123');
  expect(await password.evaluate(input => input.validity.patternMismatch)).toBe(true);
  await password.fill('Пример пароля 1!');
  expect(await password.evaluate(input => input.validity.valid)).toBe(true);
  await page.close();
});

test('a saved username opens the password field before the separate password fill', async ({ page }) => {
  await page.goto('/');
  const email = page.locator('#email');
  await email.fill('al');
  await email.evaluate((input) => {
    input.value = '';
    input.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
    input.value = 'alex@example.org';
    input.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertText', data: input.value }));
  });
  const password = page.getByLabel('Password', { exact: true });
  await expect(password).toBeEditable();
  await expect(password.locator('../..')).toHaveCSS('opacity', '1');
  await expect(email).toBeFocused();
  await password.fill('example');
  await expect(password).toHaveValue('example');
});

test('settings failures appear below the heading on all kinds of pages', async ({ page }) => {
  await page.route('**/api/settings', route => route.abort());
  for (const path of ['/', '/verify/', '/account/', openSite + '/register/']) {
    await page.goto(path);
    await expect(page.locator('main > h1 + [data-error]')).toBeVisible();
  }
});

test('conditional passkeys yield to the explicit button and stop on navigation', { tag: '@webauthn' }, async ({ page }) => {
  await page.addInitScript(() => {
    window.requests = [];
    window.PublicKeyCredential.isConditionalMediationAvailable = async () => true;
    window.navigator.credentials.get = ({ publicKey, signal, mediation }) => {
      const request = { mediation: mediation || 'manual', count: publicKey.allowCredentials?.length ?? 0, aborted: false };
      window.requests.push(request);
      if (!mediation) throw new window.DOMException('Cancelled', 'NotAllowedError');
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => {
        request.aborted = true;
        reject(signal.reason);
      }));
    };
  });
  await page.goto(openSite);
  const requests = () => page.evaluate(() => window.requests);
  await expect.poll(requests).toEqual([{ mediation: 'conditional', count: 0, aborted: false }]);
  await page.getByText('Sign in with a passkey').click();
  await expect.poll(requests).toEqual([
    { mediation: 'conditional', count: 0, aborted: true },
    { mediation: 'manual', count: 0, aborted: false },
    { mediation: 'conditional', count: 0, aborted: false },
  ]);
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page).toHaveURL(openSite + '/register/');
  expect((await requests()).at(-1).aborted).toBe(true);
});

test('new members can enroll both factors and sign in with a suggested passkey', { tag: '@webauthn' }, async ({ page }) => {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  const email = randomBytes(8).toString('hex') + '@example.org';
  const password = randomBytes(24).toString('hex') + 'Aa1!';
  async function register() {
    await page.goto(openSite + '/register/');
    await page.getByLabel('Full name').fill('Alex');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
  }
  await register();
  await expect(page).toHaveURL(openSite + '/add-passkey/');
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page).toHaveURL(openSite + '/add-2fa/');
  const key = await readSetup(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const copy = page.getByRole('button', { name: 'Copy setup key' });
  await copy.click();
  await expect(page.locator('.enrollment [role=status]')).toHaveText('Copied');
  expect(await page.evaluate(() => window.navigator.clipboard.readText())).toBe(key);
  await page.evaluate(() => Object.defineProperty(window.navigator, 'clipboard', { value: undefined }));
  await copy.click();
  await expect(page.locator('.enrollment [role=status]')).toContainText('manually');
  expect(await page.evaluate(() => window.getSelection().toString())).toBe(key);
  const code = page.getByLabel('Verification code');
  const near = [-1, 0, 1, 2].map(offset => totp(key, offset));
  await code.fill(['000000', '111111', '222222', '333333', '444444'].find(value => !near.includes(value)));
  await page.getByText('Enable two-factor authentication').click();
  await expect(page.locator('h1 + [data-error]')).toContainText('invalid');
  expect(await readSetup(page)).toBe(key);
  await code.fill(totp(key));
  await page.getByText('Enable two-factor authentication').click();
  await saveCodes(page);
  await expect(page).toHaveURL(openSite + '/account/');
  await page.getByText('Sign out').click();
  await expect(page).toHaveURL(openSite + '/');
  await register();
  await expect(page.locator('h1 + [data-error]')).toContainText('already exists');
  await expect(page.getByLabel('Full name')).toHaveValue('Alex');
  // The virtual authenticator automatically approves the conditional request.
  // Never click the passkey button in this flow.
  const verified = page.waitForResponse('**/api/passkey/verify-authentication');
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  expect((await verified).ok()).toBe(true);
  await expect(page).toHaveURL(openSite + '/account/');
});
