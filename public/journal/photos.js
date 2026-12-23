// Keep the photographs as ordinary image links when dialogs are unavailable.
(() => {
  const viewer = document.querySelector('.photo-viewer');
  if (!viewer?.showModal) return;

  const photos = [...document.querySelectorAll('.photo-link')];
  const frame = viewer.querySelector('.photo-frame');
  const count = viewer.querySelector('.mono');
  const [previous, next, close] = viewer.querySelectorAll('button');
  let current;

  function show(index) {
    current = (index + photos.length) % photos.length;
    const image = new Image();
    image.alt = photos[current].querySelector('img').alt;
    image.src = photos[current].getAttribute('href');
    frame.replaceChildren(image);
    count.textContent = (current + 1) + ' / ' + photos.length;
  }

  photos.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
      event.preventDefault();
      show(index);
      viewer.showModal();
    });
  });
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  close.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer || event.target === frame) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });

  let start;
  frame.addEventListener('touchstart', event => {
    start = event.touches.length === 1 && window.visualViewport?.scale === 1 ? event.touches[0] : null;
  }, { passive: true });
  frame.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(current - Math.sign(dx));
  });
})();
