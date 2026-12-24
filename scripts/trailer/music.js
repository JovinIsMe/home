// The soundtrack, written for this trailer and played by the browser itself.
// 120 beats a minute, so a beat is half a second and a bar is two.
(() => {
  const RATE = 48000;
  const BEAT = .5;
  const hz = note => 440 * 2 ** ((note - 69) / 12);

  /** `events` holds what happens in the bus game, so catches ring in tune. */
  async function score(seconds, events) {
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    const at = (bar, beat = 0) => (bar * 4 + beat) * BEAT;

    // Mixer: everything meets in `mix`, and the kick makes room for itself.
    const master = ctx.createDynamicsCompressor();
    Object.assign(master.threshold, { value: -14 });
    master.ratio.value = 4;
    master.attack.value = .004;
    master.release.value = .16;
    const mix = ctx.createGain();
    mix.gain.value = .82;
    mix.connect(master).connect(ctx.destination);
    const duck = ctx.createGain();
    duck.connect(mix);
    const echo = ctx.createDelay(1);
    echo.delayTime.value = BEAT * .75;
    const again = ctx.createGain();
    again.gain.value = .34;
    const dark = ctx.createBiquadFilter();
    dark.frequency.value = 2600;
    echo.connect(dark).connect(again).connect(echo);
    again.connect(duck);
    const hall = ctx.createConvolver();
    const room = ctx.createBuffer(2, RATE * 2.4, RATE);
    const noise = ctx.createBuffer(1, RATE * 4, RATE);
    let seed = 7;
    const random = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
    for (let c = 0; c < 2; c++) {
      const data = room.getChannelData(c);
      for (let i = 0; i < data.length; i++) data[i] = random() * (1 - i / data.length) ** 3.2;
    }
    const hiss = noise.getChannelData(0);
    for (let i = 0; i < hiss.length; i++) hiss[i] = random();
    hall.buffer = room;
    const wet = ctx.createGain();
    wet.gain.value = .5;
    hall.connect(wet).connect(mix);

    function out(level, { bus = duck, pan = 0, space = 0, repeat = 0 } = {}) {
      const gain = ctx.createGain();
      gain.gain.value = level;
      const place = ctx.createStereoPanner();
      place.pan.value = pan;
      gain.connect(place).connect(bus);
      for (const [amount, send] of [[space, hall], [repeat, echo]]) {
        if (!amount) continue;
        const tap = ctx.createGain();
        tap.gain.value = amount;
        place.connect(tap).connect(send);
      }
      return gain;
    }
    function envelope(time, attack, hold, release, peak = 1) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(peak, time + attack);
      gain.gain.setValueAtTime(peak, time + attack + hold);
      gain.gain.exponentialRampToValueAtTime(.0008, time + attack + hold + release);
      return gain;
    }
    function tone(type, note, time, length, target, { detune = 0, slide = null, wobble = 0 } = {}) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(hz(note), time);
      if (slide !== null) osc.frequency.exponentialRampToValueAtTime(hz(slide), time + length);
      osc.detune.value = detune;
      if (wobble) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = 5.6;
        depth.gain.setValueAtTime(0, time);
        depth.gain.linearRampToValueAtTime(wobble, time + .35);
        lfo.connect(depth).connect(osc.detune);
        lfo.start(time);
        lfo.stop(time + length + .3);
      }
      osc.connect(target);
      osc.start(time);
      osc.stop(time + length + .3);
    }
    function burst(time, length, target, { type = 'bandpass', from = 2000, to = from, q = 1 } = {}) {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      source.buffer = noise;
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, time);
      filter.frequency.exponentialRampToValueAtTime(to, time + length);
      source.connect(filter).connect(target);
      source.start(time, (time * 1.37) % 2, length + .1);
    }

    // Instruments

    function kick(time, level = .95) {
      const env = envelope(time, .002, .05, .26);
      env.connect(out(level, { bus: mix }));
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(165, time);
      osc.frequency.exponentialRampToValueAtTime(47, time + .11);
      osc.connect(env);
      osc.start(time);
      osc.stop(time + .4);
      const click = envelope(time, .001, .002, .018);
      click.connect(out(level * .35, { bus: mix }));
      burst(time, .03, click, { type: 'highpass', from: 2500 });
      duck.gain.setTargetAtTime(.5, time, .006);
      duck.gain.setTargetAtTime(1, time + .07, .075);
    }
    function clap(time, level = .5) {
      const sound = out(level, { bus: mix, space: .22 });
      for (const [late, length, peak] of [[0, .012, .7], [.013, .012, .7], [.027, .17, 1]]) {
        const env = envelope(time + late, .001, .004, length, peak);
        env.connect(sound);
        burst(time + late, length, env, { from: 1750, q: .8 });
      }
    }
    function hat(time, level = .16, open = false) {
      const env = envelope(time, .001, .004, open ? .17 : .04);
      env.connect(out(level, { bus: mix, pan: .22 }));
      burst(time, open ? .22 : .06, env, { type: 'highpass', from: 7600 });
    }
    function shaker(time, level) {
      const env = envelope(time, .012, .004, .045);
      env.connect(out(level, { bus: mix, pan: -.3 }));
      burst(time, .08, env, { from: 5200, q: .7 });
    }
    function tick(time, high) {
      const env = envelope(time, .001, .006, .05);
      env.connect(out(.5, { bus: mix, space: .12 }));
      tone('sine', high ? 91 : 86, time, .06, env);
      tone('triangle', high ? 103 : 98, time, .02, env);
    }
    function crash(time, level = .3) {
      const env = envelope(time, .002, .06, 1.7);
      env.connect(out(level, { bus: mix, space: .3 }));
      burst(time, 1.8, env, { type: 'highpass', from: 4200 });
    }
    function boom(time, level = .9) {
      const env = envelope(time, .003, .12, 1.3);
      env.connect(out(level, { bus: mix, space: .25 }));
      tone('sine', 41, time, 1.3, env, { slide: 25 });
      const thud = envelope(time, .002, .03, .3);
      thud.connect(out(level * .5, { bus: mix, space: .4 }));
      burst(time, .35, thud, { type: 'lowpass', from: 900, to: 120 });
    }
    function whoosh(time, length = .35, level = .3) {
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0008, time - length);
      env.gain.exponentialRampToValueAtTime(1, time - .02);
      env.gain.exponentialRampToValueAtTime(.0008, time + .1);
      env.connect(out(level, { bus: mix, space: .15 }));
      burst(time - length, length + .1, env, { from: 500, to: 6200, q: 1.1 });
    }
    function riser(time, length, level = .3) {
      const env = ctx.createGain();
      env.gain.setValueAtTime(.0008, time);
      env.gain.exponentialRampToValueAtTime(1, time + length - .02);
      env.gain.linearRampToValueAtTime(0, time + length);
      env.connect(out(level, { bus: mix, space: .3 }));
      burst(time, length, env, { from: 300, to: 8000, q: 1.6 });
      tone('sawtooth', 48, time, length, env, { slide: 72 });
    }
    function bass(note, time, length, level = .5) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 5;
      filter.frequency.setValueAtTime(1100, time);
      filter.frequency.exponentialRampToValueAtTime(230, time + Math.min(.22, length));
      const env = envelope(time, .004, length * .6, .07);
      filter.connect(env).connect(out(level));
      tone('sawtooth', note, time, length, filter);
      tone('square', note - 12, time, length, filter);
      const low = envelope(time, .004, length * .6, .08);
      low.connect(out(level * .9));
      tone('sine', note - 12, time, length, low);
    }
    /** Wooden bars, for anything bouncy. */
    function mallet(note, time, level = .3, options = {}) {
      const env = envelope(time, .002, .004, .42);
      env.connect(out(level, { space: .2, repeat: .22, ...options }));
      tone('sine', note, time, .45, env);
      const knock = envelope(time, .001, .002, .06, .5);
      knock.connect(out(level, options));
      tone('sine', note + 24, time, .08, knock);
      const glow = envelope(time, .002, .01, .2, .25);
      glow.connect(out(level, options));
      tone('triangle', note + 12, time, .24, glow);
    }
    function chip(note, time, length, level = .17, options = {}) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 4300;
      const env = envelope(time, .004, length * .62, .07);
      filter.connect(env).connect(out(level, { space: .1, repeat: .2, ...options }));
      tone('square', note, time, length, filter, { wobble: length > .4 ? 14 : 0 });
      tone('square', note, time, length, filter, { detune: 9 });
    }
    function lead(note, time, length, level = .2) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(5200, time);
      filter.frequency.exponentialRampToValueAtTime(2400, time + length);
      const env = envelope(time, .012, length * .72, .13);
      filter.connect(env).connect(out(level, { space: .26, repeat: .22 }));
      for (const [type, detune, up] of [['sawtooth', -7, 0], ['sawtooth', 7, 0], ['square', 0, -12]]) tone(type, note + up, time, length, filter, { detune, wobble: length > .4 ? 12 : 0 });
    }
    function chord(notes, time, length, level = .1, { bright = 2200, soft = false } = {}) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(soft ? bright * .4 : bright, time);
      filter.frequency.linearRampToValueAtTime(soft ? bright : bright * .5, time + length);
      const env = envelope(time, soft ? .3 : .006, Math.max(.02, length - (soft ? .5 : .1)), soft ? .5 : .12);
      filter.connect(env).connect(out(level, { space: .35 }));
      for (const note of notes) for (const detune of [-9, 9]) tone('sawtooth', note, time, length + .3, filter, { detune });
    }
    function horn(time, length) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1900;
      const env = envelope(time, .012, length, .06);
      filter.connect(env).connect(out(.3, { bus: mix, space: .18 }));
      for (const note of [65, 69]) { tone('sawtooth', note, time, length, filter); tone('square', note, time, length, filter, { detune: 6 }); }
    }

    // Harmony: the root, then the chord above it.
    const chords = {
      Am: [45, [57, 60, 64, 67]], F: [41, [57, 60, 65, 69]], C: [48, [55, 60, 64, 67]], G: [43, [55, 59, 62, 67]],
    };
    const line = (bar, notes, play) => { for (const [beat, note, length = .5] of notes) play(note, at(bar, beat), length * BEAT * .96); };
    function drums(bar, { clapping = true, sixteenths = false, level = 1 } = {}) {
      for (let beat = 0; beat < 4; beat++) {
        kick(at(bar, beat), .95 * level);
        if (clapping && beat % 2) clap(at(bar, beat), .5 * level);
        hat(at(bar, beat + .5), .17 * level, true);
        for (const late of sixteenths ? [0, .25, .5, .75] : [0]) shaker(at(bar, beat + late), .1 * level);
      }
    }
    const fill = (bar, from) => { for (let beat = from; beat < 4; beat += .25) clap(at(bar, beat), .18 + (beat - from) / (4 - from) * .34); };

    // 0-2 s. A clock, and nothing much happening.
    for (let beat = 0; beat < 4; beat++) tick(at(0, beat), beat % 2 === 0);
    {
      const env = envelope(at(0, 2), .03, .42, .3);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, at(0, 2));
      filter.frequency.exponentialRampToValueAtTime(260, at(0, 3.4));
      filter.connect(env).connect(out(.34, { bus: mix, space: .15 }));
      tone('sawtooth', 57, at(0, 2), .75, filter, { slide: 53.4, wobble: 30 });
    }
    whoosh(at(1), .4, .34);

    // 2-8 s. The website: a strut in A minor.
    boom(at(1), .8);
    crash(at(1), .26);
    const strut = [[0, 0, .75], [.75, 0, .25], [1.5, 7, .5], [2, 0, .5], [2.75, 12, .25], [3, 10, .5], [3.5, 7, .5]];
    ['Am', 'F', 'G'].forEach((name, i) => {
      const [root, notes] = chords[name];
      drums(1 + i);
      line(1 + i, strut.map(([beat, up, length]) => [beat, root + (up === 10 && name !== 'Am' ? 9 : up), length]), (note, time, length) => bass(note, time, length));
      for (const beat of [.5, 1.5, 2.5, 3.5]) chord(notes, at(1 + i, beat), .13, .085, { bright: 2600 });
      line(1 + i, [[0, notes[3] + 12], [.75, notes[2] + 12], [1.5, notes[1] + 12], [2.25, notes[2] + 12], [3, notes[3] + 12]], (note, time) => mallet(note, time, .26));
    });

    // 8-10 s. Everyone stops. A horn, and a missed bus.
    boom(at(4), .5);
    mallet(69, at(4, 0), .3, { pan: -.2 });
    mallet(64, at(4, .5), .26, { pan: .2 });
    horn(at(4, 2), .1);
    horn(at(4, 2.5), .34);
    fill(4, 3);
    whoosh(at(5), .4, .36);

    // 10-21 s. Wait for Me!
    crash(at(5), .3);
    boom(at(5), .55);
    const tunes = {
      Am: [[0, 69], [.5, 72], [.75, 74], [1, 76, .5], [1.5, 74], [2, 72], [2.5, 69], [3, 67], [3.5, 69]],
      F: [[0, 69], [.5, 72], [1, 77, .5], [1.5, 76], [2, 72], [2.75, 74, .25], [3, 72], [3.5, 69]],
      C: [[0, 67], [.5, 72], [1, 76], [1.5, 79], [2, 76], [2.5, 74], [3, 72], [3.5, 74]],
      G: [[0, 71], [.5, 74], [1, 79, 1], [2, 74], [2.5, 71], [3, 74], [3.5, 76]],
    };
    ['Am', 'F', 'C', 'G', 'Am'].forEach((name, i) => {
      const bar = 5 + i;
      const [root, notes] = chords[name];
      drums(bar, { sixteenths: true });
      for (let beat = 0; beat < 4; beat += .5) bass(root + (beat % 1 ? 12 : 0), at(bar, beat), BEAT * .42, .46);
      line(bar, tunes[name], (note, time, length) => chip(note, time, Math.max(.12, length), .15));
      for (const beat of [1, 3]) chord(notes, at(bar, beat), .16, .075);
    });
    // The leap for the roof: the drums drop away as he lets go.
    kick(at(10));
    kick(at(10, 1));
    chord(chords.F[1], at(10), 1, .1, { soft: true, bright: 3200 });
    riser(at(10), BEAT * 2, .24);
    for (let beat = 0; beat < 2; beat += .25) chip(69 + [0, 3, 5, 7, 8, 10, 12, 15][beat * 4], at(10, beat), .1, .13);
    // Caught.
    boom(at(10, 2), .85);
    crash(at(10, 2), .3);
    chord([60, 64, 67, 72, 76], at(10, 2), .5, .13, { bright: 3600 });
    horn(at(10, 3), .09);
    for (const { time, type } of events) {
      if (type === 'catch') mallet([81, 84, 88, 91][Math.round(time * 2) % 4], time, .2, { pan: .15 });
      if (type === 'flip') whoosh(time + .2, .22, .16);
    }

    // 22-24 s. On the bus. Just the engine, and a bell.
    {
      const env = envelope(at(11) - .3, .3, 1.5, .5);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      filter.connect(env).connect(out(.3, { bus: mix }));
      tone('sawtooth', 31, at(11) - .3, 2.2, filter, { wobble: 40 });
      tone('sawtooth', 31, at(11) - .3, 2.2, filter, { detune: 24 });
    }
    chord([60, 64, 67, 71], at(11), 1.7, .06, { soft: true, bright: 1500 });
    mallet(88, at(11, 1), .3, { space: .5 });
    mallet(84, at(11, 1.5), .26, { space: .5 });
    riser(at(11, 2), BEAT * 2, .3);

    // 24-42 s. The World Tour, in C major at last.
    boom(at(12), 1);
    crash(at(12), .34);
    const song = [
      ['C', [[0, 67], [.5, 72], [1, 76, 1], [2, 74], [2.5, 72], [3, 74, 1]]],
      ['G', [[0, 71], [.5, 74], [1, 79, 1], [2, 77], [2.5, 76], [3, 74, 1]]],
      ['Am', [[0, 72], [.5, 76], [1, 81, 1], [2, 79], [2.5, 76], [3, 79, 1]]],
      ['F', [[0, 77], [.5, 76], [1, 74], [1.5, 72], [2, 74, 1], [3, 67, 1]]],
      ['C', [[0, 79, 1], [1, 76], [1.5, 79], [2, 84, 1.5], [3.5, 83]]],
      ['G', [[0, 83], [.5, 81], [1, 79, 1], [2, 74, 1], [3, 79, 1]]],
    ];
    const ripple = (bar, name, level) => {
      const notes = chords[name][1];
      for (let i = 0; i < 16; i++) mallet(notes[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + (i % 8 > 4 ? 24 : 12), at(bar, i / 4), level * (i % 4 ? .7 : 1), { pan: i % 2 ? .4 : -.4 });
    };
    song.forEach(([name, tune], i) => {
      const bar = 12 + i;
      const [root, notes] = chords[name];
      drums(bar, { sixteenths: true, clapping: i > 0 });
      for (let beat = 0; beat < 4; beat += .5) bass(root + (beat % 1 ? 12 : 0), at(bar, beat), BEAT * .42, .44);
      chord(notes, at(bar), 1.95, .055, { soft: true, bright: 3000 });
      for (const beat of [.75, 1.5, 2.75, 3.5]) chord(notes, at(bar, beat), .12, .07, { bright: 3400 });
      line(bar, tune, (note, time, length) => lead(note, time, length, .16));
      ripple(bar, name, .1);
    });
    // After dark: the drums thin out, and the bells carry it.
    ['Am', 'F'].forEach((name, i) => {
      const bar = 18 + i;
      const [root, notes] = chords[name];
      ripple(bar, name, .2);
      chord(notes, at(bar), 1.95, .08, { soft: true, bright: 1300 });
      bass(root, at(bar), .9, .4);
      bass(root, at(bar, 2.5), .5, .34);
      for (const beat of [0, 2.5]) kick(at(bar, beat), .7);
      if (i) for (const beat of [2, 2.5, 3, 3.5]) hat(at(bar, beat), .12);
      line(bar, i ? [[0, 77, 1.5], [1.5, 72], [2, 81, 1]] : [[0, 76, 1.5], [1.5, 72], [2, 69, 2]], (note, time, length) => lead(note, time, length, .1));
    });
    // Meeting the locals, one to a beat.
    whoosh(at(19, 2), .3, .26);
    {
      const [root, notes] = chords.G;
      for (const beat of [2, 3]) { kick(at(19, beat)); clap(at(19, beat + .5), .3); }
      drums(20, { sixteenths: true });
      for (let beat = 0; beat < 4; beat += .5) bass(root + (beat % 1 ? 12 : 0), at(20, beat), BEAT * .42, .44);
      for (let beat = 0; beat < 4; beat++) chord(notes.map(note => note + (beat > 1 ? 12 : 0)), at(20, beat), .3, .1, { bright: 3600 });
      line(20, [[0, 79], [.5, 83], [1, 86], [1.5, 83], [2, 86], [2.5, 88], [3, 91, 1]], (note, time, length) => lead(note, time, length, .15));
      ripple(20, 'G', .1);
      fill(20, 3);
      riser(at(20, 2), BEAT * 2, .22);
    }

    // 42-48 s. Home.
    boom(at(21), 1);
    crash(at(21), .34);
    drums(21, { sixteenths: true });
    {
      const [root, notes] = chords.C;
      for (let beat = 0; beat < 4; beat += .5) bass(root + (beat % 1 ? 12 : 0), at(21, beat), BEAT * .42, .44);
      chord([...notes, 72], at(21), 1.95, .07, { soft: true, bright: 3600 });
      line(21, [[0, 84, 1], [1, 79], [1.5, 76], [2, 79, 1], [3, 84, 1]], (note, time, length) => lead(note, time, length, .17));
      ripple(21, 'C', .11);
    }
    for (const [name, beat] of [['F', 0], ['G', 2]]) {
      const [root, notes] = chords[name];
      kick(at(22, beat));
      kick(at(22, beat + 1));
      clap(at(22, beat + 1), .5);
      bass(root, at(22, beat), .85, .48);
      chord([...notes, notes[0] + 12], at(22, beat), .95, .11, { bright: 3400 });
    }
    line(22, [[0, 81, 1], [1, 84, 1], [2, 83], [2.5, 79], [3, 86, 1]], (note, time, length) => lead(note, time, length, .16));
    fill(22, 3);
    whoosh(at(23), .4, .3);
    boom(at(23), 1);
    crash(at(23), .36);
    bass(36, at(23), 1, .5);
    chord([60, 64, 67, 72, 76, 79], at(23), 1.4, .13, { bright: 3800 });
    [84, 88, 91, 96].forEach((note, i) => mallet(note, at(23, i * .25), .26, { space: .5, pan: i % 2 ? .3 : -.3 }));
    horn(at(23, 1.5), .08);

    return ctx.startRendering();
  }

  /** A 16-bit stereo WAV, as loud as it can be without clipping. */
  function wav(audio) {
    const [left, right] = [audio.getChannelData(0), audio.getChannelData(1)];
    const count = audio.length;
    let peak = 0;
    for (let i = 0; i < count; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    const gain = .89 / peak;
    const view = new DataView(new ArrayBuffer(44 + count * 4));
    const text = (at, value) => [...value].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + count * 4, true);
    text(8, 'WAVEfmt ');
    [[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, RATE, 4], [28, RATE * 4, 4], [32, 4, 2], [34, 16, 2]].forEach(([at, value, size]) => size === 4 ? view.setUint32(at, value, true) : view.setUint16(at, value, true));
    text(36, 'data');
    view.setUint32(40, count * 4, true);
    for (let i = 0; i < count; i++) {
      // Fade out over the last second.
      const fade = gain * 32767 * Math.min(1, (count - i) / RATE);
      view.setInt16(44 + i * 4, left[i] * fade, true);
      view.setInt16(46 + i * 4, right[i] * fade, true);
    }
    return new Blob([view], { type: 'audio/wav' });
  }

  window.Music = { score, wav };
})();
