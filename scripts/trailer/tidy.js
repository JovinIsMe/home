// Leave out what only makes sense to someone at the controls: key prompts and
// name tags in the World Tour.
(() => {
  const { prototype } = CanvasRenderingContext2D;
  for (const name of ['fillRect', 'strokeRect', 'fillText']) {
    const draw = prototype[name];
    prototype[name] = function (...values) {
      if (!/^(normal )?650 14px/.test(this.font)) draw.apply(this, values);
    };
  }
})();
