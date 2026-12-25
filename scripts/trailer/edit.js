// The cut: which shot plays when, the words over it and the cards between.
(() => {
  // Opened as edit.html?vertical for phones. `pick` chooses between the two shapes.
  const vertical = location.search === '?vertical';
  const pick = (wide, tall) => vertical ? tall : wide;
  const [W, H] = pick([1920, 1080], [1080, 1920]);
  const [LIME, INK, PAPER] = ['#e2ff3d', '#10110e', '#f6f5ef'];
  const SECONDS = 48;
  const canvas = Object.assign(document.querySelector('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const out = t => 1 - (1 - clamp(t)) ** 3;
  const back = t => { const n = clamp(t) - 1; return 1 + 2.4 * n ** 3 + 1.4 * n ** 2; };

  // Start and end in the trailer, the shot, and where in the shot to begin.
  const cuts = [
    [0, 2, 'cover', 0, { speed: 0 }],
    [2, 4, 'cover', 0],
    [4, 5.5, 'chart', .1],
    [5.5, 7, 'live', .35],
    [7, 8, 'cases', .4],
    [8, 10, title],
    [10, 11.5, 'office', 0],
    [11.5, 13, 'workout', .3],
    [13, 14, 'forest', 1.15],
    [14, 15, 'gateway', 1.2],
    [15, 16.5, 'lake', .6],
    [16.5, 24, 'last', .083, { punch: 0 }],
    [24, 27, 'reveal', 0],
    [27, 28, 'stroll', 1.3],
    [28, 30, 'coaster', 1.2],
    [30, 31.5, 'balloon', .9],
    [31.5, 33, 'dive', .5],
    [33, 34.5, 'dive', 3.1, { speed: 1.8, punch: 0 }],
    [34.5, 36, 'ski', .9],
    [36, 38, 'night', 0],
    [38, 39, 'tree', .2],
    [39, 40, 'kraken', .3],
    [40, 40.5, 'worm', .3],
    [40.5, 41, 'saucer', .5],
    [41, 42, 'falls', 1.4],
    [42, SECONDS, end],
  ];
  // Start, end, the lines, and how they look. On a phone the lines can break
  // elsewhere, and sit clear of the buttons that Reels and TikTok lay on top.
  const words = [
    [.08, 1.98, pick(['MOST PORTFOLIOS'], ['MOST', 'PORTFOLIOS']), { size: pick(150, 160), y: pick(640, 690), paper: INK, ink: PAPER }],
    [1, 1.98, pick(['JUST SIT THERE.'], ['JUST SIT', 'THERE.']), { size: pick(150, 160), y: pick(830, 1060), paper: INK, ink: PAPER }],
    [2.12, 3.95, ['THIS ONE', 'DOESN’T.'], { size: 200, y: pick(undefined, 655) }],
    [4.1, 5.45, pick(['REAL RESULTS.'], ['REAL', 'RESULTS.']), { y: pick(undefined, 550) }],
    [5.55, 6.95, pick(['AI ON LIVE TV.'], ['AI ON', 'LIVE TV.']), { y: pick(undefined, 550) }],
    [7.05, 7.85, ['AND TWO GAMES.'], { y: pick(undefined, 288) }],
    [10.35, 11.95, ['ONE BUTTON.']],
    [13, 15.9, ['SIX SCENES.']],
    [17, 20.4, pick(['ONE BUS HOME.'], ['ONE BUS', 'HOME.']), { y: pick(90) }],
    [22.5, 23.85, ['NEXT STOP:'], { y: pick(800) }],
    [24.2, 25.7, pick(['WORLD TOUR'], ['WORLD', 'TOUR']), { size: 300, middle: true, y: pick(undefined, 240) }],
    [26, 27.9, pick(['NINE FLOATING', 'ISLANDS.'], ['NINE', 'FLOATING', 'ISLANDS.'])],
    [28.05, 29.95, ['RIDE IT.']],
    [30.05, 31.45, ['FLY IT.']],
    [31.7, 34.4, ['JUMP OFF IT.'], { y: pick(undefined, 1180) }],
    [34.55, 35.9, ['SKI DOWN IT.']],
    [36.55, 38.9, ['EXPLORE IT', 'AFTER DARK.'], { y: pick(90), size: 140 }],
    [39.05, 41.8, pick(['MEET THE LOCALS.'], ['MEET', 'THE LOCALS.'])],
  ];
  const wipes = [8, 10, 24, 42];
  const highlights = [[2, 3], [8.6, 9.6], [20.3, 21.4], [24.3, 25], [28.2, 29.4], [33, 34], [36.5, 37.6], [39.1, 40], [44.3, 45.3]];

  // Footage

  const shots = new Map();
  function picture(name, frame) {
    const key = name + '/' + frame;
    if (!shots.has(key)) {
      shots.set(key, fetch(`/_footage/${name}/${String(frame).padStart(5, '0')}.jpg`).then(reply => reply.ok ? reply.blob() : null).then(blob => blob && createImageBitmap(blob)));
      if (shots.size > 40) {
        const [old, promise] = shots.entries().next().value;
        shots.delete(old);
        promise.then(image => image?.close());
      }
    }
    return shots.get(key);
  }
  const frameOf = ([start, , , from, { speed = 1 } = {}], t) => Math.floor((from + (t - start) * speed) * 60 + .01);
  async function footage(cut, t) {
    let frame = frameOf(cut, t);
    let image = await picture(cut[2], frame);
    while (!image && frame > 0) image = await picture(cut[2], --frame);
    return image;
  }
  /** Fill the screen with a picture, whatever its shape. */
  function cover(image, zoom = 1) {
    const scale = Math.max(W / image.width, H / image.height) * zoom;
    c.drawImage(image, (W - image.width * scale) / 2, (H - image.height * scale) / 2, image.width * scale, image.height * scale);
  }

  // Words

  function type(size, weight = 700) {
    c.font = `${weight} ${size}px "Space Grotesk"`;
    c.letterSpacing = -size * .045 + 'px';
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
  }
  function mono(text, x, y, size, color) {
    c.font = `600 ${size}px "JetBrains Mono"`;
    c.letterSpacing = size * .02 + 'px';
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  /** A line of type on a slab that slides open, then shut. */
  function slab(text, x, y, size, age, left, { paper = LIME, ink = INK, tall = 1.04 } = {}) {
    if (age < 0 || left < 0) return;
    type(size);
    const width = c.measureText(text).width + size * .4;
    const height = size * tall;
    const [open, shut] = [out(age / .2), 1 - out(left / .13)];
    c.save();
    c.beginPath();
    c.rect(x + width * shut, y, width * (open - shut), height);
    c.clip();
    c.fillStyle = paper;
    c.fillRect(x, y, width, height);
    c.fillStyle = ink;
    c.fillText(text, x + size * .19, y + size * .87 + (1 - back(age / .34)) * size * .7);
    c.restore();
  }
  function caption([start, stop, lines, { size = 170, y, middle = false, ...look } = {}], t) {
    if (t < start || t > stop) return;
    const side = pick(90, 50);
    type(size);
    if (vertical) size *= Math.min(1, 900 / Math.max(...lines.map(line => c.measureText(line).width + size * .4)));
    const step = size * 1.09;
    const top = y ?? (middle ? (H - lines.length * step) / 2 : pick(H - 90 - lines.length * step, 230));
    lines.forEach((line, i) => {
      type(size);
      const x = middle ? (W - c.measureText(line).width - size * .4) / 2 : side;
      slab(line, x, top + i * step, size, t - start - i * .09, stop - t, look);
    });
  }

  // Cards

  /** The bus from the game, with its rear at the origin. */
  function bus(t) {
    const line = (width, points) => {
      c.beginPath();
      points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      c.lineWidth = width;
      c.strokeStyle = INK;
      c.stroke();
    };
    const box = (fill, x, y, w, h, radius, width) => {
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = width;
      c.strokeStyle = INK;
      c.stroke();
    };
    for (const x of [36, 138]) {
      for (const [color, radius] of [[INK, 14], ['#b9bcb4', 6]]) {
        c.beginPath();
        c.arc(x, 92, radius, 0, 7);
        c.fillStyle = color;
        c.fill();
      }
      const roll = t * 24;
      line(2.5, [[x + 5 * Math.cos(roll), 92 + 5 * Math.sin(roll)], [x - 5 * Math.cos(roll), 92 - 5 * Math.sin(roll)]]);
    }
    const y = Math.sin(t * 40) * 1.2;
    box('#2f7de1', 0, y, 176, 84, [8, 20, 6, 6], 4);
    c.fillStyle = '#cfe2f7';
    c.fillRect(2, y + 56, 172, 9);
    c.fillStyle = '#1f56ae';
    c.fillRect(2, y + 65, 172, 17);
    for (const x of [14, 70]) box('#fff3d1', x, y + 18, 48, 30, 4, 4);
    box('#cdeaff', 134, y + 16, 40, 36, [4, 12, 4, 4], 4);
    box(LIME, 12, y - 3, 152, 9, 0, 2.5);
    for (let x = 24; x < 160; x += 19) line(3, [[x, y + 5], [x + 7, y - 2]]);
  }
  function title(t) {
    c.fillStyle = LIME;
    c.fillRect(0, 0, W, H);
    // The bus leaves at the first horn, and the words shake as it passes.
    const drive = (t - .82) / .95;
    const jolt = drive > .1 && drive < .9 ? Math.sin(t * 95) * 5 : 0;
    const [left, top, road] = pick([110, 40, 962], [64, 230, 1390]);
    pick(['WAIT', 'FOR ME!'], ['WAIT', 'FOR', 'ME!']).forEach((line, i) => {
      const age = t - .02 - i * pick(.5, .25);
      if (age < 0) return;
      type(330);
      c.fillStyle = INK;
      c.save();
      c.beginPath();
      c.rect(0, top + i * 300, W, 320);
      c.clip();
      c.fillText(line, left, top + 290 + i * 300 + jolt + (1 - back(age / .3)) * 320);
      c.restore();
    });
    c.fillStyle = INK;
    c.fillRect(0, road, W, H - road);
    c.fillStyle = LIME;
    for (let x = -((t * 300) % 240); x < W; x += 240) c.fillRect(x, road + 54, 120, 10);
    if (t > .3) {
      c.globalAlpha = out((t - .3) / .2);
      if (vertical) mono('THE LAST BUS IS LEAVING WITHOUT YOU.', 72, 1522, 41, LIME);
      else ['THE LAST BUS', 'IS LEAVING', 'WITHOUT YOU.'].forEach((line, i) => mono(line, 960, 146 + i * 62, 46, INK));
      c.globalAlpha = 1;
    }
    if (drive > 0) {
      c.save();
      c.translate(mix(-660, W + 260, clamp(drive) ** 1.35), road - 356);
      c.scale(3.5, 3.5);
      bus(t);
      c.restore();
    }
  }
  const mark = new Image();
  async function end(t) {
    c.fillStyle = LIME;
    c.fillRect(0, 0, W, H);
    const knot = await footage([0, 6, 'knot', 0], t);
    const grow = mix(.86, 1, out(t / .6)) * (t > 4 ? 1 + .05 * (1 - out((t - 4) / .5)) : 1);
    const [left, name, x0, y0, size] = pick([110, 262, 1474, 540, 930], [64, 880, 600, 540, 760]);
    c.drawImage(knot, x0 - size / 2 * grow, y0 - size / 2 * grow, size * grow, size * grow);
    c.save();
    c.translate(left, pick(110, 230));
    c.scale(1.15, 1.15);
    c.globalAlpha = out(t / .3);
    c.drawImage(mark, 0, 0, 128, 100);
    c.restore();
    ['JOVIN', 'ANGELICO'].forEach((line, i) => {
      type(196);
      c.fillStyle = INK;
      c.save();
      c.beginPath();
      c.rect(0, name + i * 172, W, 184);
      c.clip();
      c.fillText(line, left - 10, name + 163 + i * 172 + (1 - back((t - .1 - i * .12) / .35)) * 200);
      c.restore();
    });
    let x = left;
    ['A portfolio.', 'Two games.', 'Nine islands.'].forEach((line, i) => {
      const age = t - 1 - i * .25;
      type(48, 600);
      c.letterSpacing = '-1px';
      const at = x;
      x += c.measureText(line).width + 20;
      if (age < 0) return;
      c.fillStyle = INK;
      c.globalAlpha = out(age / .2);
      c.fillText(line, at, name + 460 + (1 - out(age / .25)) * 24);
      c.globalAlpha = 1;
    });
    slab('jovinisme.github.io/home', left, name + 510, pick(80, 76), t - 2, 9, { paper: INK, ink: LIME, tall: 1.2 });
    if (t > 4) {
      c.globalAlpha = out((t - 4) / .2);
      mono('PLAY IT IN YOUR BROWSER. FREE, NO SIGN-UP.', left + 4, name + 672, 33, INK);
      c.globalAlpha = 1;
    }
  }

  /** Bands sweep across and hide the cut between two parts. */
  function wipe(at, t) {
    const p = (t - at) / .26;
    if (Math.abs(p) >= 1) return;
    const lean = 260;
    const band = (color, from, to) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(from + lean, 0);
      c.lineTo(to + lean, 0);
      c.lineTo(to, H);
      c.lineTo(from, H);
      c.fill();
    };
    const span = W + lean + 200;
    const head = p < 0 ? mix(-lean, W + 400, (1 + p) ** 1.7) : W + 400;
    const tail = p < 0 ? -lean - 400 : mix(-lean - 100, W + 200, 1 - (1 - p) ** 1.7);
    band(LIME, tail - 60, Math.min(head, span));
    band(INK, tail + 60, Math.min(head - 110, span));
  }

  async function draw(t) {
    const cut = cuts.find(([start, stop]) => t >= start && t < stop) || cuts.at(-1);
    const [start, stop, shot, , { punch = .055 } = {}] = cut;
    const age = t - start;
    if (typeof shot === 'function') await shot(age);
    else {
      const zoom = 1 + punch * (1 - out(age / .35)) + (punch ? .012 * age / (stop - start) : 0);
      const image = await footage(cut, t);
      if (t < 2.4) {
        // Grey, until the colour bursts out of the middle.
        c.filter = 'grayscale(1) contrast(.82) brightness(.9)';
        cover(image, t < 2 ? 1 + t * .02 : zoom);
        c.filter = 'none';
        if (t >= 2) {
          const radius = out(age / .4) * (Math.hypot(W, H) / 2 + 50);
          c.save();
          c.beginPath();
          c.arc(W / 2, H / 2, radius, 0, 7);
          c.clip();
          cover(image, zoom);
          c.restore();
          c.beginPath();
          c.arc(W / 2, H / 2, radius, 0, 7);
          c.lineWidth = 34;
          c.strokeStyle = LIME;
          c.stroke();
        }
      } else cover(image, zoom);
    }
    for (const item of words) caption(item, t);
    for (const at of wipes) wipe(at, t);
  }

  const ready = Promise.all([
    document.fonts.load('700 100px "Space Grotesk"'), document.fonts.load('600 30px "JetBrains Mono"'),
    Object.assign(mark, { src: '/angelico.svg' }).decode(),
  ]);
  const jpeg = () => new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .96));

  window.Edit = {
    seconds: SECONDS,
    async still(t) {
      await ready;
      await draw(t);
      await fetch('/_footage/still.jpg', { method: 'POST', body: await jpeg() });
    },
    /** Save the frames from `first` up to `last`. */
    async frames(first, last, fps) {
      await ready;
      const sending = new Set();
      for (let i = first; i < last; i++) {
        await draw(i / fps);
        const sent = fetch(`/_footage/edit/${String(i).padStart(5, '0')}.jpg`, { method: 'POST', body: await jpeg() }).finally(() => sending.delete(sent));
        sending.add(sent);
        if (sending.size > 5) await Promise.race(sending);
        // Fetch what comes next while this one is saved.
        const cut = cuts.find(([start, stop]) => (i + 3) / fps >= start && (i + 3) / fps < stop);
        if (cut && typeof cut[2] === 'string') picture(cut[2], frameOf(cut, (i + 3) / fps));
      }
      await Promise.all(sending);
    },
    /** A few seconds of highlights, small enough to loop in the README. */
    async preview(fps) {
      await ready;
      const small = Object.assign(document.createElement('canvas'), { width: 800, height: 450 });
      const pen = small.getContext('2d', { alpha: false });
      pen.imageSmoothingQuality = 'high';
      let count = 0;
      for (const [start, stop] of highlights) {
        for (let t = start; t < stop - .001; t += 1 / fps) {
          await draw(t);
          pen.drawImage(canvas, 0, 0, 800, 450);
          const blob = await new Promise(resolve => small.toBlob(resolve, 'image/webp', .62));
          await fetch(`/_footage/preview/${String(count++).padStart(3, '0')}.webp`, { method: 'POST', body: blob });
        }
      }
      return count;
    },
    async sound() {
      // Catches and flips from the bus game, moved to where they land in the cut.
      const events = [];
      for (const [start, stop, shot, from, { speed = 1 } = {}] of cuts) {
        if (start < 10 || start >= 24 || typeof shot !== 'string') continue;
        for (const [time, kind] of await (await fetch(`/_footage/${shot}/events.json`)).json()) {
          const at = start + (time - from) / speed;
          if (at >= start && at < stop) events.push({ time: at, type: kind });
        }
      }
      const audio = await Music.score(SECONDS, events);
      await fetch('/_footage/edit.wav', { method: 'POST', body: Music.wav(audio) });
    },
  };
})();
