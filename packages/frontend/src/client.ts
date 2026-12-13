import type { ClientMessages } from '@frontend/i18n';
import { enhanceForms, setFieldError } from '@frontend/validation';
import { setupHeaderPickers } from '@frontend/theme';

const mobile = window.matchMedia('(max-width: 640px), (max-height: 500px) and (pointer: coarse)');
function enableDrawers() {
  if (!mobile.matches) return;
  mobile.removeEventListener('change', enableDrawers);
  void import('@frontend/drawer').then(({ setupDrawers }) => setupDrawers(mobile));
}
mobile.addEventListener('change', enableDrawers);
enableDrawers();

const find = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const enhanced = { 'X-Requested-With': 'fetch' };
let revision = 0;
let t: ClientMessages;

function showError(message = t.failed) {
  const box = find('[data-error]')!;
  box.textContent = message;
  box.hidden = false;
  box.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest' });
}

async function populate() {
  const view = ++revision;
  const member = find('.shell')!.hasAttribute('data-member');
  const settingsResponse = await fetch('/api/settings');
  if (!settingsResponse.ok) throw new Error();
  const settings = await settingsResponse.json();
  if (revision !== view) return;
  if ((location.pathname === '/add-passkey/' || location.pathname === '/add-2fa/' || location.pathname === '/recovery/') && !settings.signedIn) return location.replace('/#expired');
  if (settings.verifyPasskey) find('[data-verify-passkey]')?.removeAttribute('hidden');
  if (settings.locale) {
    root.lang = settings.locale.tag;
    const popup = find('#locales')!;
    popup.dataset.region = settings.locale.region;
    const enhance = async () => {
      const [{ setupSelect }, { localeAliases }] = await Promise.all([
        import('@frontend/select'),
        import('@common/locale-search'),
      ]);
      for (const type of ['language', 'region'] as const) {
        setupSelect(popup.querySelector('#' + type)!, {
          value: settings.locale[type],
          aliases: code => localeAliases(type, code),
        });
      }
    };
    if (popup.matches(':popover-open')) void enhance();
    else popup.addEventListener('beforetoggle', enhance, { once: true });
  }
  if (settings.signedIn && location.pathname === '/' && !location.hash) {
    location.replace('/account/');
    return;
  }
  if (settings.registrationMode !== 'invite-only') find('[data-invite]')?.setAttribute('hidden', '');
  if (!member) return;
  const response = await fetch('/api/me');
  if (revision !== view) return;
  if (response.status === 401) return location.replace('/#expired');
  if (!response.ok) throw new Error();
  const account = await response.json();
  if (account.role !== 'admin') {
    find('[data-admin]')?.remove();
    if (location.pathname === '/admin/') return location.replace('/denied/');
  }
  const who = find('[data-identity]');
  if (who) who.textContent = `${account.name} · ${account.email}`;
  const apps = find('[data-apps]');
  if (apps) {
    const template = find<HTMLTemplateElement>('#app')!;
    if (!account.apps.length) apps.textContent = t.empty;
    for (const app of account.apps) {
      const link = template.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
      link.href = '/api/open?app=' + encodeURIComponent(app.slug);
      link.querySelector('.app__symbol')!.textContent = app.name[0].toUpperCase();
      link.querySelector('.app__name')!.textContent = app.name;
      apps.append(link);
    }
  }
  const status = find('[data-factor]');
  if (status) {
    status.textContent = account.twoFactor ? t.enabled : t.factorIntro;
    find('[data-setup]')!.hidden = account.twoFactor;
    find('[data-disable]')!.hidden = !account.twoFactor;
  }
  const keys = find('[data-keys]');
  if (keys) {
    const response = await fetch('/api/keys');
    if (!response.ok) throw new Error();
    const template = find<HTMLTemplateElement>('#key')!;
    for (const key of await response.json()) {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLFormElement;
      const date = new Date(key.createdAt).toLocaleString(root.lang, { dateStyle: 'medium', timeStyle: 'short' });
      row.querySelector('span')!.textContent = `${key.name || t.key} · ${date}`;
      row.querySelector('button')!.setAttribute('aria-label', `${t.remove} ${row.querySelector('span')!.textContent}`);
      row.querySelector('input')!.value = key.id;
      keys.append(row);
    }
  }
  const members = find('[data-members]');
  if (members) {
    const { setupSelect } = await import('@frontend/select');
    if (view !== revision) return;
    setupSelect(find('#role')!, { options: account.roles.map((role: string) => ({ value: role, label: role })) });
    const list = await fetch('/api/members', { headers: enhanced });
    if (!list.ok) throw new Error();
    for (const item of await list.json()) {
      const row = document.createElement('div');
      row.className = 'member';
      const role = document.createElement('strong');
      role.textContent = item.role;
      row.append(item.email, role);
      members.append(row);
    }
  }
}

const root = document.documentElement;
let themeTimer: number;
function animateTheme() {
  root.dataset.switched = '';
  root.dataset.switching = '';
  window.clearTimeout(themeTimer);
  themeTimer = window.setTimeout(() => delete root.dataset.switching, 300);
}
mobile.addEventListener('change', () => delete root.dataset.switching);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (find('input[name=theme][value=system]:checked')) animateTheme();
});
// Closing the theme picker forces layout before the radio's change event.
document.addEventListener('click', (event) => {
  if (event.target instanceof HTMLInputElement && event.target.name === 'theme') animateTheme();
}, { capture: true });
document.addEventListener('change', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.name !== 'theme') return;
  try {
    window.localStorage.setItem('theme', input.value);
  }
  catch {
    // The chosen theme still applies for this visit.
  }
});

function passwordStep(form: HTMLFormElement, visible: boolean, focus = false) {
  const fieldset = form.querySelector('fieldset')!;
  const password = fieldset.querySelector('input')!;
  const toggle = fieldset.querySelector<HTMLButtonElement>('[data-eye]')!;
  fieldset.toggleAttribute('data-autofill', visible && !focus);
  if (visible) fieldset.removeAttribute('aria-hidden');
  else fieldset.setAttribute('aria-hidden', 'true');
  password.required = visible;
  password.tabIndex = visible ? 0 : -1;
  toggle.hidden = !visible;
  form.querySelector('[data-submit-label]')!.textContent = visible ? t.signin : t.next;
  if (!visible) {
    if (password.value) password.value = '';
    password.type = 'password';
    toggle.setAttribute('aria-pressed', 'false');
    setFieldError(password, '');
  }
  else if (focus) {
    // Autofill popups anchor to the input's bounds. Focus once the reveal settles.
    const origin = document.activeElement;
    const reveal = fieldset.getAnimations({ subtree: true }).filter(animation =>
      animation instanceof CSSTransition && ['grid-template-rows', 'scale'].includes(animation.transitionProperty));
    void Promise.allSettled(reveal.map(animation => animation.finished)).then(() => {
      if (form.isConnected && password.required && document.activeElement === origin) password.focus();
    });
  }
}

function setupSignIn(form: HTMLFormElement) {
  const email = form.querySelector<HTMLInputElement>('input[name=email]')!;
  const step = form.querySelector('fieldset')!;
  const password = step.querySelector('input')!;
  let address = email.value;
  const filled = () => !!password.value || password.matches(':autofill');
  passwordStep(form, filled() || email.matches(':autofill'));
  email.addEventListener('input', (event) => {
    // iCloud Passwords clears the username, inserts it in one event, then fills
    // the password separately. Open the field before that second operation.
    const replacement = event instanceof InputEvent && (event.inputType === 'insertReplacementText'
      || (!event.isTrusted && event.inputType === 'insertText' && event.data === email.value));
    const autofilled = email.value && email.validity.valid && (email.matches(':autofill') || replacement);
    if (address && address !== email.value && password.required) passwordStep(form, false);
    address = email.value;
    if (autofilled && !password.required) passwordStep(form, true);
  });
  const reveal = () => {
    if (password.required || !filled()) return;
    address = email.value;
    passwordStep(form, true);
  };
  password.addEventListener('input', reveal);
  password.addEventListener('change', reveal);
  password.addEventListener('focus', () => {
    if (!password.required) passwordStep(form, true);
  });
  // Silent fills change :placeholder-shown and expand the row even without input events.
  new ResizeObserver(reveal).observe(step);
  form.addEventListener('submit', reveal, { capture: true });
}

function applyTheme(scope: ParentNode, theme?: string) {
  if (theme) scope.querySelector<HTMLInputElement>(`input[name=theme][value="${theme}"]`)!.checked = true;
}

function setupCopy(data: HTMLElement, key: string) {
  const button = data.parentElement!.querySelector<HTMLButtonElement>('[data-copy-key]')!;
  const status = data.parentElement!.nextElementSibling!;
  let timer: number;
  button.disabled = false;
  button.addEventListener('click', async () => {
    window.clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(key);
      button.dataset.done = '';
      status.textContent = button.dataset.copied!;
      status.classList.add('hiddenText');
    }
    catch {
      delete button.dataset.done;
      data.focus();
      window.getSelection()?.selectAllChildren(data);
      status.textContent = button.dataset.manual!;
      status.classList.remove('hiddenText');
    }
    timer = window.setTimeout(() => {
      delete button.dataset.done;
      status.textContent = '';
      status.classList.add('hiddenText');
    }, 2500);
  });
}

async function loadEnrollment(data: HTMLElement) {
  data.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(data.dataset.enrollment!);
    if (!response.ok) throw new Error();
    const value = await response.text();
    if (data.dataset.enrollment === '/api/setup-key') {
      // Separate groups visually without adding whitespace to the copied key.
      for (const part of value.match(/.{1,4}/g) ?? []) {
        const group = document.createElement('span');
        group.textContent = part;
        data.append(group);
      }
      setupCopy(data, value);
    }
    else data.textContent = value;
  }
  catch {
    if (!data.isConnected) return;
    data.closest('.enrollment')!.setAttribute('hidden', '');
    find('form[action="/api/confirm"]')?.setAttribute('hidden', '');
    showError(t.setupExpired);
  }
  finally {
    data.removeAttribute('aria-busy');
  }
}

function mount() {
  setupHeaderPickers();
  t = JSON.parse(find('.shell')!.dataset.messages!);
  enhanceForms(t);
  for (const notice of document.querySelectorAll<HTMLElement>('.notice[id]')) {
    notice.hidden = '#' + notice.id !== location.hash;
    if (!notice.hidden) {
      notice.classList.add('notice_visible');
      notice.tabIndex = -1;
      notice.focus();
    }
  }
  for (const control of document.querySelectorAll<HTMLElement>('[data-eye]')) control.hidden = false;
  const signIn = find<HTMLFormElement>('[data-sign-in]');
  if (signIn) setupSignIn(signIn);
  if (signIn && root.hasAttribute('data-passkeys')) {
    const login = find<HTMLButtonElement>('[data-passkey=login]')!;
    void passkey(login, true);
    // The server's challenge cookie expires in five minutes. Refresh on return to a stale form.
    signIn.querySelector('#email')!.addEventListener('focus', () => {
      if (!login.disabled && Date.now() - challengeStarted > 240000) void passkey(login, true);
    });
  }
  find('iframe[name=invite]')?.setAttribute('hidden', '');
  const data = find('[data-enrollment]');
  if (data) void loadEnrollment(data);
  const shell = find('.shell')!;
  populate().catch(() => {
    if (shell.isConnected) showError(t.loadFailed);
  });
}

const pages = new Set(['/', '/password/', '/register/', '/add-passkey/', '/add-2fa/', '/recovery/', '/account/', '/admin/', '/security/', '/verify/', '/verify-recovery/', '/denied/']);
async function navigate(destination: string, push = true, localeField?: string) {
  const url = new URL(destination, location.href);
  if (url.origin !== location.origin || !pages.has(url.pathname)) return location.assign(url.href);
  ceremony?.abort();
  const view = ++revision;
  try {
    const response = await fetch(url);
    if (view !== revision) return;
    if (response.redirected) return location.replace(response.url);
    if (!response.ok) throw new Error();
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    if (view !== revision) return;
    const theme = find<HTMLInputElement>('input[name=theme]:checked')?.value;
    if (push) history.pushState(null, '', url);
    document.title = page.title;
    root.lang = page.documentElement.lang;
    root.dir = page.documentElement.dir;
    const previous = find('.shell')!;
    // Resolve the theme before focus or scrolling can paint the incoming shell.
    const incoming = page.querySelector('.shell')!;
    root.toggleAttribute('data-auth', !incoming.hasAttribute('data-member'));
    const scene = previous.querySelector('.scene');
    if (scene) {
      incoming.querySelector('.scene')?.replaceWith(scene);
    }
    applyTheme(incoming, theme);
    previous.replaceWith(incoming);
    window.scrollTo(0, 0);
    const heading = find('h1')!;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    mount();
    if (localeField) {
      // Preserve unfinished entries in memory only, on the same form and page.
      for (const input of previous.querySelectorAll<HTMLInputElement>('.form .field input[id], .form [data-choice-input]')) {
        const next = document.getElementById(input.id);
        if (next instanceof HTMLInputElement && next.name === input.name) next.value = input.value;
      }
      find<HTMLInputElement>('[data-sign-in] input[name=email]')?.dispatchEvent(new Event('input'));
      if (previous.querySelector('[data-sign-in] fieldset:not([aria-hidden])')) {
        passwordStep(find<HTMLFormElement>('[data-sign-in]')!, true);
      }
      find<HTMLInputElement>('input[autocomplete=new-password]')?.dispatchEvent(new Event('input'));
      const popup = find('#locales')!;
      popup.setAttribute('data-restored', '');
      popup.showPopover();
      popup.addEventListener('beforetoggle', () => popup.removeAttribute('data-restored'), { once: true });
      find('#' + localeField + 'Trigger')?.focus({ preventScroll: true });
    }
  }
  catch {
    location.assign(url.href);
  }
}

let ceremony: AbortController | undefined;
let challengeStarted = 0;
async function passkey(button: HTMLButtonElement, conditional = false) {
  ceremony?.abort();
  ceremony = new AbortController();
  challengeStarted = Date.now();
  const { signal } = ceremony;
  const registration = button.dataset.passkey === 'register';
  let verifying = false;
  if (!conditional) {
    button.disabled = true;
    find('[data-error]')!.hidden = true;
  }
  try {
    const { startRegistration, startAuthentication, browserSupportsWebAuthnAutofill, WebAuthnAbortService } = await import('@simplewebauthn/browser');
    if (conditional && !await browserSupportsWebAuthnAutofill()) return;
    signal.throwIfAborted();
    signal.addEventListener('abort', () => WebAuthnAbortService.cancelCeremony(), { once: true });
    const call = async (path: string, body: object) => {
      const response = await fetch('/api/passkey/' + path, {
        signal,
        method: 'POST',
        headers: { ...enhanced, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error();
      }
      return response.json();
    };
    const options = button.dataset.passkey === 'verify' ? 'generate-verify-options' : 'generate-authenticate-options';
    const optionsJSON = await call(registration ? 'generate-register-options' : options, {});
    signal.throwIfAborted();
    const response = registration
      ? await startRegistration({ optionsJSON })
      : await startAuthentication({
          optionsJSON,
          useBrowserAutofill: conditional,
          overrideGetOptions: options => ({ ...options, signal }),
        });
    signal.throwIfAborted();
    verifying = true;
    button.disabled = true;
    const result = await call(registration ? 'verify-registration' : 'verify-authentication', { response });
    if (!signal.aborted) await navigate(registration && location.pathname === '/add-passkey/' ? '/add-2fa/' : result.location);
  }
  catch (error) {
    if (signal.aborted || !button.isConnected || (conditional && !verifying)) return;
    if (error instanceof Error && ['NotAllowedError', 'AbortError'].includes(error.name)) {
      button.disabled = false;
      button.focus();
      if (button.dataset.passkey === 'login') void passkey(button, true);
      return;
    }
    showError(registration ? t.failed : t.passkeyFailed);
  }
  finally {
    if (!conditional || verifying) button.disabled = false;
  }
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || event.defaultPrevented) return;
  const button = event.target.closest('button');
  if (button?.hasAttribute('data-eye')) {
    const input = button.parentElement!.querySelector('input')!;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
  }
  if (button?.dataset.passkey) void passkey(button);
  const link = event.target.closest('a');
  if (!link || link.hash === '#content' || link.origin !== location.origin || !pages.has(link.pathname)
    || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  void navigate(link.href);
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method !== 'post') return;
  event.preventDefault();
  if (form.hasAttribute('data-remove') && !window.confirm(t.confirmRemove)) return;
  const button = event.submitter instanceof HTMLButtonElement ? event.submitter : form.querySelector<HTMLButtonElement>('button:not([type=button])')!;
  const localePopup = form.closest<HTMLElement>('#locales');
  if (localePopup?.hasAttribute('aria-busy')) return;
  localePopup?.setAttribute('aria-busy', 'true');
  const menu = localePopup?.querySelector<HTMLElement>('.choice__menu:popover-open');
  menu?.hidePopover();
  const closing = menu && Promise.allSettled(menu.getAnimations().map(animation => animation.finished));
  const identifying = form.hasAttribute('data-sign-in') && !!form.querySelector('fieldset[aria-hidden]');
  const action = identifying ? '/api/identify' : new URL(form.action).pathname;
  // Keep Continue in the tab order while the email lookup is pending.
  if (action === '/api/identify') {
    if (button.hasAttribute('aria-disabled')) return;
    button.setAttribute('aria-disabled', 'true');
  }
  else button.disabled = true;
  const body = new URLSearchParams();
  if (button.name) body.set(button.name, button.value);
  for (const [key, value] of new FormData(form)) body.append(key, String(value));
  if (action === '/api/identify') body.delete('password');
  try {
    const response = await fetch(action, { method: 'POST', headers: enhanced, body });
    if (!form.isConnected) return;
    if (response.status === 429) return showError(t.limit);
    find('[data-error]')!.hidden = true;
    if (form.target) {
      if (!response.ok) return showError();
      const output = find(`[data-output="${form.target}"]`)!;
      output.textContent = await response.text();
      output.hidden = false;
      output.focus();
      form.reset();
    }
    else {
      if (!response.ok) return showError();
      const { location: next, step } = await response.json();
      if (!form.isConnected) return;
      if (localePopup) {
        await closing;
        if (!form.isConnected) return;
        await navigate(location.href, false, localePopup.matches(':popover-open') ? button.name : undefined);
        return;
      }
      if (form.hasAttribute('data-sign-in')) {
        const input = form.querySelector<HTMLInputElement>('input[name=email]')!;
        if (action === '/api/identify') {
          if (input.value !== body.get('email') || !form.querySelector('fieldset[aria-hidden]')) return;
          if (step === 'password') return passwordStep(form, true, true);
          if (step !== 'unknown') return showError();
          setFieldError(input, find('#unknown')!.textContent!);
          return;
        }
        if (next === '/#invalid') {
          if (input.value !== body.get('email')) return;
          const password = form.querySelector<HTMLInputElement>('input[name=password]')!;
          setFieldError(password, t.wrongPassword);
          password.select();
          return;
        }
      }
      if ((action === '/api/register' && next?.startsWith('/register/#')) || next === '/add-2fa/#invalid') {
        const notice = document.getElementById(next.split('#')[1]);
        if (notice) {
          for (const box of document.querySelectorAll<HTMLElement>('.notice[id]')) box.hidden = true;
          return showError(notice.textContent!);
        }
      }
      await navigate(next);
    }
  }
  catch {
    showError();
  }
  finally {
    localePopup?.removeAttribute('aria-busy');
    if (action === '/api/identify') button.removeAttribute('aria-disabled');
    else button.disabled = false;
  }
});
window.addEventListener('popstate', () => {
  if (location.hash !== '#content') void navigate(location.href, false);
});
window.addEventListener('pageshow', event => event.persisted && location.reload());
applyTheme(document, root.dataset.theme);
delete root.dataset.theme;
mount();
