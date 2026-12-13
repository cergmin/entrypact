function fitViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const style = document.documentElement.style;
  style.setProperty('--drawer-height', viewport.height + 'px');
  style.setProperty('--drawer-bottom', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
}

function enableSwipe(panel: HTMLElement, root: HTMLElement, signal: AbortSignal) {
  let start: Touch | undefined;
  let time = 0;
  let distance = 0;

  function reset() {
    start = undefined;
    distance = 0;
    root.removeAttribute('data-dragging');
    root.style.removeProperty('--drag');
  }

  panel.addEventListener('touchstart', (event) => {
    reset();
    if (event.touches.length !== 1 || !(event.target instanceof Element) || event.target.closest('input')) return;
    const scroller = event.target.closest('.choice__options') ?? panel;
    if (scroller.scrollTop > 0) return;
    start = event.touches[0];
    time = event.timeStamp;
  }, { signal, passive: true });

  panel.addEventListener('touchmove', (event) => {
    const touch = event.touches[0];
    if (!start || !touch) return;
    const dy = touch.clientY - start.clientY;
    if (event.touches.length !== 1 || !event.cancelable || (!distance && (dy < 0 || Math.abs(touch.clientX - start.clientX) > dy))) {
      reset();
      return;
    }
    event.preventDefault();
    distance = Math.max(0, dy);
    root.setAttribute('data-dragging', '');
    root.style.setProperty('--drag', distance + 'px');
  }, { signal, passive: false });

  panel.addEventListener('touchend', (event) => {
    if (!start) return;
    const speed = distance / Math.max(1, event.timeStamp - time);
    const close = distance > Math.min(72, panel.offsetHeight * 0.22) || (distance > 24 && speed > 0.4);
    reset();
    if (close) root.hidePopover();
  }, { signal });
  panel.addEventListener('touchcancel', reset, { signal });
  signal.addEventListener('abort', reset, { once: true });
}

export function setupDrawers(mobile: MediaQueryList) {
  let active: AbortController | undefined;

  function sync() {
    active?.abort();
    if (!mobile.matches) return;
    const drawers = document.querySelectorAll<HTMLElement>('.drawer:popover-open');
    const root = drawers[0];
    const panel = drawers[drawers.length - 1];
    if (!root || !panel) return;
    active = new AbortController();
    const { signal } = active;
    fitViewport();
    window.visualViewport?.addEventListener('resize', fitViewport, { signal });
    window.visualViewport?.addEventListener('scroll', fitViewport, { signal });
    enableSwipe(panel, root, signal);

    // Keep only the current screen reachable while the drawer is modal.
    if (!panel.contains(document.activeElement)) {
      const first = panel.querySelector<HTMLElement>('input:checked, .choice__trigger, [role=combobox], [role=listbox]');
      first?.focus({ preventScroll: true });
    }
    panel.setAttribute('aria-modal', 'true');
    const outside: HTMLElement[] = [];
    for (let node: HTMLElement = panel; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling instanceof HTMLElement && sibling !== node && !sibling.inert) {
          outside.push(sibling);
          sibling.inert = true;
        }
      }
    }
    signal.addEventListener('abort', () => {
      panel.removeAttribute('aria-modal');
      for (const sibling of outside) sibling.inert = false;
    }, { once: true });
  }

  document.addEventListener('beforetoggle', (event) => {
    if (event.target instanceof HTMLElement && event.target.matches('.drawer')) active?.abort();
  }, true);
  document.addEventListener('toggle', (event) => {
    const panel = event.target;
    if (!(panel instanceof HTMLElement && panel.matches('.drawer'))) return;
    if (mobile.matches && !panel.matches(':popover-open') && panel.parentElement?.closest('.drawer:popover-open')) {
      panel.parentElement.querySelector<HTMLElement>('.choice__trigger')?.focus({ preventScroll: true });
    }
    sync();
  }, true);
  mobile.addEventListener('change', sync);
  sync();
}
