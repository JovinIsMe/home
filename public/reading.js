(() => {
  const bar = document.querySelector('.reading-progress');
  const links = [...document.querySelectorAll('.contents a')];
  const sections = links.map(link => document.querySelector(link.hash));
  const dates = document.querySelectorAll('.date-nav a');

  function updateReading() {
    const height = document.documentElement.scrollHeight - window.innerHeight;
    const fraction = height > 0 ? Math.min(1, Math.max(0, window.scrollY / height)) : 1;
    bar.style.transform = 'scaleX(' + fraction + ')';
    const index = fraction >= .999 ? links.length - 1 :
      sections.findLastIndex(section => section.getBoundingClientRect().top < innerHeight * .35);
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function markDate() {
    for (const link of dates) {
      if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  addEventListener('scroll', updateReading, { passive: true });
  addEventListener('resize', updateReading);
  addEventListener('pageshow', updateReading);
  document.querySelectorAll('details').forEach(example => example.addEventListener('toggle', updateReading));
  document.fonts.ready.then(updateReading);
  addEventListener('hashchange', markDate);
  markDate();

  const fee = document.getElementById('fee');
  if (fee) {
    const update = () => {
      const value = fee.valueAsNumber;
      document.getElementById('fee-value').value = value;
      document.getElementById('remaining').value = 1000 - 300 - value;
      document.querySelector('.balance').style.setProperty('--fee', value / 10 + '%');
    };
    fee.disabled = false;
    fee.addEventListener('input', update);
    addEventListener('pageshow', update);
    update();
  }
})();
