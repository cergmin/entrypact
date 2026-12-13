let keyboard: AbortController | undefined;

function setupPickerTooltip(picker: HTMLElement) {
  const trigger = picker.querySelector('button')!;
  trigger.removeAttribute('title');
  const popup = picker.querySelector<HTMLElement>('[popover]')!;
  const tooltip = picker.querySelector<HTMLElement>('[role=tooltip]')!;
  let timer: number | undefined;

  function dismissTooltip() {
    window.clearTimeout(timer);
    tooltip.hidden = true;
  }

  function showTooltip() {
    dismissTooltip();
    timer = window.setTimeout(() => {
      if (!popup.matches(':popover-open')) tooltip.hidden = false;
    }, 550);
  }

  trigger.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') showTooltip();
  });
  trigger.addEventListener('focus', () => {
    if (trigger.matches(':focus-visible')) showTooltip();
  });
  picker.addEventListener('pointerleave', dismissTooltip);
  trigger.addEventListener('blur', dismissTooltip);
  popup.addEventListener('beforetoggle', dismissTooltip);
  return { trigger, popup, dismissTooltip };
}

export function setupHeaderPickers() {
  keyboard?.abort();
  keyboard = new AbortController();
  const picker = document.querySelector<HTMLElement>('.theme')!;
  const { trigger, popup, dismissTooltip } = setupPickerTooltip(picker);
  const locale = setupPickerTooltip(document.querySelector<HTMLElement>('.locale')!);
  const selected = () => popup.querySelector<HTMLInputElement>('input:checked')!;

  function close() {
    popup.hidePopover();
    trigger.focus();
    dismissTooltip();
  }

  picker.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !picker.contains(event.relatedTarget) && popup.matches(':popover-open')) {
      popup.hidePopover();
    }
  });
  popup.addEventListener('click', (event) => {
    if (event.target instanceof HTMLInputElement && !event.target.matches(':focus-visible')) close();
  });

  // One document listener also handles a hovered trigger before it has focus.
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      locale.dismissTooltip();
      dismissTooltip();
      if (popup.matches(':popover-open')) {
        event.preventDefault();
        close();
      }
      return;
    }
    const arrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
    const activate = event.key === 'Enter' || event.key === ' ';
    if (popup.contains(document.activeElement)) {
      if (activate) {
        event.preventDefault();
        close();
      }
      return;
    }
    const hovered = trigger.matches(':hover') && (document.activeElement === document.body || document.activeElement?.matches('h1, main'));
    const focused = document.activeElement === trigger;
    if (!(focused && (activate || arrow)) && !(hovered && arrow)) return;
    event.preventDefault();
    if (!popup.matches(':popover-open')) popup.showPopover();
    selected().focus();
  }, { signal: keyboard.signal });
}
