// Dark/light theme. The <head> script applies the saved or system theme
// before paint; this module only handles the toggle.
const THEME_KEY = 'pyspark-theme';

// Keep the browser chrome (theme-color) in sync with the effective theme,
// which may differ from the OS scheme when the user toggles manually.
function syncThemeColor(theme) {
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta, index) => {
    if (index > 0) meta.remove();
  });
  const meta = metas[0];
  if (!meta) return;
  meta.removeAttribute('media');
  meta.setAttribute('content', theme === 'dark' ? '#0f1113' : '#fbfaf7');
}

export function initTheme() {
  const root = document.documentElement;
  const toggle = document.querySelector('.theme-toggle');

  const apply = (theme) => {
    root.dataset.theme = theme;
    syncThemeColor(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
    toggle?.setAttribute('aria-pressed', String(theme === 'dark'));
    toggle?.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
    );
  };

  if (!root.dataset.theme) {
    root.dataset.theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  syncThemeColor(root.dataset.theme);
  toggle?.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));

  toggle?.addEventListener('click', () => {
    apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });
}
