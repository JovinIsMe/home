// Grips are numbered from 1. Each pair is [distance to the next grip, its height].
(() => {
  const scenes = [
    { name: 'Clock Out', start: 1, pairs: [[350, 128], [356, 140], [364, 128], [368, 128], [374, 128]] },
    { name: 'The Workout', start: 6, pairs: [[344, 145], [382, 128], [354, 150], [390, 127], [346, 142], [376, 128]] },
    { name: 'The Forest', start: 12, pairs: [[366, 124], [360, 146], [382, 121], [350, 138], [390, 128], [362, 128]] },
    { name: 'The Gateway', start: 18, pairs: [[366, 132], [376, 126], [362, 135], [370, 130], [370, 128]] },
    { name: 'The Lake', start: 23, pairs: [[362, 128], [640, 150], [368, 128], [640, 150], [360, 128]] },
    { name: 'The Mountains', start: 28, pairs: [[370, 108], [384, 132], [352, 116], [372, 128]] },
  ];

  const grips = [{ id: 1, x: 200, y: 128 }];
  for (const [gap, y] of scenes.flatMap(scene => scene.pairs)) {
    grips.push({ id: grips.length + 1, x: grips.at(-1).x + gap, y });
  }
  const middle = id => (grips[id - 1].x + grips[id].x) / 2;

  // Special crossings are keyed by the grip the player launches from.
  const course = {
    version: 1,
    grips,
    scenes: scenes.map(({ name, start }) => ({ name, start })),
    awning: 1,
    wind: { 13: 75, 16: -70 },
    gates: [19, 21],
    water: [24, 26],
    // Open water runs between the scene changes on either side of the lake.
    lake: [middle(22), middle(27)],
    shortcut: { from: 14, to: 16 },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = course;
  else (window.WaitForMe ??= {}).course = course;
})();
