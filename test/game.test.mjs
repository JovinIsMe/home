import assert from 'node:assert/strict';
import test from 'node:test';
import engine from '../public/wait-for-me/engine.js';
import course from '../public/wait-for-me/course.js';

// Two grips are enough to check one transfer and the landing on their own.
const mini = {
  ...course, grips: course.grips.slice(0, 2), scenes: course.scenes.slice(0, 1), lake: [0, 0],
};

function play(start = 1, target = () => 36, { layout = course, press = 12 } = {}) {
  const s = engine.createRun(layout, start);
  const catches = [];
  const releases = [];
  const events = [];
  while (s.tick < 7200 && (s.phase === 'READY' || s.phase === 'RUNNING')) {
    const before = s.tick;
    const grip = s.grip;
    const edges = [];
    if (s.phase === 'READY') {
      edges.push('down');
    } else if (s.motion === 'swing' && s.theta >= target(grip) * Math.PI / 180) {
      edges.push('up');
      releases.push(s.tick);
    } else if (s.motion === 'flight' && s.tick === s.releasedTick + press) {
      edges.push('down');
    }
    for (const { type } of engine.step(s, edges)) events.push([type, s.tick]);
    assert.equal(s.tick, before + 1);
    assert.ok([s.x, s.y].every(Number.isFinite));
    if (s.grip !== grip) catches.push([s.grip, s.tick]);
  }
  return { state: s, catches, releases, events };
}

test('catch the bus on the ordinary route', () => {
  const { state, catches, releases } = play();
  assert.equal(state.phase, 'WON');
  assert.equal(state.tick, 4118);
  assert.equal(catches.length, 31);
  assert.deepEqual(catches[0], [2, 114]);
  assert.deepEqual(catches.at(-1), [32, 3967]);
  assert.deepEqual(releases.slice(0, 2), [58, 174]);
});

test('every scene can be completed from its own checkpoint', () => {
  for (const start of [1, 6, 12, 18, 23, 28]) {
    assert.equal(play(start).state.phase, 'WON', 'start grip ' + start);
  }
});

test('the high branch skips exactly one grip', () => {
  const { state, catches } = play(1, grip => grip === 14 ? 44 : 36);
  assert.equal(state.phase, 'WON');
  assert.equal(state.tick, 4041);
  assert.equal(catches.some(([id]) => id === 15), false);
  assert.deepEqual(catches.find(([id]) => id === 16), [16, 1736]);
});

const only = (id, degrees) => grip => grip === id ? degrees : 36;
const ticks = (events, name) => events.filter(([type]) => type === name).map(([, tick]) => tick);

test('the two-grip course lands on the moving bus', () => {
  const { state } = play(1, () => 36, { layout: mini });
  assert.equal(state.phase, 'WON');
  assert.equal(state.tick, 266);
  assert.ok(Math.abs(state.hitX - 893.57) < .1);
});

test('special crossings happen where the course expects them', () => {
  const { state, events } = play();
  assert.deepEqual(ticks(events, 'gate'), [2262, 2502]);
  assert.deepEqual(ticks(events, 'skip'), [2926, 3273]);
  assert.ok(state.drySocks && state.windowSeat);
  assert.equal(state.bestStreak, 32);
});

test('misses end the run once, for the right reason', () => {
  for (const [target, cause, tick] of [
    [() => 99, 'held', 91], [only(19, 5), 'ribbon', 2249], [only(24, 45), 'splash', 3032], [only(32, 60), 'roof', 4153],
  ]) {
    const { state, events } = play(1, target);
    assert.deepEqual([state.phase, state.cause, state.tick], ['CRASH', cause, tick]);
    assert.equal(ticks(events, 'crash').length, 1);
    assert.deepEqual(engine.step(state, ['up', 'down']), []);
    assert.equal(state.tick, tick);
  }
  const { state } = play(1, () => 36, { press: Infinity });
  assert.deepEqual([state.cause, state.grip], ['missed', 1]);
});

test('missing a strap over the lake ends at the surface', () => {
  for (const [grip, angle] of [[23, 0], [25, 0], [27, -10]]) {
    const { state } = play(23, only(grip, angle), { press: Infinity });
    assert.ok(state.phase === 'CRASH' && state.y < 372, 'grip ' + grip);
  }
  const s = engine.createRun(course, 23);
  while (s.phase === 'READY' || s.phase === 'RUNNING') {
    engine.step(s, s.phase === 'READY' ? ['down'] : s.motion === 'swing' && s.theta >= 0 ? ['up'] : []);
  }
  assert.deepEqual([s.cause, s.wet], ['missed', true]);
});

test('the awning rescues a flat first release once', () => {
  const { state, events, catches } = play(1, only(1, 0));
  assert.deepEqual(ticks(events, 'bounce'), [61]);
  assert.deepEqual(catches[0], [2, 113]);
  assert.ok(state.awningCatch);
});

test('a varied run inside the marked band always finishes', () => {
  let seed = 23;
  for (let run = 0; run < 500; run++) {
    const angles = {};
    const { state } = play(1, grip => {
      if (!(grip in angles)) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        angles[grip] = 26 + 10 * seed / 4294967296;
      }
      return angles[grip];
    });
    assert.equal(state.phase, 'WON', 'run ' + run);
  }
});
