// Short synthesized sounds. Silent until the visitor asks, and never essential.
(() => {
  let context = null;
  let output = null;
  let noise = null;
  let enabled = false;
  let beat = 0;
  let timer = 0;

  function start() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    context = new Audio();
    output = context.createGain();
    output.gain.value = .3;
    output.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  function envelope(at, length, volume) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(.001, at + length);
    gain.connect(output);
    return gain;
  }
  function tone(from, to, length, { type = 'triangle', volume = .5, delay = 0 } = {}) {
    const at = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
    oscillator.connect(envelope(at, length, volume));
    oscillator.start(at);
    oscillator.stop(at + length);
  }
  function hiss(frequency, length, { volume = .4, delay = 0, to = frequency } = {}) {
    const at = context.currentTime + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    source.connect(filter).connect(envelope(at, length, volume));
    source.start(at);
    source.stop(at + length);
  }

  const sounds = {
    start() {
      hiss(2600, .05, { volume: .9 });
      hiss(1500, .06, { volume: .9, delay: .07 });
      tone(900, 1500, .12, { volume: .12, delay: .15 });
    },
    release({ good }) {
      hiss(500, .22, { to: 1700, volume: .35 });
      if (good) tone(740, 760, .07, { type: 'square', volume: .12 });
    },
    catch({ streak }) {
      hiss(1900, .05, { volume: .7 });
      tone(320 * 2 ** (Math.min(streak, 12) / 12), 300, .1, { volume: .35 });
    },
    flip() { tone(420, 1100, .22, { volume: .25 }); },
    bounce() { tone(130, 420, .24, { volume: .6 }); },
    skip() {
      hiss(900, .12, { to: 2600, volume: .5 });
      hiss(1100, .12, { to: 2900, volume: .35, delay: .1 });
    },
    scene() {
      tone(660, 660, .1, { volume: .25 });
      tone(990, 990, .16, { volume: .25, delay: .09 });
    },
    crash({ wet }) {
      if (wet) hiss(700, .45, { to: 240, volume: .9 });
      tone(330, 247, .28, { type: 'sawtooth', volume: .16, delay: .1 });
      tone(277, 185, .5, { type: 'sawtooth', volume: .14, delay: .36 });
    },
    win() {
      tone(110, 48, .22, { type: 'sine', volume: .9 });
      [523, 659, 784, 1047].forEach((note, i) => tone(note, note, .22, { volume: .28, delay: .16 + i * .09 }));
      hiss(420, .12, { volume: .25, delay: .85 });
      tone(2100, 2090, .8, { type: 'sine', volume: .16, delay: 2.1 });
    },
  };

  // A light rhythm at 120 BPM. It accompanies the game and never times it.
  function rhythm() {
    if (!context || context.state !== 'running') return;
    if (beat % 2) hiss(6200, .04, { volume: .13 });
    else tone(120, 52, .12, { type: 'sine', volume: .4 });
    if (beat % 4 === 2) tone(1320, 1318, .22, { type: 'sine', volume: .07 });
    beat++;
  }
  function settle() {
    clearInterval(timer);
    timer = 0;
  }

  // Failing to make a sound must never interrupt the game.
  const quietly = action => (...values) => {
    try { return action(...values); } catch {}
  };

  window.WaitForMe.audio = {
    unlock: quietly(on => {
      enabled = on;
      if (!on) {
        settle();
        context?.suspend().catch(() => {});
        return;
      }
      if (!context) start();
      // Only a moving run starts the rhythm, through resume().
      context?.resume().catch(() => {});
    }),
    play: quietly((name, detail = {}) => {
      if (enabled && context && Object.hasOwn(sounds, name)) sounds[name](detail);
    }),
    suspend: quietly(() => {
      settle();
      context?.suspend().catch(() => {});
    }),
    resume: quietly(() => {
      if (!enabled) return;
      context?.resume().catch(() => {});
      if (context && !timer) timer = setInterval(quietly(rhythm), 250);
    }),
    settle: quietly(settle),
  };
})();
