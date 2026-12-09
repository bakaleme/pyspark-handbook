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
  const scrim = document.querySelector('[data-scrim]');
  const sidebar = document.getElementById('course-nav');
  if (!toggle || !sidebar) return;

  const isOpen = () => document.body.classList.contains('nav-open');

  const open = () => {
    document.body.classList.add('nav-open');
    toggle.setAttribute('aria-expanded', 'true');
    if (scrim) scrim.hidden = false;
  };

  const close = () => {
    document.body.classList.remove('nav-open');
    toggle.setAttribute('aria-expanded', 'false');
    if (scrim) scrim.hidden = true;
  };

  toggle.addEventListener('click', () => (isOpen() ? close() : open()));
  scrim?.addEventListener('click', close);
  sidebar.addEventListener('click', (event) => {
    if (event.target.closest('a') && window.matchMedia('(max-width: 900px)').matches) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) close();
  });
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
