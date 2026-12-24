// Read the preference before first paint, even when opening a local HTML file.
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  // Open a shared link at its final position, after local fonts have settled.
  // Leave the browser's own scroll restoration intact on reload and Back.
  const landing = location.hash;
  addEventListener('pageshow', async () => {
    await document.fonts.ready;
    if (landing && landing === location.hash && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
      document.getElementById(landing.slice(1))?.scrollIntoView({ behavior: 'instant' });
    }
    root.classList.add('ready');
  }, { once: true });

  let preference;
  try {
    const saved = localStorage.getItem('ja-theme');
    if (saved === 'light' || saved === 'dark') preference = saved;
  } catch {}
  // Set it now, so that pictures made for the other theme are never fetched.
  const dark = () => preference ? preference === 'dark' : system.matches;
  root.dataset.theme = dark() ? 'dark' : 'light';

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.theme');
    function apply() {
      root.dataset.theme = dark() ? 'dark' : 'light';
      button.querySelector('use').setAttribute('href', dark() ? '#sun' : '#moon');
      button.setAttribute('aria-label', dark() ? 'Switch to light mode' : 'Switch to dark mode');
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
