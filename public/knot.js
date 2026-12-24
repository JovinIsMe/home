// A trefoil rendered as a stack of circular cross-sections. Under orthographic
// projection each circle becomes an ellipse, so the drawing needs no 3D library.
(() => {
  const canvas = document.getElementById('knot');
  const context = canvas.getContext('2d');
  if (!context) {
    // Fall back to the still picture kept for visitors without JavaScript.
    const still = canvas.nextElementSibling;
    still.outerHTML = still.textContent;
    return;
  }

  const button = document.querySelector('.motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = 2 * Math.PI;
  const tube = 0.75;
  const count = 192;
  const rings = Array.from({ length: count }, (_, i) => {
    const t = i * tau / count;
    const x = Math.sin(t) + 2 * Math.sin(2 * t);
    const y = Math.cos(t) - 2 * Math.cos(2 * t);
    const z = -Math.sin(3 * t);
    // Each section is perpendicular to the tangent of the curve.
    const dx = Math.cos(t) + 4 * Math.cos(2 * t);
    const dy = -Math.sin(t) + 4 * Math.sin(2 * t);
    const dz = -3 * Math.cos(3 * t);
    const length = Math.hypot(dx, dy, dz);
    return { x, y, z, dx: dx / length, dy: dy / length, dz: dz / length };
  });

  rings.forEach((ring, i) => { ring.next = rings[(i + 1) % count]; });

  let angle = 0;
  let twist = 0;
  let tilt = 0;
  let paused = reduced.matches;
  let visible = false;
  let frame;
  let last = 0;
  let drag;

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
    }
    const pitch = .24 + tilt + .22 * Math.sin(angle * 2);
    const yaw = -.19 + .27 * Math.sin(angle * 3);
    const roll = -.38 + angle + twist;
    const a = Math.cos(pitch), b = Math.sin(pitch);
    const c = Math.cos(yaw), d = Math.sin(yaw);
    const e = Math.cos(roll), f = Math.sin(roll);

    // Rotation matrix, applied to both the center and the normal of each ring.
    const xx = c * e, xy = b * d * e - a * f, xz = a * d * e + b * f;
    const yx = c * f, yy = b * d * f + a * e, yz = a * d * f - b * e;
    const zx = -d, zy = c * b, zz = c * a;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const r of rings) {
      r.u = xx * r.x + xy * r.y + xz * r.z;
      r.v = yx * r.x + yy * r.y + yz * r.z;
      r.depth = zx * r.x + zy * r.y + zz * r.z;
      const nx = xx * r.dx + xy * r.dy + xz * r.dz;
      const ny = yx * r.dx + yy * r.dy + yz * r.dz;
      r.normal = zx * r.dx + zy * r.dy + zz * r.dz;
      r.rotation = Math.atan2(ny, nx) + Math.PI / 2;
      left = Math.min(left, r.u);
      right = Math.max(right, r.u);
      top = Math.min(top, r.v);
      bottom = Math.max(bottom, r.v);
    }
    rings.sort((r, s) => (r.depth + r.next.depth) - (s.depth + s.next.depth));
    const compact = height < 320;
    const artHeight = compact ? height - 20 : Math.min(height * .85, height - 52);
    const size = Math.min(width * .9 / (right - left + 2 * tube), artHeight / (bottom - top + 2 * tube));
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    context.translate((width - (left + right) * size) / 2, (height - (top + bottom) * size) / 2);
    // Join the visible half-ellipses to form the surface. Drawing the
    // rear rim of each strip last keeps the lines continuous at crossings.
    const radius = tube * size;
    function rim(r, reverse) {
      context.ellipse(r.u * size, r.v * size, radius, radius * Math.abs(r.normal),
        r.rotation, reverse ? Math.PI : 0, reverse ? 0 : Math.PI, (r.normal < 0) !== reverse);
    }
    context.lineJoin = 'round';
    context.fillStyle = '#10110e';
    for (const r of rings) {
      context.beginPath();
      rim(r, false);
      rim(r.next, true);
      context.closePath();
      context.strokeStyle = '#10110e';
      context.lineWidth = 1.25;
      context.fill();
      context.stroke();
      context.beginPath();
      rim(r.depth < r.next.depth ? r : r.next, false);
      context.strokeStyle = '#e2ff3d';
      context.lineWidth = Math.max(.92, size * .025);
      context.stroke();
    }
    if (button.hidden) {
      canvas.classList.add('rendered');
      button.hidden = false;
    }
  }

  function animate(now) {
    if (!last || now - last >= 1000 / 30 - 1) {
      if (last) angle += Math.min(now - last, 60) * .0001;
      draw();
      last = now;
    }
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !paused && !drag && !document.hidden) frame = requestAnimationFrame(animate);
    button.classList.toggle('paused', paused);
    button.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
  }

  button.addEventListener('click', () => { paused = !paused; sync(); });
  reduced.addEventListener('change', () => { paused = reduced.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  new ResizeObserver(draw).observe(canvas);

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, twist, tilt };
    canvas.setPointerCapture(event.pointerId);
    sync();
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary) return;
    twist = drag.twist + (event.clientX - drag.x) * .012;
    tilt = drag.tilt + (event.clientY - drag.y) * .012;
    draw();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; sync(); });
})();
