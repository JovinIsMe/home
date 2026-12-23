// The rules of the chase. No DOM, clock, storage or random numbers.
(() => {
  const RATE = 120;
  const DT = 1 / RATE;
  const GRAVITY = 900;
  const RADIUS = 18;
  const STRAP = 170;
  const DEG = Math.PI / 180;
  const BAND = [26 * DEG, 36 * DEG];
  const HIGH_BAND = [42 * DEG, 48 * DEG];
  const LIMIT = 65 * DEG;
  const FLOOR = 462;
  const AWNING_Y = 330;
  const WATER_Y = 346;
  // Below every catch zone, so a reachable strap is never cut short.
  const SUNK_Y = 364;
  const BUS = { width: 176, roof: 366, offset: 116, speed: 108, inset: 12 };

  const gripAt = (s, id) => s.course.grips[id - 1];

  function attach(s, id, launchSpeed) {
    const pivot = gripAt(s, id);
    const dx = s.x - pivot.x;
    const dy = s.y - pivot.y;
    s.grip = id;
    s.target = id + 1;
    s.motion = 'swing';
    s.theta = s.prevTheta = Math.atan2(dx, dy);
    s.entryLength = Math.hypot(dx, dy);
    s.attachedTick = s.tick;
    if (launchSpeed) s.speed = launchSpeed;
    else {
      const tangent = s.vx * Math.cos(s.theta) - s.vy * Math.sin(s.theta);
      s.speed = Math.max(370, Math.min(435, 400 + .35 * (tangent - 400)));
    }
    s.usedAwning = s.usedSkip = s.shortcut = s.good = s.flipReady = s.flipping = false;
    const scene = s.course.scenes.findLast(({ start }) => start <= id);
    s.checkpoint = scene.start;
  }

  function createRun(course, start = 1) {
    const pivot = course.grips[start - 1];
    const s = {
      course, start, phase: 'READY', motion: 'swing', tick: 0,
      grip: start, target: start + 1, checkpoint: start,
      x: pivot.x - 100, y: pivot.y + 138, prevX: pivot.x - 100, prevY: pivot.y + 138,
      vx: 0, vy: 0, theta: 0, prevTheta: 0, speed: 0, entryLength: 0,
      attachedTick: 0, releasedTick: -1, releaseAngle: 0, flipTick: 0, held: false,
      streak: 0, bestStreak: 0, marks: 0, flips: 0, skips: 0,
      awningCatch: false, detour: false, drySocks: false, windowSeat: false,
      cause: null, side: null, wet: false, hitX: 0,
    };
    attach(s, start, 400);
    return s;
  }

  // The bus waits at its stop until the last grip is caught. Naturally.
  function busRear(s, tick) {
    const last = s.course.grips.length;
    const seconds = s.grip === last && s.phase !== 'READY' ? Math.max(0, tick - s.attachedTick) / RATE : 0;
    return gripAt(s, last).x + BUS.offset + BUS.speed * seconds;
  }

  // The gap in the ribbons, `ticks` after the launch grip was caught.
  const gateCenter = ticks => 242 + 22 * Math.sin(2 * Math.PI * ticks / 240);

  function release(s, events) {
    s.vx = s.speed * Math.cos(s.theta);
    s.vy = -s.speed * Math.sin(s.theta);
    s.motion = 'flight';
    s.releasedTick = s.tick;
    s.releaseAngle = s.theta;
    s.good = s.theta >= BAND[0] && (s.theta <= BAND[1] || s.prevTheta < BAND[1]);
    const shortcut = s.course.shortcut;
    if (shortcut.from === s.grip && s.theta >= HIGH_BAND[0] && s.theta < HIGH_BAND[1]) {
      s.shortcut = true;
      s.vx = 550;
      s.vy = -430;
      s.target = shortcut.to;
    }
    s.flipReady = s.good && s.marks >= 2 && s.grip < s.course.grips.length;
    events.push({ type: 'release', good: s.good });
  }

  function credit(s) {
    // The high branch is a bonus route, so it leaves the streak alone.
    if (s.shortcut) return;
    if (!s.good) {
      s.streak = s.marks = 0;
      return;
    }
    s.streak++;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.marks = s.flipping ? 0 : Math.min(3, s.marks + 1);
    if (s.flipping) s.flips++;
  }

  function crash(s, cause, events, side = null) {
    s.phase = 'CRASH';
    s.cause = cause;
    s.side = side;
    s.streak = s.marks = 0;
    events.push({ type: 'crash', cause, wet: s.wet });
  }

  function swing(s, k, events) {
    const pivot = gripAt(s, s.grip);
    const length = s.entryLength + (STRAP - s.entryLength) * Math.min(1, (k - s.attachedTick) / 20);
    s.speed -= GRAVITY * Math.sin(s.theta) * DT;
    s.theta += s.speed * DT / length;
    s.x = pivot.x + length * Math.sin(s.theta);
    s.y = pivot.y + length * Math.cos(s.theta);
    if (s.theta >= LIMIT || s.speed <= 0) {
      s.vx = s.speed * Math.cos(s.theta);
      s.vy = -s.speed * Math.sin(s.theta);
      crash(s, 'held', events);
    }
  }

  function flight(s, k, events) {
    const { course, grip } = s;
    const source = gripAt(s, grip);
    s.vx += (course.wind[grip] || 0) * DT;
    s.vy += GRAVITY * DT;
    s.x += s.vx * DT;
    s.y += s.vy * DT;

    if (course.gates.includes(grip)) {
      const gateX = (source.x + gripAt(s, grip + 1).x) / 2;
      if (s.prevX < gateX && gateX <= s.x) {
        const f = (gateX - s.prevX) / (s.x - s.prevX);
        const crossing = s.prevY + f * (s.y - s.prevY);
        const center = gateCenter(k - 1 + f - s.attachedTick);
        if (Math.abs(crossing - center) + RADIUS > 78) return crash(s, 'ribbon', events);
        events.push({ type: 'gate' });
      }
    }

    if (grip === course.awning && !s.usedAwning && s.prevY < AWNING_Y && s.y >= AWNING_Y && s.vy > 0 &&
        s.x >= source.x - 45 && s.x <= source.x + 240) {
      s.usedAwning = true;
      s.y = AWNING_Y;
      s.vy = -330;
      s.vx = 2 * (gripAt(s, grip + 1).x - 80 - s.x);
      events.push({ type: 'bounce' });
    }

    if (course.water.includes(grip) && s.prevY < WATER_Y && s.y >= WATER_Y && s.vy > 0) {
      if (s.usedSkip || s.vx < 245) {
        s.wet = true;
        return crash(s, 'splash', events);
      }
      s.usedSkip = true;
      s.skips++;
      s.y = WATER_Y;
      s.vy = -345;
      s.vx *= .94;
      events.push({ type: 'skip' });
    }

    if (grip === course.grips.length) return land(s, k, events);

    const next = gripAt(s, s.target);
    const dx = s.x - next.x;
    const dy = s.y - next.y;
    if (s.held && s.vy >= 0 && dx >= -100 && dx <= -50 && dy >= 82 && dy <= 210) return grab(s, k, events);
    const { lake } = course;
    s.wet = s.y >= SUNK_Y && s.x > lake[0] && s.x < lake[1];
    if (dx > -50 || s.y >= FLOOR || s.wet) {
      const degrees = s.releaseAngle / DEG;
      crash(s, !s.held ? 'missed' : degrees < 26 ? 'flat' : s.good ? 'missed' : 'held', events);
    }
  }

  function grab(s, k, events) {
    const { usedAwning, shortcut, checkpoint } = s;
    credit(s);
    if (usedAwning) s.awningCatch = true;
    if (shortcut) s.detour = true;
    s.tick = k;
    attach(s, s.target);
    if (s.grip === 27 && s.skips >= 2) s.drySocks = true;
    events.push({ type: 'catch', streak: s.streak });
    if (s.checkpoint !== checkpoint) events.push({ type: 'scene', start: s.checkpoint });
  }

  function land(s, k, events) {
    // Compare the player and the moving bus at the same fraction of the tick.
    if (s.prevY < BUS.roof - RADIUS && s.y >= BUS.roof - RADIUS && s.vy > 0) {
      const f = (BUS.roof - RADIUS - s.prevY) / (s.y - s.prevY);
      const hitX = s.prevX + f * (s.x - s.prevX);
      const rear = busRear(s, k - 1 + f);
      s.hitX = hitX;
      if (hitX >= rear + BUS.inset && hitX <= rear + BUS.width - BUS.inset) {
        credit(s);
        s.phase = 'WON';
        s.windowSeat = Math.abs(hitX - rear - BUS.width / 2) <= 14;
        events.push({ type: 'win' });
      } else crash(s, 'roof', events, hitX < rear + BUS.inset ? 'behind' : 'ahead');
    }
  }

  // Apply the queued 'down' and 'up' edges, then advance by one 1/120 s tick.
  function step(s, edges = []) {
    const events = [];
    if (s.phase !== 'READY' && s.phase !== 'RUNNING') return events;
    for (const edge of edges) {
      if (edge === 'down' && !s.held) {
        s.held = true;
        if (s.phase === 'READY') {
          s.phase = 'RUNNING';
          events.push({ type: 'start' });
        } else if (s.motion === 'flight' && s.flipReady && s.tick - s.releasedTick <= 18) {
          s.flipReady = false;
          s.flipping = true;
          s.flipTick = s.tick;
          events.push({ type: 'flip' });
        }
      } else if (edge === 'up' && s.held) {
        s.held = false;
        if (s.motion === 'swing') release(s, events);
      }
    }
    if (s.phase !== 'RUNNING') return events;
    const k = s.tick + 1;
    s.prevX = s.x;
    s.prevY = s.y;
    s.prevTheta = s.theta;
    if (s.motion === 'swing') swing(s, k, events);
    else flight(s, k, events);
    s.tick = k;
    return events;
  }

  const engine = {
    createRun, step, busRear, gateCenter,
    RATE, DEG, BAND, HIGH_BAND, STRAP, BUS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  else (window.WaitForMe ??= {}).engine = engine;
})();
