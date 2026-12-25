// Takes over the page's clock, so each frame is drawn at an exact moment no
// matter how long it takes to film. Runs before any script on the page.
(() => {
  let now = 0;
  let id = 0;
  const real = performance.now.bind(performance);
  const refresh = window.requestAnimationFrame.bind(window);
  const started = Date.now();
  const frames = new Map();
  const timers = new Map();
  window.requestAnimationFrame = callback => (frames.set(++id, callback), id);
  window.cancelAnimationFrame = key => { frames.delete(key); };
  performance.now = () => now;
  Date.now = () => started + now;
  window.setTimeout = (callback, wait = 0, ...values) => (timers.set(++id, { at: now + Number(wait), callback, values }), id);
  window.setInterval = (callback, every = 0, ...values) => (timers.set(++id, { at: now + every, every: Math.max(1, every), callback, values }), id);
  window.clearTimeout = window.clearInterval = key => { timers.delete(key); };

  // The same confetti in every take.
  let seed = 20260612;
  Math.random = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  /** CSS animations and transitions follow the same clock. */
  const styled = new Map();
  function styles(ms) {
    for (const animation of document.getAnimations?.() || []) {
      if (!styled.has(animation)) {
        animation.pause();
        styled.set(animation, Number(animation.currentTime) || 0);
      }
      const time = styled.get(animation) + ms;
      styled.set(animation, time);
      const end = animation.effect?.getComputedTiming().endTime ?? Infinity;
      if (time >= end) {
        animation.finish();
        styled.delete(animation);
      } else animation.currentTime = time;
    }
  }

  /** Move everything on by a moment. */
  function step(ms) {
    now += ms;
    for (const [key, timer] of [...timers].sort(([, a], [, b]) => a.at - b.at)) {
      if (timer.at > now || !timers.has(key)) continue;
      if (timer.every) timer.at = now + timer.every;
      else timers.delete(key);
      timer.callback(...timer.values);
    }
    const due = [...frames.values()];
    frames.clear();
    for (const callback of due) callback(now);
    styles(ms);
  }
  /** Let time pass without filming, until something is true. */
  function skip(seconds, until = () => false) {
    for (let i = 0; i < seconds * 60 && !until(); i++) step(1000 / 60);
  }

  /** Film a canvas. `act` runs before each frame, with the time in seconds. */
  async function shoot(name, canvas, seconds, fps, act = () => {}) {
    const sending = new Set();
    const total = Math.round(seconds * fps);
    for (let i = 0; i < total; i++) {
      await act(i / fps, 1 / fps);
      step(1000 / fps);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .94));
      const sent = fetch('/_footage/' + name + '/' + String(i).padStart(5, '0') + '.jpg', { method: 'POST', body: blob }).finally(() => sending.delete(sent));
      sending.add(sent);
      if (sending.size > 5) await Promise.race(sending);
    }
    await Promise.all(sending);
    return total;
  }

  /** Wait until the screen shows the latest changes. */
  const painted = () => new Promise(resolve => refresh(() => refresh(resolve)));

  window.Film = { step, skip, shoot, real, painted, get now() { return now / 1000; } };
})();
