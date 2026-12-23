// Read the preference before first paint, even when opening a local HTML file.
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let preference;
  try {
    const saved = localStorage.getItem('ja-theme');
    if (saved === 'light' || saved === 'dark') preference = saved;
  } catch {}
  if (preference) root.dataset.theme = preference;

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.theme');
    function apply() {
      const dark = preference ? preference === 'dark' : system.matches;
      root.dataset.theme = dark ? 'dark' : 'light';
      button.querySelector('use').setAttribute('href', dark ? '#sun' : '#moon');
      button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      document.querySelector('meta[name="theme-color"]').content =
        getComputedStyle(root).getPropertyValue('--surface').trim();
    }
    apply();
    button.hidden = false;
    system.addEventListener('change', apply);
    button.addEventListener('click', () => {
      preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
      apply();
      try { localStorage.setItem('ja-theme', preference); } catch {}
    });
  });
})();
