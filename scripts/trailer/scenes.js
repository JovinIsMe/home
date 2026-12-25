// What to film, and how to perform it. Every shot is the real page or game.
(() => {
  const wait = ms => new Promise(resolve => { const c = new MessageChannel(); const until = Film.real() + ms; c.port1.onmessage = () => Film.real() < until ? c.port2.postMessage(0) : resolve(); c.port2.postMessage(0); });
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));

  /** True for the one frame nearest to a moment. */
  const at = (moment, t, dt) => t > moment - dt / 2 && t <= moment + dt / 2;

  // The website. These are photographed whole, one frame at a time.

  const page = (path, seconds, options = {}) => ({ path, seconds, page: true, view: Film.vertical ? [432, 768, 2.5] : [1280, 720, 1.5], ...options });
  const press = selector => document.querySelector(selector).click();
  const site = {
    cover: page('index.html', 4.4, { theme: 'light' }),
    chart: page('index.html', 2.6, { theme: 'light', ready: () => Film.skip(.5), act(t) { if (t === 0) press('.next'); } }),
    live: page('index.html#ads', 2.6, {
      theme: 'dark',
      ready: () => Film.skip(1.5),
      act(t, dt) {
        const steps = document.querySelectorAll('.demo-controls button');
        for (const [i, moment] of [[1, .5], [2, 1.25]]) if (at(moment, t, dt)) steps[i].click();
      },
    }),
    knot: {
      path: 'index.html', theme: 'light', seconds: 7, view: [1280, 720, 1.5],
      async film(name, fps) {
        const knot = document.getElementById('knot');
        Object.assign(knot.style, { position: 'fixed', inset: 0, width: '900px', height: '900px', zIndex: 99 });
        await wait(300);
        const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: 1080 });
        const c = canvas.getContext('2d');
        return Film.shoot(name, canvas, 7, fps, () => {
          c.fillStyle = '#e2ff3d';
          c.fillRect(0, 0, 1080, 1080);
          c.drawImage(knot, 0, 0, 1080, 1080);
        });
      },
    },
    cases: page('index.html#cases', 2.2, { theme: 'dark', ready: () => Film.skip(1) }),
  };

  // Wait for Me! The rules have no randomness, so a good run is always the same.

  function bus(from, seconds, { flips = [] } = {}) {
    return {
      path: 'wait-for-me/index.html', theme: 'light', seconds, view: [1280, 720, 1.5],
      async film(name, fps) {
        const { course, engine, draw } = window.WaitForMe;
        const [width, height, scale, top] = Film.vertical ? [1080, 1920, 1.9, 540] : [1920, 1080, 2, 0];
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const c = canvas.getContext('2d');
        const renderer = draw.create(c, course);
        const run = engine.createRun(course);
        let clock = 0;
        let ended = 0;
        let spare = 0;
        let filming = null;
        const events = [];
        const mode = () => run.phase === 'WON' ? 'won' : run.phase === 'CRASH' ? 'crash' : 'running';
        function move(dt) {
          clock += dt;
          if (mode() !== 'running') ended += dt;
          for (spare += dt; spare >= 1 / engine.RATE - 1e-9; spare -= 1 / engine.RATE) {
            const edges = [];
            const flight = run.tick - run.releasedTick;
            if (run.phase === 'READY') edges.push('down');
            else if (run.motion === 'swing' && run.theta >= 35.9 * engine.DEG) edges.push('up');
            else if (run.motion === 'flight' && !run.held && flight >= (flips.includes(run.grip) ? 6 : 24)) edges.push('down');
            for (const event of engine.step(run, edges)) {
              renderer.event(event, run);
              if (filming !== null) events.push([filming, event.type]);
            }
          }
          c.setTransform(scale, 0, 0, scale, 0, top);
          renderer.render(run, { mode: mode(), alpha: spare * engine.RATE, clock, ended, elapsed: dt, reduced: false, tap: false });
          if (!top) return;
          // The game is drawn wide. Carry its sky up and its ground down to fill a tall picture.
          const bottom = top + 540 * scale;
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.drawImage(canvas, 0, top + 1, width, 1, 0, 0, width, top + 1);
          c.drawImage(canvas, 0, bottom - 2, width, 1, 0, bottom - 1, width, height - bottom + 1);
        }
        while (run.tick < from) move(1 / 60);
        const total = await Film.shoot(name, canvas, seconds, fps, (t, dt) => { filming = t; move(dt); });
        await fetch('/_footage/' + name + '/events.json', { method: 'POST', body: JSON.stringify(events) });
        return total;
      },
    };
  }

  // The World Tour. The canvas is filmed on its own, without the page around it.

  let T;
  const target = kind => T.targets.find(item => item.kind === kind);
  const key = (name, down) => document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: name, bubbles: true }));
  const held = new Set();
  /** Hold exactly these keys. */
  function hold(...names) {
    for (const name of held) if (!names.includes(name)) { key(name, false); held.delete(name); }
    for (const name of names) if (!held.has(name)) { key(name, true); held.add(name); }
  }
  function stand(x, y) {
    const spot = T.map.nearest(x, y);
    Object.assign(T.me, { x: spot.x, y: spot.y, level: T.map.height(spot.x, spot.y) });
  }
  const on = (island, x, y) => { const middle = T.map.island(island); return [middle.x + x, middle.y + y]; };
  function world(seconds, { theme = 'light', welcome = false, ready = () => {}, act = () => {} } = {}) {
    return {
      path: 'world/index.html', theme, seconds, view: Film.vertical ? [800, 1482, 1.35] : [1280, 780, 1.5],
      async film(name, fps) {
        T = window.WorldTour.tour;
        await wait(300);
        Film.skip(.3);
        if (!welcome) {
          [...document.querySelectorAll('button')].find(button => button.textContent.startsWith('Skip and'))?.click();
          await wait(120);
        }
        T.ui.fold(true);
        T.store.reach('steps');
        await ready();
        return Film.shoot(name, document.getElementById('world'), seconds, fps, act);
      },
    };
  }

  const tour = {
    // From the whole world down to the plaza.
    reveal: world(4.2, {
      welcome: true,
      ready: () => Film.skip(1),
      async act(t, dt) {
        if (at(1.5, t, dt)) {
          [...document.querySelectorAll('button')].find(button => button.textContent.startsWith('Skip and')).click();
          await wait(60);
        }
      },
    }),
    stroll: world(3, {
      ready() {
        stand(...on('overview', -2.6, -1.4));
        T.camera.wheel = 1.15;
        Film.skip(1);
        T.walkTo(T.map.nearest(...on('impact', 4.2, 3.4)));
        Film.skip(.35);
      },
    }),
    coaster: world(4.4, {
      ready() {
        const ride = target('ride');
        stand(ride.x + .4, ride.y + .4);
        T.me.riding = 'waiting';
        Film.skip(60, () => T.me.riding === 'on');
        Film.skip(40, () => T.world.ride.trip > T.world.ride.peak * .82);
      },
    }),
    balloon: world(4, {
      ready() {
        const pad = target('balloon');
        stand(pad.x - 1, pad.y + .6);
        T.act(pad);
        Film.skip(2.6);
        T.extra();
      },
      act: () => hold('a', 'w'),
    }),
    dive: world(10, {
      ready() {
        const pad = target('balloon');
        stand(pad.x - 1, pad.y + .6);
        T.act(pad);
        Film.skip(2);
        T.extra();
        T.air.steerTo(T.map.island('summit'));
        Film.skip(60, () => T.air.ready);
        Film.skip(2);
        T.camera.wheel = 1.35;
        Film.skip(1);
        T.extra();
      },
    }),
    ski: world(4.4, {
      ready() {
        T.act(T.targets.find(({ gear }) => gear === 'ski'));
        T.camera.wheel = 1.3;
        steer(1.5);
      },
      act: () => steer(0),
    }),
    night: world(4, {
      theme: 'light',
      ready() {
        stand(...on('principles', -.2, -1.4));
        T.camera.wheel = 1.4;
        Film.skip(1.5);
      },
      async act(t, dt) {
        if (at(.35, t, dt)) {
          document.documentElement.dataset.theme = 'dark';
          await wait(30);
        }
        if (t > .7) hold('d', 's');
        if (at(1, t, dt)) { key('f', true); key('f', false); }
      },
    }),
    tree: world(3, {
      theme: 'dark',
      ready() {
        T.act(target('tree'));
        T.camera.wheel = 1.9;
        Film.skip(6, () => T.me.climb === 1);
        Film.skip(.8);
      },
      act(t, dt) { if (at(.5, t, dt)) T.extra(); },
    }),
    falls: world(4.6, {
      theme: 'dark',
      ready() {
        const falls = target('falls');
        stand(falls.x, falls.y);
        Film.skip(1.5);
        T.act(falls);
        Film.skip(1.2);
      },
    }),
    kraken: world(3, {
      ready() {
        const { x, y } = T.targets.find(({ gem }) => gem?.id === 'kraken');
        stand(x, y);
        T.camera.wheel = 1.7;
        Film.skip(2.3);
      },
    }),
    worm: world(2.6, {
      theme: 'dark',
      ready() {
        const { x, y } = T.targets.find(({ gem }) => gem?.id === 'worm');
        stand(x, y);
        T.camera.wheel = 1.9;
        Film.skip(1.6);
      },
    }),
    saucer: world(2.6, {
      theme: 'dark',
      ready() {
        const { x, y } = T.targets.find(({ gem }) => gem?.id === 'saucer');
        stand(x, y);
        T.camera.wheel = 1.6;
        Film.skip(1.6);
      },
    }),
  };

  /** Ski through the gates, like someone who has done this before. */
  function steer(skip) {
    const { hill, map } = T;
    const move = () => {
      const { rider } = hill;
      const next = map.course.gates.find(([t]) => t > rider.t + .4) || [0, 0];
      const want = clamp((rider.side - next[1]) * .7, -.8, .8);
      hold('s', ...(want - rider.angle > .08 ? ['d'] : want - rider.angle < -.08 ? ['a'] : []));
    };
    if (!skip) return move();
    for (let i = 0; i < skip * 60; i++) {
      move();
      Film.step(1000 / 60);
    }
  }

  Film.scenes = {
    ...site,
    office: bus(0, 2.4), workout: bus(620, 2.2, { flips: [8, 9] }), forest: bus(1330, 2.2, { flips: [13] }),
    gateway: bus(2010, 2.2, { flips: [19] }), lake: bus(2620, 2.4), last: bus(3560, 8.2),
    ...tour,
  };
})();
