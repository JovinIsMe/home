// A stepped illustration of the handoff from the model to ad delivery.
(() => {
  const demo = document.querySelector('.broadcast');
  const controls = demo.querySelector('.demo-controls');
  const note = demo.querySelector('.chart-note');
  const captions = [
    note.textContent,
    'The model sends a cue that the broadcast has reached an ad break.',
    'The player shows an ad during the break, then returns to the broadcast.',
  ];
  const steps = [...controls.querySelectorAll('button')];
  steps.forEach((step, index) => {
    step.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const targets = {
        ArrowLeft: (index + steps.length - 1) % steps.length,
        ArrowRight: (index + 1) % steps.length,
        Home: 0, End: steps.length - 1,
      };
      if (!Object.hasOwn(targets, event.key)) return;
      // Keep navigation inside this illustration while a step has focus.
      event.preventDefault();
      event.stopPropagation();
      steps[targets[event.key]].click();
    });
    step.addEventListener('click', () => {
      step.focus({ preventScroll: true });
      demo.dataset.phase = index;
      steps.forEach(item => item.setAttribute('aria-pressed', String(item === step)));
      note.textContent = captions[index];
    });
  });
  controls.hidden = false;
})();
