// Page controls, input, the frame loop and local records.
(() => {
  const { course, engine, draw, audio } = window.WaitForMe;
  const $ = id => document.getElementById(id);
  const canvas = $('playfield');
  const context = canvas.getContext?.('2d');
  if (!context) return;

  const STEP = 1 / engine.RATE;
  const RETRY_DELAY = .35;
  const STORAGE_KEY = 'wait-for-me:v1';
  const hold = $('hold');
  const panel = $('panel');
  const primary = $('primary');
  const secondary = $('secondary');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = draw.create(context, course);
  const seconds = ticks => (ticks / engine.RATE).toFixed(2);

  // Records live in memory when storage is blocked.
  const saved = { best: null, sound: false, tap: false };
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (data && typeof data === 'object') {
      if (data.course === course.version && Number.isInteger(data.best) && data.best > 0) saved.best = data.best;
      saved.sound = data.sound === true;
      saved.tap = data.tap === true;
    }
  } catch {}
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ course: course.version, ...saved })); } catch {}
  }

  // ready → running → crash or won. Pausing goes through resuming, which waits
  // for a fresh press so nobody has to grab the button in mid-air.
  let mode = 'ready';
  let run = engine.createRun(course);
  let edges = [];
  let owner = null;
  let frame = 0;
  let last = 0;
  let spare = 0;
  let clock = 0;
  let ended = 0;
  let shown = false;

  function announce(text) { $('announce').textContent = text; }

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function hud() {
    const index = course.scenes.findLastIndex(({ start }) => start <= run.grip);
    setText($('scene-number'), String(index + 1).padStart(2, '0') + ' / ' + String(course.scenes.length).padStart(2, '0'));
    setText($('scene-name'), course.scenes[index].name);
    setText($('time'), seconds(run.tick));
    [...$('ticket').children].forEach((hole, i) => hole.classList.toggle('punched', i < run.marks));
    const swinging = mode === 'running' && run.motion === 'swing';
    const verb = saved.tap ? 'Tap' : 'Hold';
    setText($('hold-label'),
      mode === 'resuming' ? verb + ' to continue' :
      mode === 'crash' ? 'Try again' :
      mode === 'paused' ? 'Paused' :
      mode === 'won' ? 'On the bus' :
      swinging ? (saved.tap ? 'Tap to fly' : 'Release to fly') :
      mode === 'running' ? verb + ' to catch' : verb + ' to swing');
    hold.classList.toggle('held', mode === 'running' && run.held);
    hold.disabled = mode === 'paused' || mode === 'won';
    $('pause').disabled = mode !== 'running' && mode !== 'resuming';
  }

  function showPanel({ kicker, title, text, stats = [], award, main, other }) {
    $('panel-kicker').textContent = kicker;
    $('panel-title').textContent = title;
    $('panel-text').textContent = text;
    $('panel-stats').replaceChildren(...stats.map(([name, value]) => {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = name;
      detail.textContent = value;
      row.append(term, detail);
      return row;
    }));
    $('panel-award').textContent = award || '';
    $('panel-award').hidden = !award;
    primary.textContent = main;
    secondary.textContent = other || '';
    secondary.hidden = !other;
    panel.hidden = false;
  }

  function reset(start) {
    run = engine.createRun(course, start);
    edges = [];
    spare = 0;
    ended = 0;
    shown = false;
    mode = 'ready';
    panel.hidden = true;
    renderer.reset();
    hud();
    hold.focus({ preventScroll: true });
    wake();
  }

  function pause(reason) {
    if (mode !== 'running' && mode !== 'resuming') return;
    mode = 'paused';
    edges = [];
    owner = null;
    spare = 0;
    // A held strap stays held. In the air, the next press reaches again.
    if (run.motion === 'flight') run.held = false;
    audio.suspend();
    showPanel({
      kicker: 'Paused', title: 'The bus can wait.', text: reason || 'It won’t, but you can.',
      main: 'Resume', other: 'New run',
    });
    hud();
    announce('Paused');
    primary.focus({ preventScroll: true });
    paint();
  }

  function resume() {
    mode = 'resuming';
    panel.hidden = true;
    hud();
    hold.focus({ preventScroll: true });
    announce(saved.tap ? 'Tap to continue' : 'Hold to continue');
    paint();
  }

  function go() {
    mode = 'running';
    last = 0;
    spare = 0;
    audio.resume();
    wake();
  }

  const practice = () => run.start > 1
    ? 'Practice from ' + course.scenes.find(({ start }) => start === run.start).name : '';

  const awards = () => run.awningCatch ? 'Office Equipment. You bounced off the awning.' :
    run.detour ? 'Scenic Detour. You followed the paper bird.' :
    run.windowSeat ? 'Window Seat. Right in the middle of the roof.' :
    run.phase === 'WON' && run.start === 1 ? 'No Stops. Office to bus in one go.' :
    run.drySocks ? 'Dry Socks. Two skips across the lake.' : '';

  const losses = {
    flat: ['Overtaken by a chair.', 'Let go a little later.'],
    held: ['Wound right back.', 'Release just past the bottom.'],
    missed: ['So close.', saved => (saved.tap ? 'Tap again' : 'Start holding') + ' while you’re still in the air.'],
    ribbon: ['Gift-wrapped.', 'Aim for the open center.'],
    splash: ['Only the glasses floated.', 'Take a flatter, faster swing.'],
    behind: ['The driver waved.', 'Aim for the yellow roof stripe.'],
    ahead: ['Nice seat. Wrong place.', 'Aim for the yellow roof stripe.'],
  };

  function showResult() {
    shown = true;
    if (mode === 'crash') {
      const [title, hint] = losses[run.side || run.cause];
      const text = typeof hint === 'function' ? hint(saved) : hint;
      const heading = run.wet ? losses.splash[0] : title;
      const scene = course.scenes.find(({ start }) => start === run.checkpoint).name;
      showPanel({
        kicker: practice() || scene, title: heading, text, award: awards(),
        stats: [['Time', seconds(run.tick)], ['Longest streak', run.bestStreak]],
        main: run.checkpoint > 1 ? 'Retry ' + scene : 'Try again',
        other: run.checkpoint > 1 ? 'New run' : '',
      });
      announce(heading + ' ' + text);
      return;
    }
    const clean = run.start === 1;
    const record = clean && (saved.best === null || run.tick < saved.best);
    const previous = saved.best;
    if (record) {
      saved.best = run.tick;
      save();
    }
    const stats = [['Time', seconds(run.tick) + ' s']];
    if (saved.best !== null) stats.push(['Best full run', seconds(saved.best) + ' s']);
    stats.push(['Longest streak', run.bestStreak]);
    if (run.flips) stats.push(['Flips', run.flips]);
    showPanel({
      kicker: practice() || (record && previous !== null ? 'New best time' : 'You made it'),
      title: 'You caught the bus.',
      text: !clean ? 'Now try it from the office.' : run.detour ? 'The driver would like a word about the roof.' :
        'A paper bird knows a quicker way through the forest.',
      stats, award: awards(), main: 'New run',
      other: clean ? '' : 'Practice again',
    });
    announce('You caught the bus in ' + seconds(run.tick) + ' seconds.' + (practice() ? ' ' + practice() + '.' : ''));
    $('panel-title').focus({ preventScroll: true });
  }

  function handle(event) {
    renderer.event(event, run);
    audio.play(event.type, event);
    if (event.type === 'scene') {
      announce(course.scenes.find(({ start }) => start === event.start).name);
    }
    if (event.type === 'crash' || event.type === 'win') {
      mode = event.type === 'win' ? 'won' : 'crash';
      ended = 0;
      edges = [];
      audio.settle();
    }
  }

  function paint(alpha = 1, elapsed = 0) {
    renderer.render(run, { mode, alpha, clock, ended, elapsed, reduced: reduced.matches, tap: saved.tap });
  }

  function tick(now) {
    frame = 0;
    const elapsed = last ? (now - last) / 1000 : 0;
    last = now;
    if (mode === 'running' && elapsed > .5) return pause('That was a long gap, so we stopped the clock.');
    const delta = Math.min(elapsed, .1);
    clock += delta;
    if (mode === 'running') {
      spare = Math.min(spare + delta, 12 * STEP);
      while (spare >= STEP - 1e-9 && mode === 'running') {
        spare -= STEP;
        const queued = edges;
        edges = [];
        for (const event of engine.step(run, queued)) handle(event);
      }
      hud();
    } else if (mode === 'crash' || mode === 'won') {
      ended += delta;
      const wait = mode === 'won' ? (reduced.matches ? .3 : 1.7) : reduced.matches ? 0 : RETRY_DELAY;
      if (!shown && ended >= wait) {
        showResult();
        hud();
      }
    }
    paint(mode === 'running' ? Math.max(0, Math.min(1, spare / STEP)) : 1, delta);
    // Leave a still picture alone.
    const still = mode === 'paused' || mode === 'resuming' ||
      (mode === 'ready' && reduced.matches) || (shown && ended > (reduced.matches ? 1.6 : 9));
    if (!still) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  // One finger, mouse button or key owns the hold until it lifts.
  const reaching = () => edges.length ? edges.at(-1) === 'down' : run.held;

  function press() {
    audio.unlock(saved.sound);
    if (mode === 'ready') {
      edges.push('down');
      go();
    } else if (mode === 'resuming') {
      if (run.motion === 'flight') edges.push('down');
      go();
    } else if (mode === 'crash') {
      if (ended >= RETRY_DELAY || shown) reset(run.checkpoint);
    } else if (mode === 'running') {
      edges.push(saved.tap && reaching() ? 'up' : 'down');
    }
  }

  function lift() {
    if (mode === 'running' && !saved.tap && reaching()) edges.push('up');
  }

  for (const surface of [canvas, hold]) {
    surface.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || owner !== null || surface.disabled) return;
      event.preventDefault();
      if (mode === 'paused' || mode === 'won') return;
      owner = event.pointerId;
      try { surface.setPointerCapture(event.pointerId); } catch {}
      hold.focus({ preventScroll: true });
      press();
    });
    surface.addEventListener('pointerup', event => {
      if (event.pointerId !== owner) return;
      owner = null;
      lift();
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(type, event => {
        if (event.pointerId !== owner) return;
        owner = null;
        pause('The touch was interrupted.');
      });
    }
    surface.addEventListener('contextmenu', event => event.preventDefault());
  }
  // Switch and voice controls send a click without a pointer or key.
  hold.addEventListener('click', event => {
    if (event.detail !== 0 || owner !== null) return;
    if (mode === 'running') edges.push(reaching() ? 'up' : 'down');
    else press();
  });

  const playing = target => target === hold || target === document.body || target === $('game');
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === ' ' && playing(event.target)) {
      event.preventDefault();
      if (event.repeat || owner !== null) return;
      owner = 'key';
      press();
    } else if (event.repeat) {
      return;
    } else if ((key === 'escape' || key === 'p') && (mode === 'running' || mode === 'resuming')) {
      event.preventDefault();
      pause();
    } else if (key === 'r' && shown) {
      reset(mode === 'won' ? 1 : run.checkpoint);
    }
  });
  document.addEventListener('keyup', event => {
    if (event.key !== ' ') return;
    if (playing(event.target)) event.preventDefault();
    if (owner !== 'key') return;
    owner = null;
    lift();
  });

  addEventListener('blur', () => { owner = null; pause('You looked away for a moment.'); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    owner = null;
    pause('You looked away for a moment.');
    audio.suspend();
  });
  addEventListener('pagehide', () => audio.suspend());

  $('pause').addEventListener('click', () => pause());
  primary.addEventListener('click', () => {
    if (mode === 'paused') resume();
    else reset(mode === 'won' ? 1 : run.checkpoint);
  });
  secondary.addEventListener('click', () => reset(mode === 'won' ? run.start : 1));

  // After a click on a setting, Space should play again rather than repeat the
  // click. Someone moving through the page with the keyboard keeps their place.
  let pointing = false;
  document.addEventListener('pointerdown', () => { pointing = true; }, true);
  document.addEventListener('keydown', () => { pointing = false; }, true);
  function refocus() {
    if (!pointing && mode !== 'running') return;
    (hold.disabled ? primary : hold).focus({ preventScroll: true });
  }

  const sound = $('sound');
  function showSound() {
    sound.setAttribute('aria-pressed', String(saved.sound));
    sound.textContent = saved.sound ? 'Sound on' : 'Sound off';
  }
  sound.addEventListener('click', () => {
    saved.sound = !saved.sound;
    audio.unlock(saved.sound);
    if (mode === 'running') audio.resume();
    showSound();
    save();
  });
  for (const control of [sound, $('tap'), document.querySelector('.theme')]) control.addEventListener('click', refocus);
  $('tap').checked = saved.tap;
  $('tap').addEventListener('change', event => {
    saved.tap = event.target.checked;
    save();
    hud();
  });

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    if (!width) return;
    const height = Math.round(width * 9 / 16);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(width / 960, 0, 0, height / 540, 0, 0);
    paint();
  }

  document.querySelector('.stage .poster').hidden = true;
  $('fallback').hidden = true;
  for (const element of [canvas, document.querySelector('.game-controls'), document.querySelector('.dock'), $('tap-setting')]) {
    element.hidden = false;
  }
  showSound();
  hud();
  new ResizeObserver(resize).observe(canvas);
  resize();
  reduced.addEventListener('change', () => { paint(); wake(); });
  document.fonts.ready.then(() => paint());
  wake();
})();
