// Generic UI behaviors: mobile navigation, copy buttons and toasts.

export function toast(message) {
  const region = document.querySelector('[data-toast-region]');
  if (!region) return;
  const element = document.createElement('div');
  element.className = 'toast';
  element.textContent = message;
  region.append(element);
  setTimeout(() => element.remove(), 2200);
}

export function initNavDrawer() {
  const toggle = document.querySelector('.menu-toggle');
  const railToggle = document.querySelector('.rail-toggle');
  const scrim = document.querySelector('[data-scrim]');
  const sidebar = document.getElementById('course-nav');
  if (!toggle && !railToggle) return;

  const LAYOUT_KEY = 'pyspark-layout-v1';
  const mobileQuery = window.matchMedia('(max-width: 900px)');
  const rightOverlayQuery = window.matchMedia('(max-width: 1120px)');
  const root = document.documentElement;

  const readLayout = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}');
      return { left: parsed.left !== false, right: parsed.right !== false };
    } catch {
      return { left: true, right: true };
    }
  };

  const persistLayout = () => {
    try {
      localStorage.setItem(
        LAYOUT_KEY,
        JSON.stringify({
          left: !root.classList.contains('left-collapsed'),
          right: !root.classList.contains('right-collapsed'),
        }),
      );
    } catch {
      // Storage unavailable (private mode etc.) — the class toggle still works.
    }
  };

  const isMobileOpen = () => document.body.classList.contains('nav-open');
  const isRightOverlayOpen = () => root.classList.contains('right-overlay-open');

  // The scrim is shared by both drawers: visible while either is open.
  const syncScrim = () => {
    if (scrim) scrim.hidden = !(isMobileOpen() || isRightOverlayOpen());
  };

  const syncLeftToggle = () => {
    if (!toggle) return;
    const open = mobileQuery.matches
      ? isMobileOpen()
      : !root.classList.contains('left-collapsed');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close course navigation' : 'Open course navigation');
  };

  const syncRailToggle = () => {
    if (!railToggle) return;
    // At ≤1120px the rail is an overlay, so its state is the overlay class;
    // above that width it is the persisted desktop collapsed class.
    const open = rightOverlayQuery.matches
      ? isRightOverlayOpen()
      : !root.classList.contains('right-collapsed');
    railToggle.setAttribute('aria-expanded', String(open));
    railToggle.setAttribute(
      'aria-label',
      open ? 'Close on-this-page panel' : 'Open on-this-page panel',
    );
  };

  const openDrawer = () => {
    document.body.classList.add('nav-open');
    syncScrim();
    syncLeftToggle();
  };

  const closeDrawer = () => {
    document.body.classList.remove('nav-open');
    syncScrim();
    syncLeftToggle();
  };

  const openRightOverlay = () => {
    root.classList.add('right-overlay-open');
    syncScrim();
    syncRailToggle();
  };

  const closeRightOverlay = () => {
    root.classList.remove('right-overlay-open');
    syncScrim();
    syncRailToggle();
  };

  // The head script already applied these classes before first paint, so
  // re-applying the persisted state here is idempotent — never a flash.
  const initial = readLayout();
  root.classList.toggle('left-collapsed', !initial.left);
  root.classList.toggle('right-collapsed', !initial.right);
  syncLeftToggle();
  syncRailToggle();

  toggle?.addEventListener('click', () => {
    if (mobileQuery.matches) {
      if (isMobileOpen()) closeDrawer();
      else openDrawer();
      return;
    }
    root.classList.toggle('left-collapsed');
    persistLayout();
    syncLeftToggle();
  });

  railToggle?.addEventListener('click', () => {
    if (rightOverlayQuery.matches) {
      // Overlay mode: toggle the slide-over only — never touch the
      // persisted desktop right-collapsed state.
      if (isRightOverlayOpen()) closeRightOverlay();
      else openRightOverlay();
      return;
    }
    root.classList.toggle('right-collapsed');
    persistLayout();
    syncRailToggle();
  });

  scrim?.addEventListener('click', () => {
    closeDrawer();
    closeRightOverlay();
  });
  sidebar?.addEventListener('click', (event) => {
    if (event.target.closest('a') && mobileQuery.matches) closeDrawer();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (isMobileOpen()) closeDrawer();
    if (isRightOverlayOpen()) closeRightOverlay();
  });

  const onBreakpointChange = () => {
    // Leaving the drawer breakpoint with the drawer open would strand the
    // scrim over the desktop layout; clear it, keeping the persisted
    // desktop collapsed state untouched. syncScrim keeps the scrim up if
    // the right overlay is still open at this width.
    if (!mobileQuery.matches && isMobileOpen()) {
      document.body.classList.remove('nav-open');
      syncScrim();
    }
    syncLeftToggle();
  };
  if (typeof mobileQuery.addEventListener === 'function') {
    mobileQuery.addEventListener('change', onBreakpointChange);
  } else {
    mobileQuery.addListener?.(onBreakpointChange);
  }

  const onRightOverlayBreakpointChange = () => {
    // Crossing above 1120px with the overlay open: drop back to the static
    // rail. Hide the scrim unless the left drawer is open (it only exists
    // at ≤900px, so this is simply "not nav-open" at wider widths).
    if (!rightOverlayQuery.matches && isRightOverlayOpen()) {
      root.classList.remove('right-overlay-open');
      if (scrim && !isMobileOpen()) scrim.hidden = true;
    }
    syncRailToggle();
  };
  if (typeof rightOverlayQuery.addEventListener === 'function') {
    rightOverlayQuery.addEventListener('change', onRightOverlayBreakpointChange);
  } else {
    rightOverlayQuery.addListener?.(onRightOverlayBreakpointChange);
  }
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for insecure contexts.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

export function initCopyButtons() {
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('.copy-btn');
    if (!button) return;
    const container = button.closest('figure') || document;
    const code = container.querySelector('code');
    if (!code) return;
    const codeText = code.textContent;
    const card = button.closest('.cookbook-card');
    const importsText =
      card && button.closest('figure.code-block')
        ? card.querySelector('.imports-line code')?.textContent.trim() || ''
        : '';
    const ok = await copyText(importsText ? `${importsText}\n\n${codeText}` : codeText);
    const original = button.textContent;
    button.textContent = ok ? 'Copied' : 'Press Ctrl+C';
    button.classList.toggle('is-copied', ok);
    // The failure label is wider than the reserved "Copied" min-width in
    // site.css; widen temporarily so the caption does not reflow either.
    if (!ok) button.style.minWidth = '9em';
    setTimeout(() => {
      button.textContent = original;
      button.classList.remove('is-copied');
      button.style.minWidth = '';
    }, 1600);
  });
}
