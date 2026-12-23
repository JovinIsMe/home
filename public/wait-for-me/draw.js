// Everything the visitor sees. Reads the run and never changes it.
(() => {
  const { engine } = window.WaitForMe;
  const { DEG, BAND, HIGH_BAND, STRAP, BUS, RATE } = engine;
  const W = 960;
  const H = 540;
  const TAU = Math.PI * 2;
  const REACH = 50;
  const CUE = -4 * DEG;
  const INK = '#10110e';
  const PAPER = '#f7f7f0';
  const LEMON = '#e2ff3d';
  const BLUE = '#2b6fdb';
  const ORANGE = '#ff7a21';
  const SKIN = '#f3cfad';
  const LENS = '#e4f4ff';
  const RIBBONS = ['#e8402f', '#f7f7f0', '#2b6fdb', '#ffb01f', '#1f9a72'];

  const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => 1 - (1 - clamp(t)) ** 3;
  // A repeatable scatter, so scenery stays put as the camera moves.
  const scatter = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

  function create(c, course) {
    const { grips, scenes } = course;
    const lastGrip = grips.length;
    const grip = id => grips[id - 1];
    const sceneOf = id => scenes.findLastIndex(({ start }) => start <= id);
    // Panels meet halfway between the last grip of a scene and the next.
    const seams = scenes.map(({ start }) => start === 1 ? -Infinity : (grip(start - 1).x + grip(start).x) / 2 + 6);

    let particles, history, rings, lastBounce, lastSkip, ragdoll, punch, splashed;
    function reset() {
      particles = [];
      history = [];
      rings = [];
      splashed = false;
      lastBounce = lastSkip = punch = -9;
      ragdoll = null;
    }
    reset();

    // Drawing helpers
    function fill(color, path) {
      c.fillStyle = color;
      c.beginPath();
      path();
      c.fill();
    }
    function rect(color, x, y, w, h) { c.fillStyle = color; c.fillRect(x, y, w, h); }
    function poly(color, points, outline) {
      c.beginPath();
      points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      c.closePath();
      if (color) { c.fillStyle = color; c.fill(); }
      if (outline) { c.strokeStyle = INK; c.lineWidth = outline; c.stroke(); }
    }
    function circle(color, x, y, r, outline) {
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      if (color) { c.fillStyle = color; c.fill(); }
      if (outline) { c.strokeStyle = INK; c.lineWidth = outline; c.stroke(); }
    }
    function box(color, x, y, w, h, corners, outline) {
      c.beginPath();
      c.roundRect(x, y, w, h, corners);
      if (color) { c.fillStyle = color; c.fill(); }
      if (outline) { c.strokeStyle = INK; c.lineWidth = outline; c.stroke(); }
    }
    function line(color, width, points) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      c.stroke();
    }
    function tile(view, factor, spacing, reach, paint) {
      const offset = view.reduced && factor < 1 ? view.anchor * factor : view.cam * factor;
      const from = Math.floor((offset + view.left - reach) / spacing);
      const to = Math.ceil((offset + view.right + reach) / spacing);
      for (let n = from; n <= to; n++) paint(n * spacing - offset, n);
    }

    function cloud(x, y, size, color = PAPER) {
      fill(color, () => {
        c.moveTo(x - size, y);
        c.arc(x - size * .55, y - size * .12, size * .3, Math.PI, 0);
        c.arc(x - size * .05, y - size * .3, size * .42, Math.PI, 0);
        c.arc(x + size * .52, y - size * .14, size * .32, Math.PI, 0);
        c.lineTo(x + size, y);
      });
    }

    function smallBus(x, y, scale, t) {
      c.save();
      c.translate(x, y + Math.sin(t * 9) * .6);
      c.scale(scale, scale);
      busBody(0, 0, t, true);
      c.restore();
    }

    // The bus body hangs down from its roof line at y = 0, with the rear at x = 0.
    function busBody(squash, spin, t, plain) {
      const roll = plain ? t * 8 : spin;
      for (const x of [36, 138]) {
        circle(INK, x, 92, 14);
        circle('#b9bcb4', x, 92, 6);
        line(INK, 2.5, [[x + 5 * Math.cos(roll), 92 + 5 * Math.sin(roll)], [x - 5 * Math.cos(roll), 92 - 5 * Math.sin(roll)]]);
      }
      const y = squash;
      c.lineJoin = 'round';
      c.beginPath();
      c.roundRect(0, y, 176, 84 - y * .4, [8, 20, 6, 6]);
      c.fillStyle = BLUE;
      c.fill();
      c.save();
      c.clip();
      rect('#cfe2f7', 0, y + 56, 176, 9);
      rect('#1f56ae', 0, y + 65, 176, 30);
      c.restore();
      c.strokeStyle = INK;
      c.lineWidth = 4;
      c.stroke();
      for (const x of [14, 70]) box('#fff3d1', x, y + 18, 48, 30, 4, 4);
      box('#cdeaff', 134, y + 16, 40, 36, [4, 12, 4, 4], 4);
      rect(LEMON, 12, y - 3, 152, 9);
      c.lineWidth = 2.5;
      c.strokeRect(12, y - 3, 152, 9);
      for (let x = 24; x < 160; x += 19) line(INK, 3, [[x, y + 5], [x + 7, y - 2]]);
      rect(LEMON, 170, y + 62, 7, 10);
    }

    // Six backgrounds. `view` holds the camera and the visible part of the panel.
    const scenery = [
      function clockOut(view) {
        rect('#ff9d5c', 0, 0, W, H);
        rect('#ffb870', 0, 150, W, H);
        rect('#ffd38f', 0, 270, W, H);
        circle('#fff0a8', 690, 250, 78);
        for (let i = 0; i < 4; i++) rect(i % 2 ? '#ffd38f' : '#ffb870', 600, 262 + i * 17, 180, 5 + i);
        tile(view, .12, 74, 90, (x, n) => {
          const h = 110 + scatter(n) * 120;
          if (n % 9 === 5) {
            poly('#e08057', [[x + 20, H], [x + 27, 230], [x + 33, 230], [x + 40, H]]);
            fill('#fff0a8', () => c.ellipse(x + 30, 221, 5, 12, 0, 0, TAU));
            rect('#e08057', x + 8, 368, 44, 8);
          } else rect('#e08057', x, H - h - 60, 58, H);
        });
        tile(view, .4, 128, 140, (x, n) => {
          const h = 130 + scatter(n + 40) * 90;
          rect('#83485a', x, H - h, 104, h);
          rect('#83485a', x + 16, H - h - 14, 34, 14);
          for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
            if (scatter(n * 17 + row * 5 + col) > .58) rect('#ffe08a', x + 12 + col * 22, H - h + 16 + row * 25, 11, 13);
          }
        });
        // A flyover for the bus in the distance.
        rect('#5e3448', 0, 465, W, 80);
        rect('#ffd38f', 0, 463, W, 3);
        tile(view, 1, 330, 340, (x, n) => {
          const top = 476 + scatter(n + 9) * 14;
          rect('#33243c', x, top, 306, 90);
          rect('#4a3350', x - 5, top - 7, 316, 9);
          if (n % 2) {
            rect('#4a3350', x + 200, top - 46, 44, 36);
            line('#33243c', 5, [[x + 206, top], [x + 206, top - 12]]);
            line('#33243c', 5, [[x + 238, top], [x + 238, top - 12]]);
          } else line('#33243c', 4, [[x + 60, top], [x + 60, top - 56], [x + 44, top - 48]]);
        });
      },
      function workout(view) {
        rect('#efe5cd', 0, 0, W, H);
        tile(view, .4, 560, 620, x => {
          poly('#e9f56f', [[x + 250, 60], [x + 420, 130], [x + 560, 476], [x + 300, 476]]);
          poly('#efe5cd', [[x + 331, 60], [x + 343, 70], [x + 440, 476], [x + 424, 476]]);
          rect(INK, x + 20, 84, 236, 216);
          rect('#fff6df', x + 32, 96, 212, 192);
          for (let i = 0; i < 6; i++) {
            const h = 40 + scatter(i + 3) * 74;
            rect('#a29b88', x + 34 + i * 35, 288 - h, 30, h);
          }
          rect(INK, x + 132, 90, 11, 200);
          rect(INK, x + 8, 296, 260, 13);
        });
        rect('#4a463a', 0, 472, W, 80);
        rect(INK, 0, 468, W, 7);
        tile(view, 1, 150, 160, x => line('#625d4e', 3, [[x, 478], [x - 50, H]]));
        tile(view, 1, 610, 120, (x, n) => {
          if (n % 2) {
            rect(INK, x, 446, 70, 8);
            for (const dx of [-4, 8, 52, 64]) rect(INK, x + dx, 430, 9, 40);
          } else {
            poly('#fff6df', [[x, 424], [x + 46, 424], [x + 39, 472], [x + 7, 472]], 4);
            for (let i = 0; i < 7; i++) {
              const a = -2.7 + i * .38;
              fill(INK, () => c.ellipse(x + 23 + Math.cos(a) * 36, 398 + Math.sin(a) * 36, 26, 8, a, 0, TAU));
            }
            line(INK, 4, [[x + 23, 426], [x + 23, 385]]);
          }
        });
      },
      function forest(view) {
        rect('#d8efe0', 0, 0, W, H);
        cloud(250, 130, 90);
        cloud(720, 90, 120);
        const cypress = (color, x, top, width) => fill(color, () => {
          c.moveTo(x, top);
          c.bezierCurveTo(x + width * .5, top + 70, x + width * .62, 420, x + width * .42, 500);
          c.lineTo(x - width * .42, 500);
          c.bezierCurveTo(x - width * .62, 420, x - width * .5, top + 70, x, top);
        });
        tile(view, .12, 62, 90, (x, n) => cypress('#b3dabb', x, 190 + scatter(n) * 50, 76));
        tile(view, .4, 104, 110, (x, n) => {
          const top = 232 + scatter(n + 5) * 60;
          cypress('#6cb27c', x, top, 112);
          cypress('#7fc18c', x - 12, top + 34, 46);
        });
        rect('#8fa08d', 0, 468, W, 80);
        tile(view, 1, 168, 170, (x, n) => {
          const top = 330 + scatter(n + 70) * 50;
          cypress('#2f7a4d', x, top, 128);
          cypress('#3d8f5d', x - 16, top + 30, 48);
        });
        rect('#b9beb3', 0, 492, W, 60);
        tile(view, 1, 96, 100, (x, n) => line('#8f958a', 3, [[x, 492], [x - 26 - (n % 2) * 8, H]]));
        rect('#8f958a', 0, 512, W, 3);
      },
      function gateway(view) {
        rect('#63b0f0', 0, 0, W, H);
        cloud(180, 300, 120);
        cloud(800, 260, 150);
        tile(view, .4, 520, 540, x => {
          rect('#f8f5ea', x, 236, 380, 260);
          rect('#8a3b2a', x - 10, 222, 400, 18);
          for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
            const wx = x + 32 + col * 88;
            const wy = 270 + row * 94;
            poly('#4d3a31', [[wx, wy], [wx + 42, wy], [wx + 50, wy + 58], [wx - 8, wy + 58]]);
            rect('#ffd98a', wx + 6, wy + 14, 30, 36);
            rect('#4d3a31', wx + 19, wy + 14, 4, 36);
          }
        });
        rect('#b7ae9b', 0, 474, W, 70);
        tile(view, 1, 112, 120, (x, n) => line('#968d7b', 3, [[x, 476], [x + 20 - (n % 3) * 20, H]]));
        // Painted beams continue across the top of every gate.
        rect('#c2352a', 0, 0, W, 78);
        rect('#ff8a2b', 0, 0, W, 20);
        rect('#0d5e66', 0, 48, W, 20);
        rect('#ffc53d', 0, 68, W, 6);
        rect(INK, 0, 74, W, 4);
        tile(view, 1, 46, 50, (x, n) => {
          circle('#ffc53d', x, 34, 9);
          circle(n % 2 ? '#1f6fc4' : '#1f9a72', x, 34, 5);
          poly(n % 2 ? '#ffc53d' : '#f7f7f0', [[x - 14, 50], [x + 14, 50], [x, 66]]);
          circle('#c2352a', x + 23, 10, 5);
        });
      },
      function lake(view) {
        rect('#b3dcf7', 0, 0, W, H);
        cloud(200, 210, 130);
        cloud(610, 180, 190);
        cloud(880, 90, 80);
        tile(view, .12, 230, 260, (x, n) => {
          const top = 236 + scatter(n + 3) * 46;
          poly('#86a9cc', [[x - 180, 332], [x - 60, top + 34], [x, top], [x + 70, top + 30], [x + 190, 332]]);
        });
        rect('#7cb8dc', 0, 328, W, H);
        tile(view, .4, 420, 200, x => {
          fill('#6fae6a', () => c.ellipse(x, 344, 130, 7, 0, 0, TAU));
          for (let i = 0; i < 5; i++) circle('#4f9159', x - 60 + i * 28, 334 - (i % 2) * 6, 13);
        });
        rect('#3f8fc4', 0, 364, W, H);
        rect('#dff3ff', 0, 362, W, 4);
        rect('#357fb3', 0, 430, W, H);
        tile(view, 1, 134, 100, (x, n) => {
          const wave = view.reduced ? 0 : Math.sin(view.t * 1.6 + n) * 8;
          rect('#7cc0e6', x + wave, 384 + (n % 4) * 32, 58, 4);
        });
      },
      function mountains(view) {
        rect('#2f86ea', 0, 0, W, H);
        rect('#58a4f2', 0, 170, W, H);
        cloud(820, 130, 110);
        tile(view, .12, 430, 460, (x, n) => {
          const top = 120 + scatter(n + 21) * 50;
          poly('#8d99a8', [[x - 330, 400], [x - 150, top + 110], [x - 90, top + 90], [x, top], [x + 60, top + 60], [x + 120, top + 50], [x + 340, 400]]);
          poly('#dbe3ea', [[x, top], [x + 60, top + 60], [x + 34, top + 74], [x + 14, top + 58], [x - 16, top + 96], [x - 44, top + 44]]);
        });
        tile(view, .25, 190, 220, (x, n) => cloud(x, 356 + scatter(n) * 14, 130));
        rect(PAPER, 0, 350, W, 40);
        tile(view, .4, 260, 280, (x, n) => fill(n % 2 ? '#7dbb5b' : '#6aab50', () => c.ellipse(x, 474, 240, 96, 0, Math.PI, TAU)));
        tile(view, 1, 214, 90, (x, n) => {
          const top = 366 + scatter(n + 33) * 34;
          for (let i = 0; i < 3; i++) {
            poly('#255f46', [[x, top + i * 22], [x + 24 + i * 7, top + 42 + i * 22], [x - 24 - i * 7, top + 42 + i * 22]]);
          }
        });
        rect('#6b6f76', 0, 462, W, 80);
        rect('#d9dccf', 0, 460, W, 5);
        tile(view, 1, 92, 90, x => rect(LEMON, x, 503, 48, 6));
      },
    ];

    function drawPanels(view) {
      scenes.forEach((scene, i) => {
        const left = Math.max(-60, seams[i] - view.cam);
        const right = Math.min(W + 60, (seams[i + 1] ?? Infinity) - view.cam);
        if (left > W + 40 || right < -40) return;
        c.save();
        c.beginPath();
        c.moveTo(left + 26, 0);
        c.lineTo(right + 26, 0);
        c.lineTo(right - 26, H);
        c.lineTo(left - 26, H);
        c.clip();
        const anchor = i ? seams[i] : 0;
        scenery[i]({ ...view, left: Math.max(0, left - 26), right: Math.min(W, right + 26), anchor });
        if (i < 5 && i !== 1) smallBus(700 + (view.reduced ? 0 : Math.sin(view.t * .5) * 50), i === 4 ? 311 : i === 3 ? 445 : 440, .24, view.reduced ? 0 : view.t);
        c.restore();
      });
      // A white gutter turns each scene change into the next frame of a comic.
      seams.forEach((seam, i) => {
        const x = seam - view.cam;
        if (!i || x < -60 || x > W + 60) return;
        poly(PAPER, [[x + 18, -5], [x + 34, -5], [x - 18, H + 5], [x - 34, H + 5]], 4);
      });
    }

    // Playable objects
    function hardware(view, g) {
      const x = g.x - view.cam;
      const { y } = g;
      c.lineCap = 'round';
      switch (sceneOf(g.id)) {
        case 0:
          line(INK, 4, [[x, -5], [x, y]]);
          poly(INK, [[x - 22, y - 8], [x + 22, y - 8], [x + 11, y - 30], [x - 11, y - 30]]);
          break;
        case 1:
          line(INK, 7, [[x - 44, -5], [x - 44, y]]);
          line(INK, 7, [[x + 44, -5], [x + 44, y]]);
          line(INK, 10, [[x - 54, y], [x + 54, y]]);
          break;
        case 2:
          line('#4b3527', 15, [[x - 78, -10], [x - 34, y - 30], [x + 4, y - 4]]);
          line('#4b3527', 8, [[x - 40, y - 34], [x + 34, y - 58]]);
          for (const [dx, dy] of [[36, -62], [-62, -72], [6, -48]]) circle('#2f7a4d', x + dx, y + dy, 19);
          break;
        case 3:
          line(INK, 7, [[x, 74], [x, y]]);
          line('#ffc53d', 3, [[x, 76], [x, y - 8]]);
          break;
        case 4:
          line('#6b4a2c', 9, [[x + 46, H], [x + 40, 40]]);
          line('#6b4a2c', 7, [[x + 42, 62], [x, y]]);
          break;
        default:
          line(INK, 5, [[x, y - 40], [x, y]]);
          circle(ORANGE, x, y - 42, 9, 4);
      }
    }

    function cable(view) {
      const from = grip(scenes[5].start);
      const points = [[from.x - 170 - view.cam, 40]];
      for (let id = from.id; id <= lastGrip; id++) points.push([grip(id).x - view.cam, grip(id).y - 42]);
      points.push([grip(lastGrip).x + 700 - view.cam, 10]);
      line(INK, 4, points);
    }

    function band(x, y, [from, to], strong) {
      const inner = STRAP - 9;
      const outer = STRAP + 9;
      c.save();
      c.translate(x, y);
      // Angles run from the downward vertical, so convert them for the canvas.
      const at = angle => Math.PI / 2 - angle;
      c.beginPath();
      c.arc(0, 0, outer, at(from), at(to), true);
      c.arc(0, 0, inner, at(to), at(from));
      c.closePath();
      c.fillStyle = LEMON;
      c.fill();
      c.save();
      c.clip();
      for (let a = from; a < to; a += 2.5 * DEG) {
        line(INK, 3, [[Math.sin(a) * inner, Math.cos(a) * inner], [Math.sin(a + 1.6 * DEG) * outer, Math.cos(a + 1.6 * DEG) * outer]]);
      }
      c.restore();
      c.strokeStyle = INK;
      c.lineWidth = strong ? 4 : 2.5;
      c.stroke();
      if (strong) for (const a of [30 * DEG, 32 * DEG]) {
        line(INK, 4, [[Math.sin(a) * (outer + 3), Math.cos(a) * (outer + 3)], [Math.sin(a) * (outer + 13), Math.cos(a) * (outer + 13)]]);
      }
      c.restore();
    }

    function strap(x, y, endX, endY) {
      c.lineCap = 'round';
      line(PAPER, 8, [[x, y], [endX, endY]]);
      line(INK, 4.5, [[x, y], [endX, endY]]);
    }

    function drawGrips(view, s, pose) {
      cable(view);
      for (const g of grips) {
        const x = g.x - view.cam;
        if (x < -220 || x > W + 220) continue;
        const attached = g.id === s.grip && s.motion === 'swing' && !(s.phase === 'CRASH' && view.ended > .1 && s.cause !== 'held');
        const next = g.id === s.target;
        c.globalAlpha = s.shortcut && g.id === s.grip + 1 ? .3 : 1;
        hardware(view, g);
        let angle = view.reduced ? 0 : Math.sin(view.t * 1.7 + g.id) * .05;
        if (g.id === s.grip && s.motion === 'flight') {
          const age = (s.tick - s.releasedTick) / RATE;
          angle = view.reduced ? 0 : s.releaseAngle * Math.cos(age * 5) * Math.exp(-age * 1.1);
        } else if (next) angle = mix(angle, -25 * DEG, ease((s.tick - s.attachedTick) / 45));
        const theta = s.theta;
        const state = !attached ? 0 : theta > BAND[1] ? 2 : theta >= BAND[0] ? 1 : 0;
        if (attached) strap(x, g.y, pose.h1[0], pose.h1[1]);
        else {
          const reach = STRAP - REACH + 6;
          const hx = x + Math.sin(angle) * reach;
          const hy = g.y + Math.cos(angle) * reach;
          strap(x, g.y, hx, hy);
          c.save();
          c.translate(hx, hy);
          c.rotate(-angle);
          c.beginPath();
          c.moveTo(0, -2);
          c.lineTo(12, 18);
          c.lineTo(-12, 18);
          c.closePath();
          c.strokeStyle = INK;
          c.lineWidth = 9;
          c.lineJoin = 'round';
          c.stroke();
          c.strokeStyle = next ? LEMON : PAPER;
          c.lineWidth = 4;
          c.stroke();
          c.restore();
        }
        circle(state === 1 ? LEMON : state === 2 ? ORANGE : PAPER, x, g.y, state === 1 ? 13 : 9, 4);
        c.globalAlpha = 1;
        const live = s.phase === 'READY' || s.phase === 'RUNNING';
        if (live && ((g.id === s.grip && s.motion === 'swing') || (next && s.motion === 'flight'))) {
          band(x, g.y, BAND, g.id === s.grip);
          if (course.shortcut.from === g.id) band(x, g.y, HIGH_BAND, false);
        }
      }
    }

    function awning(view, s) {
      const x = grip(course.awning).x - 45 - view.cam;
      if (x < -320 || x > W) return;
      const age = view.t - lastBounce;
      const dip = view.reduced || age > .6 ? 0 : Math.sin(age * 22) * 13 * Math.exp(-age * 6);
      rect('#5b2f45', x + 14, 370, 257, 200);
      rect(INK, x + 14, 370, 257, 10);
      rect('#ffe08a', x + 34, 402, 92, 60);
      rect('#ffe08a', x + 158, 402, 92, 60);
      rect('#5b2f45', x + 78, 402, 5, 60);
      rect('#5b2f45', x + 202, 402, 5, 60);
      for (let i = 0; i < 9; i++) {
        const left = x + i * 31.7;
        c.beginPath();
        c.moveTo(left, 348 + dip * (i / 9));
        c.lineTo(left + 31.7, 348 + dip * ((i + 1) / 9));
        c.lineTo(left + 31.7, 378);
        c.arc(left + 15.85, 378, 15.85, 0, Math.PI);
        c.closePath();
        c.fillStyle = i % 2 ? PAPER : '#e8402f';
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
      }
    }

    function office(view, s) {
      if (view.cam > 420) return;
      const x = -view.cam;
      const started = s.start === 1 && s.phase !== 'READY';
      const age = started ? s.tick / RATE + view.ended : 0;
      rect('#241a2b', x - 300, 312, 432, 260);
      rect(INK, x - 300, 306, 440, 12);
      for (let i = 0; i < 2; i++) rect('#ffe08a', x + 12 + i * 58, 350, 38, 52);
      // The desk, the laptop and one very eager chair.
      rect('#7a4a2c', x - 40, 246, 98, 10);
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.strokeRect(x - 40, 246, 98, 10);
      line(INK, 6, [[x - 26, 256], [x - 26, 306]]);
      line(INK, 6, [[x + 46, 256], [x + 46, 306]]);
      const lid = started ? ease(age / .1) : 0;
      rect('#b9bcb4', x - 6, 240, 44, 6);
      c.save();
      c.translate(x - 4, 241);
      c.rotate(mix(-1.75, -.05, lid));
      rect(INK, 0, -5, 42, 6);
      if (lid < .8) rect(LEMON, 3, 0, 36, 2.5);
      c.restore();
      if (view.reduced ? age < .1 : age < 1.4) chair(x + 96 - age * 420, 306, age * 9);
    }

    function chair(x, floor, spin) {
      c.save();
      c.translate(x, floor);
      line(INK, 6, [[0, -24], [0, -8]]);
      line(INK, 5, [[-18, -5], [0, -10], [18, -5]]);
      for (const dx of [-18, 18]) {
        circle(INK, dx, -4, 5);
        circle(PAPER, dx + Math.cos(spin) * 2, -4 + Math.sin(spin) * 2, 1.6);
      }
      box(ORANGE, -23, -32, 44, 11, 5, 3.5);
      box(ORANGE, -31, -76, 11, 46, 5, 3.5);
      c.restore();
    }

    function gates(view, s) {
      for (const id of course.gates) {
        const x = (grip(id).x + grip(id + 1).x) / 2 - view.cam;
        if (x < -70 || x > W + 70) continue;
        const running = s.grip === id && s.phase !== 'READY';
        const ticks = running ? s.tick - 1 + view.alpha - s.attachedTick : 0;
        const center = engine.gateCenter(s.grip > id ? 0 : Math.max(0, ticks));
        const top = center - 78;
        const bottom = center + 78;
        for (let i = 0; i < 5; i++) {
          const rx = x - 24 + i * 12;
          const sway = view.reduced ? 0 : Math.sin(view.t * 3 + i) * 3;
          c.lineCap = 'butt';
          for (const [from, to] of [[76, top - (i % 2) * 9], [bottom + (i % 2) * 9, 476]]) {
            c.beginPath();
            c.moveTo(rx, from);
            c.quadraticCurveTo(rx + sway * 2, (from + to) / 2, rx, to);
            c.strokeStyle = INK;
            c.lineWidth = 12;
            c.stroke();
            c.strokeStyle = RIBBONS[i];
            c.lineWidth = 8;
            c.stroke();
          }
        }
        c.lineCap = 'round';
        for (const y of [top, bottom]) {
          line(INK, 11, [[x - 36, y], [x + 36, y]]);
          line(LEMON, 5, [[x - 36, y], [x + 36, y]]);
        }
      }
    }

    // Leaves show the wind. A glint marks where to skip off the water.
    function hints(view, s) {
      for (const [id, wind] of Object.entries(course.wind)) {
        const from = grip(Number(id));
        const x = from.x + 180 - view.cam;
        if (x < -260 || x > W + 260 || s.grip > from.id) continue;
        const way = Math.sign(wind);
        if (view.reduced) {
          line(INK, 9, [[x - 26 * way, 300], [x + 26 * way, 300], [x + 10 * way, 286]]);
          line(INK, 9, [[x + 26 * way, 300], [x + 10 * way, 314]]);
          line(PAPER, 4, [[x - 26 * way, 300], [x + 26 * way, 300], [x + 10 * way, 286]]);
          line(PAPER, 4, [[x + 26 * way, 300], [x + 10 * way, 314]]);
          continue;
        }
        for (let i = 0; i < 12; i++) {
          const run = (view.t * (.55 + scatter(i) * .3) + scatter(i + 30)) % 1;
          const lx = x + way * (run * 340 - 170);
          const ly = 190 + scatter(i + 60) * 190 + Math.sin(view.t * 4 + i) * 9;
          c.globalAlpha = Math.sin(run * Math.PI);
          fill(i % 3 ? '#e08a2e' : LEMON, () => c.ellipse(lx, ly, 9, 4, view.t * 3 + i, 0, TAU));
          line(PAPER, 2, [[lx - way * 16, ly], [lx - way * 40, ly]]);
        }
        c.globalAlpha = 1;
      }
      course.water.forEach((id, i) => {
        const x = grip(id).x + (i ? 330 : 345) - view.cam;
        if (x < -80 || x > W + 80) return;
        const pulse = view.reduced ? 1 : .75 + Math.sin(view.t * 5) * .25;
        c.globalAlpha = pulse;
        for (const [dx, w] of [[-44, 24], [-12, 24], [20, 24]]) rect(LEMON, x + dx, 368, w, 6);
        c.globalAlpha = 1;
      });
    }

    function paperBird(view, s) {
      const x = grip(course.shortcut.from).x - view.cam;
      if (x <= -700 || x >= W + 100) return;
      // The springy branch sits just past the high release point.
      const spring = s.shortcut && !view.reduced ? Math.sin((s.tick - s.releasedTick) * .3) * 12 * Math.exp(-(s.tick - s.releasedTick) / 24) : 0;
      line('#4b3527', 11, [[x + 190, 372], [x + 172 + spring, 292]]);
      line('#4b3527', 8, [[x + 172 + spring, 292], [x + 140 + spring * 2, 266]]);
      line('#4b3527', 8, [[x + 172 + spring, 292], [x + 188 + spring * 2, 252]]);
      const t = view.reduced ? .4 : (view.t * .32) % 1;
      const bx = x + 130 + t * 520;
      const by = 228 - Math.sin(t * Math.PI) * 130 + t * 50;
      const flap = view.reduced ? 8 : Math.sin(view.t * 13) * 13;
      poly(PAPER, [[bx + 21, by], [bx - 15, by - 6], [bx - 15, by + 6]], 2.5);
      poly(PAPER, [[bx + 3, by], [bx - 11, by - flap - 5], [bx - 9, by]], 2.5);
    }

    function busStop(view) {
      const x = grip(lastGrip).x + 92 - view.cam;
      if (x < -60 || x > W + 60) return;
      line(INK, 7, [[x, 462], [x, 322]]);
      box(LEMON, x - 21, 296, 42, 38, 6, 4);
      c.fillStyle = INK;
      c.font = '700 15px "Space Grotesk", sans-serif';
      c.textAlign = 'center';
      c.fillText('BUS', x, 320);
    }

    function finalBus(view, s, rear) {
      const x = rear - view.cam;
      if (x > W + 40 || x < -240) return;
      const won = s.phase === 'WON';
      const moving = s.grip === lastGrip && s.phase !== 'READY';
      const hit = won && !view.reduced ? Math.sin(view.ended * 24) * 8 * Math.exp(-view.ended * 6) : 0;
      c.save();
      c.translate(x, BUS.roof);
      busBody(hit, moving ? rear * .07 : 0, view.t, false);
      if (!moving && (view.reduced || Math.sin(view.t * 9) > 0)) circle(ORANGE, 172, 72, 6, 2.5);
      // The driver, and a sympathetic wave when it all goes wrong.
      circle(SKIN, 153, 38 + hit, 9, 2.5);
      rect(INK, 143, 27 + hit, 20, 6);
      if (s.phase === 'CRASH' && s.cause === 'roof') {
        const wave = view.reduced ? 0 : Math.sin(view.t * 12) * .5;
        line(INK, 8, [[24, 40], [22 + wave * 20, 24]]);
        line(SKIN, 4, [[24, 40], [22 + wave * 20, 24]]);
      }
      if (moving && !view.reduced) for (let i = 0; i < 3; i++) {
        const puff = (view.t * 1.6 + i / 3) % 1;
        c.globalAlpha = (1 - puff) * .8;
        circle(PAPER, -10 - puff * 46, 84 - puff * 16, 5 + puff * 11);
      }
      c.restore();
    }

    // Character. Every pose is a set of joints, which the drawing and the
    // tumble both understand.
    function bend(a, b, length, side) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.max(.01, Math.hypot(dx, dy));
      const h = Math.sqrt(Math.max(0, length * length - d * d / 4));
      return [(a[0] + b[0]) / 2 - dy / d * h * side, (a[1] + b[1]) / 2 + dx / d * h * side];
    }

    function placed(x, y, angle, joints, scale = 1, squash = 1) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const out = {};
      for (const [name, [jx, jy]] of Object.entries(joints)) {
        const sx = jx * scale;
        const sy = jy * scale * squash;
        out[name] = [x + sx * cos - sy * sin, y + sx * sin + sy * cos];
      }
      return out;
    }

    function complete(joints) {
      joints.e1 ??= bend(joints.sh, joints.h1, 18, 1);
      joints.e2 ??= bend(joints.sh, joints.h2, 18, 1);
      joints.k1 ??= bend(joints.hip, joints.f1, 20, -1);
      joints.k2 ??= bend(joints.hip, joints.f2, 20, -1);
      return joints;
    }

    function pose(s, view, px, theta) {
      const [x, y] = px;
      const t = view.t;
      if (s.phase === 'WON') {
        return placed(x, y, 0, complete({
          sh: [2, -20], hip: [-5, 5], head: [9, -33], h1: [18, 14], h2: [-14, 13], f1: [9, 18], f2: [-4, 18],
        }));
      }
      if (s.phase === 'READY' && s.start === 1) {
        return placed(x, y, 0, complete({
          sh: [0, -14], hip: [0, 15], head: [4, -29], h1: [29, -41], h2: [12, 10], k1: [19, 15], f1: [18, 38], k2: [15, 16], f2: [6, 37],
        }));
      }
      if (s.motion === 'swing') {
        const settle = clamp((s.tick - s.attachedTick) / 20);
        const tuck = s.phase === 'READY' ? .3 : (1 - clamp(Math.abs(theta) / (32 * DEG))) * .9;
        const flex = Math.sin(settle * Math.PI) * 5;
        const kick = clamp(theta / (36 * DEG), -.6, 1);
        return placed(x, y, -theta, complete({
          h1: [0, -REACH], h2: [2, -REACH + 7],
          sh: [-1, -17 - flex], head: [6, -30 - flex], hip: [-1 + kick * 2, 14 - flex * .4],
          f1: [mix(-7, 15, tuck) + kick * 19, mix(52, 32, tuck) - Math.max(0, kick) * 9],
          f2: [mix(-13, 7, tuck) + kick * 11, mix(50, 35, tuck) - Math.max(0, kick) * 4],
        }));
      }
      // Airborne: run on nothing, then stretch for the next strap.
      const age = s.tick - s.releasedTick + view.alpha;
      let angle = clamp(Math.atan2(s.vy, s.vx) * .3 + .12, -.3, .5);
      const stretch = age < 6 && !view.reduced ? 1.12 : 1;
      let curl = 0;
      if (s.flipping && !view.reduced) {
        const spin = clamp((s.tick + view.alpha - s.flipTick) / 32);
        angle -= TAU * (spin * spin * (3 - 2 * spin));
        curl = Math.sin(spin * Math.PI);
      }
      const stride = view.reduced ? .8 : age * .24;
      const skip = view.t - lastSkip < .06 && !view.reduced ? .65 : 1;
      const flail = view.reduced ? 0 : Math.sin(age * .35) * 8;
      const reach = s.held && !curl;
      return placed(x, y, angle, complete({
        sh: [0, -17 + curl * 6], hip: [-3, 13 - curl * 4], head: [6, -30 + curl * 9],
        h1: reach ? [27, -42] : [mix(24, 18, curl), mix(-22 + flail, 12, curl)],
        h2: reach ? [18, -44] : [mix(-22, 16, curl), mix(-24 - flail, 16, curl)],
        f1: [mix(Math.cos(stride) * 20 - 5, 14, curl), mix(42 + Math.sin(stride) * 8, 14, curl)],
        f2: [mix(-Math.cos(stride) * 20 - 5, 8, curl), mix(42 - Math.sin(stride) * 8, 18, curl)],
      }), 1, skip * stretch);
    }

    function limb(points, width, color, outline) {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      line(outline ? PAPER : color, outline ? width + 6 : width, points);
    }

    function person(j, { lag, slip, mouth = 0, glasses = true, wrapped = false, scale = 1 }) {
      let ax = j.hip[0] - j.sh[0];
      let ay = j.hip[1] - j.sh[1];
      const length = Math.hypot(ax, ay) || 1;
      ax /= length;
      ay /= length;
      const at = (from, right, down) => [from[0] + (ay * right + ax * down) * scale, from[1] + (-ax * right + ay * down) * scale];
      const coat = [
        at(j.sh, 9, -5), at(j.sh, 12, 12), at(j.hip, 10, 2), [at(j.hip, 13, 13)[0] + lag[0] * .5, at(j.hip, 13, 13)[1] + lag[1] * .5],
        [at(j.hip, -15, 17)[0] + lag[0], at(j.hip, -15, 17)[1] + lag[1]], at(j.hip, -10, 0), at(j.sh, -11, 8), at(j.sh, -8, -5),
      ];
      const pack = [at(j.sh, -9, -3), at(j.sh, -20, 0), at(j.sh, -21, 23), at(j.sh, -10, 25)];
      const headAngle = Math.atan2(-ax, ay);
      const w = 8.5 * scale;
      for (const outline of [true, false]) {
        limb([j.sh, j.e2, j.h2], w, '#26272b', outline);
        limb([j.hip, j.k2, j.f2], w + scale, '#1d2745', outline);
        limb([...pack, pack[0]], 3 * scale, '#a8adb0', outline);
        if (!outline) poly('#a8adb0', pack);
        limb([j.hip, j.k1, j.f1], w + scale, '#2a3860', outline);
        limb([...coat, coat[0]], 3 * scale, INK, outline);
        if (!outline) poly(INK, coat);
        for (const f of [j.f1, j.f2]) {
          const side = [f[0] + ay * 9 * scale, f[1] - ax * 9 * scale];
          limb([f, side], 7 * scale, INK, outline);
        }
        if (outline) circle(PAPER, j.head[0], j.head[1], 12.5 * scale + 3);
      }
      for (const f of [j.f1, j.f2]) {
        line(PAPER, 1.6 * scale, [[f[0] + ax * 4 * scale, f[1] + ay * 4 * scale], [f[0] + (ay * 9 + ax * 4) * scale, f[1] + (-ax * 9 + ay * 4) * scale]]);
      }
      // Collar and a strap for the backpack.
      line('#5a5d62', 2 * scale, [at(j.sh, 4, -4), at(j.sh, 8, 8), at(j.hip, 4, 6)]);
      line('#a8adb0', 3 * scale, [at(j.sh, -3, -5), at(j.sh, 2, 11)]);

      c.save();
      c.translate(j.head[0], j.head[1]);
      c.rotate(headAngle);
      c.scale(scale, scale);
      circle(SKIN, 0, 0, 11.5);
      fill(SKIN, () => { c.moveTo(9, 0); c.lineTo(14, 4); c.lineTo(9, 6); });
      // Short sides, a longer fringe.
      fill(INK, () => {
        c.moveTo(-9, 7);
        c.quadraticCurveTo(-15, -4, -9, -11);
        c.quadraticCurveTo(1, -18, 11, -9);
        c.lineTo(11, -4);
        c.quadraticCurveTo(4, -8, -2, -5);
        c.lineTo(-4, 3);
      });
      circle(SKIN, -4, 3, 2.7);
      if (glasses) {
        c.save();
        c.translate(slip * .5, slip);
        for (const [x, wide] of [[2.5, 6], [9.8, 3.6]]) box(LENS, x, -3.4, wide, 6, 1.6, 1.7);
        line(INK, 1.4, [[2.5, -1.5], [-4, -.5]]);
        c.restore();
      }
      circle(INK, 6, -.2, 1.2);
      if (mouth) fill(INK, () => c.ellipse(7.5, 7.2, 2.2, 1 + mouth * 2.2, 0, 0, TAU));
      else line(INK, 1.4, [[5.5, 7], [9.5, 6.4]]);
      c.restore();

      limb([j.sh, j.e1, j.h1], w + 3 * scale, '#4a4c52', false);
      limb([j.sh, j.e1, j.h1], w, '#1c1d20', false);
      circle(SKIN, j.h2[0], j.h2[1], 4.6 * scale, 1.5 * scale);
      circle(SKIN, j.h1[0], j.h1[1], 5 * scale, 1.5 * scale);
      if (wrapped) RIBBONS.forEach((color, i) => {
        const down = -8 + i * 9;
        line(INK, 8, [at(j.sh, -15, down + 5), at(j.sh, 15, down - 3)]);
        line(color, 5, [at(j.sh, -15, down + 5), at(j.sh, 15, down - 3)]);
      });
    }

    // A small rope simulation for the tumble. The result is already locked in.
    const bones = [['sh', 'hip'], ['sh', 'head'], ['head', 'hip'], ['sh', 'e1'], ['e1', 'h1'], ['sh', 'e2'], ['e2', 'h2'],
      ['hip', 'k1'], ['k1', 'f1'], ['hip', 'k2'], ['k2', 'f2']];
    const overLake = s => s.x > course.lake[0] && s.x < course.lake[1];
    function startTumble(joints, s) {
      const sceneIndex = sceneOf(s.grip);
      const push = s.cause === 'ribbon' ? .15 : s.wet ? .3 : .7;
      const points = {};
      Object.entries(joints).forEach(([name, [x, y]], i) => {
        const kick = (scatter(i + s.tick) - .5) * 260;
        points[name] = { x, y, px: x - (s.vx * push + kick) / 60, py: y - (s.vy * push - 60 + kick * .6) / 60 };
      });
      ragdoll = {
        points, time: 0,
        lengths: bones.map(([a, b]) => Math.hypot(joints[a][0] - joints[b][0], joints[a][1] - joints[b][1])),
        floor: overLake(s) ? 900 : sceneIndex >= 4 ? 470 : 482,
      };
    }
    function tumble(until) {
      const { points, lengths, floor } = ragdoll;
      while (ragdoll.time < until) {
        ragdoll.time += 1 / 60;
        for (const p of Object.values(points)) {
          const vx = (p.x - p.px) * .995;
          const vy = (p.y - p.py) * .995;
          p.px = p.x;
          p.py = p.y;
          p.x += vx;
          p.y += vy + 1100 / 3600;
          if (p.y > floor) {
            p.y = floor;
            p.py = floor + vy * .45;
            p.px = p.x - vx * .7;
          }
        }
        for (let pass = 0; pass < 5; pass++) bones.forEach(([a, b], i) => {
          const p = points[a];
          const q = points[b];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const shift = (d - lengths[i]) / d / 2;
          p.x += dx * shift;
          p.y += dy * shift;
          q.x -= dx * shift;
          q.y -= dy * shift;
        });
      }
      return Object.fromEntries(Object.entries(points).map(([name, p]) => [name, [p.x, p.y]]));
    }

    function crashPose(s, view, joints) {
      const last = history.at(-1) || joints;
      if (view.reduced) return last;
      if (s.cause === 'held') {
        // The strap winds him up like a tape measure.
        const g = grip(s.grip);
        const turn = ease(view.ended / 1.1);
        const length = mix(STRAP, 62, turn);
        const theta = mix(s.theta, TAU * 2, turn);
        const x = g.x + Math.sin(theta) * length;
        const y = g.y + Math.cos(theta) * length;
        return placed(x, y, -theta, complete({
          h1: [0, -REACH], h2: [2, -REACH + 7], sh: [-1, -17], head: [6, -30], hip: [0, 14], f1: [12, 46], f2: [-10, 47],
        }));
      }
      // One slow look at the last 180 ms, then gravity.
      const replay = s.wet || s.cause === 'ribbon' ? 0 : .42;
      if (view.ended < replay && history.length > 4) return history[Math.min(history.length - 1, Math.floor(view.ended / replay * history.length))];
      if (!ragdoll) startTumble(last, s);
      return tumble(Math.min(view.ended - replay, 5));
    }

    const world = (j, cam) => Object.fromEntries(Object.entries(j).map(([name, [x, y]]) => [name, [x - cam, y]]));

    function burst(x, y, count, colors, power, life = .7) {
      for (let i = 0; i < count && particles.length < 60; i++) {
        const angle = scatter(i + x) * TAU;
        const speed = power * (.4 + scatter(i * 3 + y));
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - power * .6, life, full: life, color: colors[i % colors.length], size: 4 + scatter(i) * 6 });
      }
    }

    function splash(x, big) {
      rings.push({ x, at: clock }, { x, at: clock + .09 });
      burst(x, 360, big ? 26 : 9, ['#dff3ff', '#7cc0e6', PAPER], big ? 260 : 170);
    }

    function event(e, s) {
      if (e.type === 'release' && e.good) {
        punch = clock;
        burst(s.x, s.y - 20, 6, [LEMON, PAPER], 130, .45);
      }
      if (e.type === 'catch') burst(s.x + 20, s.y - 44, 4, [PAPER], 90, .3);
      if (e.type === 'bounce') { lastBounce = clock; burst(s.x, 348, 8, ['#e8402f', PAPER], 150); }
      if (e.type === 'skip' || (e.type === 'crash' && e.wet)) {
        lastSkip = clock;
        splash(s.x, e.type === 'crash');
      }
      if (e.type === 'crash' && e.cause === 'ribbon') burst(s.x, s.y, 20, RIBBONS, 200, 1.1);
      if (e.type === 'win') burst(s.x, 366, 22, [LEMON, PAPER, ORANGE], 240, 1);
    }

    function effects(view) {
      rings = rings.filter(ring => clock - ring.at < .8);
      for (const ring of rings) {
        const age = clock - ring.at;
        if (age < 0) continue;
        c.globalAlpha = 1 - age / .8;
        c.beginPath();
        c.ellipse(ring.x - view.cam, 366, 12 + age * 130, 3 + age * 17, 0, 0, TAU);
        c.strokeStyle = PAPER;
        c.lineWidth = 4;
        c.stroke();
      }
      particles = particles.filter(p => p.life > 0);
      for (const p of particles) {
        p.life -= view.elapsed;
        p.x += p.vx * view.elapsed;
        p.y += p.vy * view.elapsed;
        p.vy += 700 * view.elapsed;
        c.globalAlpha = clamp(p.life / p.full * 2);
        c.fillStyle = p.color;
        c.save();
        c.translate(p.x - view.cam, p.y);
        c.rotate(p.life * 9);
        c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        c.restore();
      }
      c.globalAlpha = 1;
    }

    function speedLines(view, s, theta) {
      if (s.motion !== 'swing' || s.phase !== 'RUNNING' || view.reduced || theta < -10 * DEG) return;
      const g = grip(s.grip);
      const length = Math.hypot(s.x - g.x, s.y - g.y);
      [[26, .34], [39, .24]].forEach(([outside, sweep]) => {
        c.beginPath();
        c.arc(g.x - view.cam, g.y, length + outside, Math.PI / 2 - theta + .12, Math.PI / 2 - theta + .12 + sweep);
        c.strokeStyle = PAPER;
        c.lineWidth = 7;
        c.stroke();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
      });
    }

    function bubble(text, x, y, loud) {
      c.font = '700 25px "Space Grotesk", sans-serif';
      const width = c.measureText(text).width + 30;
      const left = clamp(x - width / 2, 12, W - width - 12);
      poly(loud ? LEMON : PAPER, [[left, y - 22], [left + width, y - 22], [left + width, y + 18], [left, y + 18]], 4);
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, left + width / 2, y - 1);
      c.textBaseline = 'alphabetic';
    }

    // Coach the first transfer, then get out of the way.
    function prompt(view, s, x, y, theta) {
      const word = view.tap ? 'TAP' : 'HOLD';
      if (view.mode === 'resuming') return bubble(word + ' TO CONTINUE', x + 170, 240, true);
      if (s.grip !== s.start || (view.mode !== 'ready' && view.mode !== 'running')) return;
      if (s.phase === 'READY') bubble(word, x + 104, y - 8, true);
      else if (s.motion === 'swing') {
        // Early enough for a person to react and still hit the stripes.
        const now = theta >= CUE;
        bubble(now ? (view.tap ? 'TAP!' : 'LET GO!') : view.tap ? 'WAIT…' : 'KEEP HOLDING', x + 20, y + 98, now);
      } else if (!s.held) bubble(word + ' AGAIN', x + 30, y - 84, true);
    }

    // Hard cut: an orange seat, a pair of glasses and one last leaf.
    function ending(view, s) {
      const t = Math.max(0, view.ended - .85);
      const move = view.reduced ? 0 : t * 150;
      rect('#e6ecef', 0, 0, W, H);
      for (let i = 0; i < 3; i++) {
        const x = 34 + i * 312;
        c.save();
        c.beginPath();
        c.roundRect(x, 92, 268, 180, 18);
        c.clip();
        rect('#58a4f2', x, 92, 268, 180);
        for (let n = -1; n < 5; n++) {
          const mx = ((n * 260 - move * .4) % 1300 + 1300) % 1300 - 200;
          poly('#8d99a8', [[mx - 150, 272], [mx, 128], [mx + 150, 272]]);
          poly('#dbe3ea', [[mx, 128], [mx + 32, 159], [mx, 172], [mx - 30, 157]]);
        }
        for (let n = 0; n < 9; n++) {
          const px = ((n * 150 - move * 1.7) % 1350 + 1350) % 1350 - 150;
          poly('#255f46', [[px, 196], [px + 32, 272], [px - 32, 272]]);
        }
        c.restore();
        box(null, x, 92, 268, 180, 18, 6);
      }
      rect('#c9d2d6', 0, 440, W, 100);
      rect(INK, 0, 436, W, 5);
      line('#ffc53d', 8, [[0, 54], [W, 54]]);
      for (let x = 90; x < W; x += 150) {
        const sway = view.reduced ? 0 : Math.sin(t * 5 + x) * 5;
        line(INK, 5, [[x, 54], [x + sway, 84]]);
        circle(null, x + sway, 95, 11, 5);
      }
      const bob = view.reduced ? 0 : Math.sin(t * 7) * 2;
      c.save();
      c.translate(0, bob);
      for (const x of [640, 410, 180]) {
        line(INK, 10, [[x + 24, 420], [x + 6, 486]]);
        line(INK, 10, [[x + 110, 420], [x + 128, 486]]);
        poly(ORANGE, [[x - 28, 232], [x + 14, 226], [x + 36, 398], [x - 2, 404]], 6);
        poly('#ff9442', [[x - 2, 386], [x + 146, 378], [x + 150, 412], [x + 2, 424]], 6);
      }
      const adjust = clamp((t - .35) / .3) * (1 - clamp((t - 1.5) / .3));
      const nudge = view.reduced ? 0 : Math.sin(clamp((t - .7) / .5) * Math.PI) * 2.5;
      const size = 2.55;
      const joints = complete({
        sh: [0, -17], hip: [-3, 15], head: [5, -31],
        h1: [mix(20, 17, adjust), mix(13, -31 - nudge * .5, adjust)], h2: [23, 13],
        k2: [21, 14], f2: [22, 40], k1: [23, 9], f1: [42, 22],
      });
      person(placed(246, 344, 0, joints, size), { scale: size, slip: 3 * (1 - clamp((t - .7) / .4)), lag: [0, -10] });
      // The leaf leaves his hair and settles on his knee.
      const fall = view.reduced ? 1 : clamp((t - 1.9) / 1.6);
      c.save();
      c.translate(mix(252, 332, fall) + Math.sin(fall * 9) * 18 * (1 - fall), mix(232, 378, fall));
      c.rotate(Math.sin(fall * 9) * .8 + .3);
      fill('#3d9b52', () => { c.moveTo(-13, 0); c.quadraticCurveTo(0, -12, 14, 0); c.quadraticCurveTo(0, 12, -13, 0); });
      line(INK, 2, [[-17, 1], [10, 0]]);
      c.restore();
      c.restore();
      // The driver checks the mirror.
      box('#cdeaff', 372, 10, 178, 64, 14, 6);
      const look = view.reduced ? -4 : t < 1.2 ? 4 : -4;
      const blink = !view.reduced && t % 2.6 > 2.45;
      c.save();
      c.clip();
      rect(SKIN, 396, 16, 130, 70);
      rect(INK, 390, 10, 142, 13);
      for (const x of [436, 486]) {
        if (blink) line(INK, 4, [[x - 11, 46], [x + 11, 46]]);
        else {
          fill('#fff', () => c.ellipse(x, 46, 13, 9, 0, 0, TAU));
          circle(INK, x + look, 47 + (t > 1.2 ? 2 : 0), 5);
        }
        line(INK, 5, [[x - 13, 31 - (t > 1.2 ? 3 : 0)], [x + 12, 30]]);
      }
      c.restore();
    }

    let clock = 0;
    function render(s, options) {
      clock = options.clock;
      const alpha = s.phase === 'RUNNING' ? options.alpha : 1;
      const x = mix(s.prevX, s.x, alpha);
      const y = s.usedAwning && s.y === 330 ? s.y : mix(s.prevY, s.y, alpha);
      const theta = mix(s.prevTheta, s.theta, alpha);
      const won = s.phase === 'WON';
      const roll = won && !options.reduced ? options.ended * BUS.speed : 0;
      const view = { ...options, alpha, t: options.clock, cam: Math.max(0, x + roll - 160) };
      // Turn back to the pivot when the strap reels him in.
      if (s.cause === 'held' && s.motion === 'swing') {
        view.cam = mix(view.cam, Math.max(0, grip(s.grip).x - 330), options.reduced ? 1 : ease(options.ended / .5));
      }

      if (won && options.ended > (options.reduced ? .25 : .85)) return ending(view, s);

      c.save();
      const jolt = (s.phase === 'CRASH' || won) && !view.reduced && view.ended < .25 ? (1 - view.ended / .25) * 7 : 0;
      if (jolt) c.translate(Math.sin(view.ended * 90) * jolt, Math.cos(view.ended * 70) * jolt);
      drawPanels(view);
      busStop(view);
      const rear = engine.busRear(s, s.tick - 1 + alpha) + (s.phase === 'CRASH' && s.grip === lastGrip ? view.ended * BUS.speed : roll);
      finalBus(view, s, rear);
      office(view, s);
      awning(view, s);
      gates(view, s);
      hints(view, s);
      paperBird(view, s);

      let joints = pose(s, view, [x + roll, won ? BUS.roof - 18 : y], theta);
      if (s.phase === 'RUNNING') {
        history.push(joints);
        if (history.length > 22) history.shift();
      } else if (s.phase === 'CRASH') joints = crashPose(s, view, joints);
      const shown = world(joints, view.cam);
      drawGrips(view, s, shown);

      const inLake = overLake(s);
      if (inLake && s.phase !== 'CRASH') {
        // A quick smudge of a reflection.
        c.globalAlpha = .28;
        fill(INK, () => c.ellipse(x - view.cam, 376 + (366 - y) * .3, 15, 26, 0, 0, TAU));
        c.globalAlpha = 1;
      }
      speedLines(view, s, theta);

      const crash = s.phase === 'CRASH';
      const sinking = crash && inLake;
      c.save();
      if (sinking) {
        c.beginPath();
        c.rect(-20, -400, W + 40, 764);
        c.clip();
      }
      const speed = s.phase === 'READY' ? [0, 0] : s.motion === 'swing'
        ? [-s.speed * Math.cos(theta) * .028, s.speed * Math.sin(theta) * .02 - 3] : [-s.vx * .03, -s.vy * .03];
      person(shown, {
        lag: view.reduced || crash || won ? [0, 0] : speed,
        mouth: crash ? 1 : s.motion === 'flight' && !s.held ? .7 : 0,
        glasses: !(crash && s.wet),
        wrapped: crash && s.cause === 'ribbon',
        slip: s.motion === 'swing' && !view.reduced ? 2.5 * (1 - clamp((s.tick - s.attachedTick) / 20)) : 0,
      });
      c.restore();
      if (crash) jokes(view, s);
      // Someone who misses above the water still lands in it.
      if (sinking && !s.wet && !splashed && joints.hip[1] > 364) {
        splashed = true;
        splash(joints.hip[0], true);
      }
      effects(view);
      if (view.reduced && s.flipping) bubble('FLIP', x - view.cam, y - 90, true);
      if (!view.reduced && clock - punch < .3 && s.phase === 'RUNNING') {
        const age = (clock - punch) / .3;
        circle(null, x - view.cam, y - 20, 24 + age * 34, 4 * (1 - age) + .5);
      }
      prompt(view, s, x - view.cam, y, theta);
      c.restore();
    }

    function jokes(view, s) {
      const x = s.x - view.cam;
      const t = view.reduced ? 1 : view.ended;
      if (s.cause === 'flat' && !s.wet) chair(mix(-60, x + 190, ease(t / 1.3)), sceneOf(s.grip) === 4 ? 372 : 482, t * 12);
      if (s.cause === 'missed' && !s.wet && s.target <= lastGrip) {
        // One sleeve made it.
        const g = grip(s.target);
        const angle = -25 * DEG * Math.cos(t * 4) * Math.exp(-t);
        const hx = g.x - view.cam + Math.sin(angle) * (STRAP - 40);
        const hy = g.y + Math.cos(angle) * (STRAP - 40);
        limb([[hx, hy], [hx - 5, hy + 26]], 15, INK, true);
        limb([[hx, hy], [hx - 5, hy + 26]], 13, INK, false);
        circle(PAPER, hx - 7, hy + 28, 5, 2);
      }
      if (s.wet) {
        const y = 364 - (view.reduced ? 0 : Math.sin(t * 4) * 4) + clamp(1 - t * 2) * 20;
        for (const dx of [0, 27]) box(LENS, x + 40 + dx, y - 12, 20, 14, 4, 4);
        line(INK, 4, [[x + 60, y - 7], [x + 67, y - 7]]);
      }
      if (s.side === 'ahead') {
        const bx = x + 60;
        line(INK, 7, [[bx + 14, 440], [bx + 14, 470]]);
        line(INK, 7, [[bx + 106, 440], [bx + 106, 470]]);
        poly('#b9773f', [[bx, 432], [bx + 120, 432], [bx + 120, 443], [bx, 443]], 3);
      }
    }

    return { render, event, reset };
  }

  window.WaitForMe.draw = { create };
})();
