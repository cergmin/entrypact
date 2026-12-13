export interface SelectOption {
  value: string;
  label: string;
  icon?: string;
  lang?: string;
}

interface Options {
  options?: SelectOption[];
  value?: string;
  aliases?: (value: string) => string[];
}

// Browsers can retain the previous anchor fallback after a viewport resize.
function placeMenu(menu: HTMLElement) {
  if (menu.querySelector<HTMLElement>('.drawer__header')!.offsetHeight) {
    if (menu.hasAttribute('data-positioned')) {
      menu.removeAttribute('style');
      menu.removeAttribute('data-positioned');
      menu.removeAttribute('data-above');
    }
    return;
  }
  const trigger = menu.parentElement!.querySelector('.choice__trigger')!;
  const bounds = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  const bottom = top + (viewport?.height ?? window.innerHeight);
  const above = bounds.top - top;
  const below = bottom - bounds.bottom;
  menu.toggleAttribute('data-positioned', true);
  menu.toggleAttribute('data-above', above > below);
  const style = menu.style;
  style.inset = 'auto';
  style.margin = '0';
  style.width = bounds.width + 'px';
  style.left = bounds.left + 'px';
  style.maxHeight = Math.max(0, Math.max(above, below) - 18) + 'px';
  if (above > below) style.bottom = window.innerHeight - bounds.top + 6 + 'px';
  else style.top = bounds.bottom + 6 + 'px';
}

function reposition() {
  for (const menu of document.querySelectorAll<HTMLElement>('.choice__menu:popover-open')) {
    placeMenu(menu);
    menu.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }
}
window.addEventListener('resize', reposition);
window.visualViewport?.addEventListener('resize', reposition);
window.visualViewport?.addEventListener('scroll', reposition);
window.addEventListener('scroll', () => {
  for (const menu of document.querySelectorAll<HTMLElement>('.choice__menu:popover-open')) placeMenu(menu);
});

function normalize(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[\p{M}\s\p{P}]/gu, '');
}

function optionButton(item: SelectOption) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = item.value;
  if (item.icon) {
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.dataset.icon = item.icon;
    if (item.lang) icon.lang = item.lang;
    button.append(icon);
  }
  const label = document.createElement('bdi');
  label.textContent = item.label;
  if (item.lang) label.lang = item.lang;
  button.append(label);
  return button;
}

export function setupSelect(field: HTMLElement, { options, value, aliases }: Options = {}) {
  const trigger = field.querySelector<HTMLButtonElement>('.choice__trigger')!;
  const menu = field.querySelector<HTMLElement>('.choice__menu')!;
  const input = field.querySelector<HTMLInputElement>('[data-choice-input]');
  const search = menu.querySelector<HTMLInputElement>('[role=combobox]');
  const list = menu.querySelector<HTMLElement>('.choice__options')!;
  const empty = menu.querySelector<HTMLElement>('[role=status]')!;
  const check = field.querySelector('template')!.content;
  if (options) list.replaceChildren(...options.map(optionButton));
  const buttons = Array.from(list.querySelectorAll('button'));
  const index = buttons.map((button, i) => {
    button.id = field.id + '-option-' + i;
    button.tabIndex = -1;
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', 'false');
    if (!search) return [];
    return [button.value, button.textContent, ...(aliases?.(button.value) ?? [])].map(normalize);
  });
  list.setAttribute('role', 'listbox');
  if (search) search.parentElement!.hidden = false;
  else list.tabIndex = 0;

  let selected: HTMLButtonElement | undefined;
  function select(button: HTMLButtonElement) {
    selected?.setAttribute('aria-selected', 'false');
    selected?.querySelector('svg')?.remove();
    selected = button;
    selected.setAttribute('aria-selected', 'true');
    selected.append(check.cloneNode(true));
    const mark = trigger.querySelector<HTMLElement>('.choice__icon')!;
    const icon = selected.querySelector<HTMLElement>('[data-icon]')?.dataset.icon;
    mark.hidden = !icon;
    mark.dataset.icon = icon ?? '';
    mark.lang = selected.querySelector('bdi')!.lang;
    trigger.querySelector('bdi')!.replaceWith(selected.querySelector('bdi')!.cloneNode(true));
    if (input) input.value = selected.value;
  }
  const initial = buttons.find(button => button.value === (value ?? input?.value ?? field.dataset.value));
  if (initial) select(initial);
  if (input) {
    input.parentElement!.hidden = true;
    input.type = 'hidden';
    if (!initial) input.value = '';
    trigger.hidden = false;
    field.querySelector('label')!.htmlFor = trigger.id;
    list.addEventListener('click', (event) => {
      const button = event.target instanceof Element && event.target.closest('button');
      if (!button) return;
      select(button);
      menu.hidePopover();
      trigger.focus();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  const focusTarget = search ?? list;
  let matches = buttons;
  let active: HTMLButtonElement | undefined;
  function highlight(option?: HTMLButtonElement) {
    active?.removeAttribute('data-active');
    active = option;
    if (!active) {
      focusTarget.removeAttribute('aria-activedescendant');
      return;
    }
    active.setAttribute('data-active', '');
    focusTarget.setAttribute('aria-activedescendant', active.id);
    active.scrollIntoView({ block: 'nearest' });
  }

  function filter() {
    const query = normalize(search?.value ?? '');
    if (query) {
      const exact: HTMLButtonElement[] = [];
      const prefix: HTMLButtonElement[] = [];
      const partial: HTMLButtonElement[] = [];
      buttons.forEach((button, i) => {
        const terms = index[i]!;
        if (terms.includes(query)) exact.push(button);
        else if (terms.some(term => term.startsWith(query))) prefix.push(button);
        else if (terms.some(term => term.includes(query))) partial.push(button);
      });
      matches = exact.length || prefix.length ? [...exact, ...prefix] : partial;
    }
    else matches = buttons;
    if (search) list.replaceChildren(...matches);
    empty.hidden = matches.length > 0;
    highlight(query ? matches[0] : selected ?? matches[0]);
  }

  function open() {
    placeMenu(menu);
    if (search) search.value = '';
    focusTarget.focus({ preventScroll: true });
    filter();
  }
  search?.addEventListener('input', filter);
  menu.addEventListener('toggle', () => {
    if (menu.matches(':popover-open')) open();
  });
  if (menu.matches(':popover-open')) open();
  field.addEventListener('keydown', (event) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape' && menu.matches(':popover-open')) {
      event.preventDefault();
      menu.hidePopover();
      trigger.focus();
    }
    if ((event.key === 'Enter' || (!search && event.key === ' ')) && event.target === focusTarget) {
      event.preventDefault();
      active?.click();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (event.target === trigger) {
      if (!menu.matches(':popover-open')) trigger.click();
      else focusTarget.focus();
      return;
    }
    if (!matches.length) return;
    const position = active ? matches.indexOf(active) : -1;
    const step = event.key === 'ArrowDown' ? 1 : -1;
    highlight(matches[(position + step + matches.length) % matches.length]);
  });
}
