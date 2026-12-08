// Run before styles so the remembered theme is present on the first paint.
(() => {
  const storageKey = 'memory.ui.theme';
  const root = document.documentElement;
  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (savedTheme === 'normal' || savedTheme === 'glass') root.dataset.uiTheme = savedTheme;
  } catch { /* Use the default declared in the page. */ }

  document.addEventListener('click', event => {
    const button = event.target.closest?.('.ui-theme-switch button');
    if (!button) return;
    const theme = button.hasAttribute('data-ui-theme-toggle')
      ? (root.dataset.uiTheme === 'glass' ? 'normal' : 'glass')
      : button.dataset.uiThemeValue;
    if (theme === root.dataset.uiTheme || (theme !== 'normal' && theme !== 'glass')) return;

    root.dataset.uiTheme = theme;
    for (const option of document.querySelectorAll('.ui-theme-switch button[data-ui-theme-value]')) {
      option.setAttribute('aria-pressed', String(option.dataset.uiThemeValue === theme));
    }
    const mobile = document.querySelector('[data-ui-theme-toggle]');
    if (mobile) {
      mobile.setAttribute('aria-pressed', String(theme === 'glass'));
      mobile.querySelector('span').textContent = theme === 'glass' ? 'Glass' : 'Normal';
    }
    try { localStorage.setItem(storageKey, theme); } catch { /* The choice still applies on this page. */ }
    document.dispatchEvent(new CustomEvent('ui-theme-change', { detail: { theme } }));
  });
})();
