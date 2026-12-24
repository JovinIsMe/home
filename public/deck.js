(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const headerLinks = [...document.querySelectorAll('.header-row nav a[href^="#"], .header-contact')];
  const sections = headerLinks.map(link => slides.indexOf(document.querySelector(link.hash)));
  const progress = document.querySelector('.progress');
  const index = document.getElementById('index');
  const indexLinks = index.querySelector('nav');
  const previous = document.querySelector('.previous');
  const next = document.querySelector('.next');
  const masthead = document.querySelector('.masthead');
  const controls = document.querySelector('.controls');
  const number = document.getElementById('number');
  document.getElementById('total').textContent = String(slides.length).padStart(2, '0');
  const format = n => String(n + 1).padStart(2, '0');
  let current = -1;

  slides.forEach((slide, i) => {
    const link = document.createElement('a');
    link.href = '#' + slide.id;
    const { title, result } = slide.dataset;
    link.title = result ? title + ' · ' + result : title;
    link.setAttribute('aria-label', format(i) + ' ' + link.title);
    progress.append(link);
    const row = link.cloneNode();
    const label = document.createElement('span');
    label.className = 'mono';
    label.textContent = format(i);
    const metric = document.createElement('b');
    metric.textContent = result || '';
    row.append(label, title, metric, next.querySelector('svg').cloneNode(true));
    indexLinks.append(row);
  });

  function mark(link, active) {
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }

  // Keep normal scrolling, native anchor history and the slide controls in sync.
  function updateSlide() {
    const middle = window.innerHeight / 2;
    let active = 0;
    slides.forEach((slide, i) => {
      if (slide.getBoundingClientRect().top <= middle) active = i;
    });
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      active = slides.length - 1;
    }
    if (active === current) return;
    current = active;
    slides.forEach((slide, i) => {
      slide.classList.toggle('active', i === current);
      mark(progress.children[i], i === current);
      mark(indexLinks.children[i], i === current);
    });
    const section = sections.findLastIndex(start => start <= current);
    headerLinks.forEach((link, i) => mark(link, i === section));
    number.textContent = format(current);
    previous.disabled = current === 0;
    const end = current === slides.length - 1;
    next.setAttribute('aria-label', end ? 'Back to overview' : 'Next slide');
    next.classList.toggle('restart', end);
  }

  function goTo(i) {
    const slide = slides[i];
    if (!slide) return;
    const hash = '#' + slide.id;
    if (location.hash === hash) slide.scrollIntoView();
    else location.hash = hash;
  }

  previous.addEventListener('click', () => goTo(current - 1));
  next.addEventListener('click', () => goTo((current + 1) % slides.length));
  addEventListener('scroll', updateSlide, { passive: true });
  addEventListener('resize', updateSlide);
  addEventListener('pageshow', updateSlide);
  // History traversal can restore the previous slide's scroll position even
  // after the URL has changed. Leave in-progress or visible targets alone.
  addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1))?.closest('.slide');
    if (!target) return;
    const y = scrollY;
    requestAnimationFrame(() => {
      if (y !== scrollY) return;
      const rect = target.getBoundingClientRect();
      if (rect.top >= innerHeight || rect.bottom <= 0) target.scrollIntoView();
    });
  });
  document.fonts.ready.then(updateSlide);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || index.open) return;
    if (event.target.matches('input, textarea, select, [contenteditable]')) return;
    const targets = {
      ArrowLeft: current - 1, ArrowRight: current + 1,
      Home: 0, End: slides.length - 1
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    goTo(targets[event.key]);
  });

  // Count a trackpad flick and its momentum as one turn. Leave zoom, horizontal
  // gestures and scrolling inside the index to the browser.
  let lastWheel = 0;
  let wheelDistance = 0;
  let turned = false;
  addEventListener('wheel', event => {
    if (!event.cancelable || event.defaultPrevented || index.open || window.visualViewport?.scale > 1) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    // The stylesheet decides which screens are large enough to turn slides.
    if (getComputedStyle(document.documentElement).scrollSnapType === 'none') return;

    if (event.timeStamp - lastWheel > 180) {
      wheelDistance = 0;
      turned = false;
    }
    lastWheel = event.timeStamp;
    if (turned) {
      event.preventDefault();
      return;
    }

    const direction = Math.sign(event.deltaY);
    const slide = slides[current];
    const rect = slide.getBoundingClientRect();
    const remaining = direction > 0
      ? rect.bottom - controls.getBoundingClientRect().top
      : masthead.getBoundingClientRect().bottom - rect.top;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight :
      event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const delta = event.deltaY * unit;

    // Scroll normally through a tall slide, stopping at its far edge first.
    if (remaining > 2 && Math.abs(delta) < remaining) return;
    event.preventDefault();
    if (Math.sign(wheelDistance) !== direction) wheelDistance = 0;
    wheelDistance += delta;
    if (Math.abs(wheelDistance) < 24 && event.deltaMode === WheelEvent.DOM_DELTA_PIXEL) return;
    turned = true;
    if (remaining > 2) slide.scrollIntoView({ block: direction > 0 ? 'end' : 'start' });
    else slides[current + direction]?.scrollIntoView({ block: direction > 0 ? 'start' : 'end' });
  }, { passive: false });

  let touch;
  document.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 && !event.target.closest('button, a, canvas, dialog')
      ? event.touches[0] : null;
  }, { passive: true });
  document.addEventListener('touchend', event => {
    if (!touch || index.open || window.visualViewport?.scale > 1) return;
    const dx = touch.clientX - event.changedTouches[0].clientX;
    const dy = touch.clientY - event.changedTouches[0].clientY;
    if (Math.abs(dx) > Math.max(60, Math.abs(dy) * 1.8)) goTo(current + Math.sign(dx));
    touch = null;
  }, { passive: true });
  document.addEventListener('touchcancel', () => { touch = null; });

  document.querySelectorAll('[aria-controls="index"]').forEach(button => {
    button.addEventListener('click', () => {
      // WebKit doesn't focus a tapped button. Give the dialog a return target.
      button.focus({ preventScroll: true });
      index.showModal();
    });
  });
  index.addEventListener('click', event => {
    if (event.target.closest('a')) index.close();
    if (event.target === index) {
      const bounds = index.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) index.close();
    }
  });

  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit'
  });
  function showTime() { document.getElementById('local-time').textContent = clock.format(Date.now()); }
  showTime();
  setInterval(showTime, 15000);

  const email = document.querySelector('.email a');
  const status = document.querySelector('.copy-status');
  let feedbackTimer;
  document.querySelector('.copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email.textContent);
      status.textContent = 'Email copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(email);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Email selected for copying';
    }
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { status.textContent = ''; }, 2600);
  });

  document.querySelectorAll('.enhanced').forEach(el => el.classList.remove('enhanced'));
  updateSlide();
})();
