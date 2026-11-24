/* The tank: its level sits on a spring, its surface on a small 1D wave equation.
   Moving the level sets the surface swinging; it always settles flat, so the reading stays exact.
   Everything above the budget line is coral. One shared frame loop, which stops when all tanks rest. */
const tank = (() => {
  const live = new Set();
  let raf = 0, last = 0, uid = 0;
  const frame = (t) => {
    const dt = clamp((t - last) / 1000, 0.004, 0.032);
    last = t;
    for (const k of live) if (!k.el.isConnected || !k.step(dt)) live.delete(k);
    raf = live.size ? requestAnimationFrame(frame) : 0;
  };
  const wake = (k) => {
    live.add(k);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };

  /* level: 1 = budget fully spent. max: level at the top edge. line: budget mark, null for no coral. */
  return function make(el, { level = 0, from = 0, max = 1.3, line = 1, delay = 0 } = {}) {
    const N = 22, id = 'tk' + (++uid);
    el.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" preserveAspectRatio="none"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="1"><stop class="a" style="stop-color:var(--alert)"/><stop class="b" style="stop-color:var(--data)"/></linearGradient></defs><path fill="url(#${id})"/></svg>`);
    const svg = el.firstElementChild, path = $('path', svg), grad = $('linearGradient', svg);
    const h = new Float32Array(N), v = new Float32Array(N);
    let W = 1, H = 1, x = from, vel = 0, target = level, hold = 0;

    const paint = () => {
      const y0 = H - x / max * H, dx = W / (N - 1), dry = x <= 0.0005;
      const y = (i) => (dry ? H + 2 : y0 + h[i]);
      let d = `M0 ${H + 2}L0 ${y(0).toFixed(2)}`;
      for (let i = 0; i < N - 1; i++) d += `Q${(i * dx).toFixed(2)} ${y(i).toFixed(2)} ${((i + 0.5) * dx).toFixed(2)} ${((y(i) + y(i + 1)) / 2).toFixed(2)}`;
      path.setAttribute('d', `${d}L${W} ${y(N - 1).toFixed(2)}L${W} ${H + 2}Z`);
    };
    const rest = () => { x = target; vel = 0; h.fill(0); v.fill(0); paint(); };
    const k = {
      el,
      step(dt) {
        if (hold > 0) { hold -= dt * 1000; return true; }
        vel += (-70 * (x - target) - 12.5 * vel) * dt;
        x += vel * dt;
        const push = clamp(vel * H / max, -420, 420), q = dt / 2;
        for (let s = 0; s < 2; s++) {
          for (let i = 0; i < N; i++) {
            const l = h[Math.max(0, i - 1)], r = h[Math.min(N - 1, i + 1)], p = i / (N - 1);
            const a = 1500 * (l + r - 2 * h[i]) - 26 * h[i] - 4.6 * v[i] + push * (Math.cos(Math.PI * p) * 1.1 + Math.cos(2 * Math.PI * p) * 0.8);
            v[i] += a * q;
          }
          for (let i = 0; i < N; i++) h[i] = clamp(h[i] + v[i] * q, -16, 16);
        }
        let e = Math.abs(x - target) * 400 + Math.abs(vel) * 60;
        for (let i = 0; i < N; i++) e += Math.abs(h[i]) * 0.6 + Math.abs(v[i]) * 0.02;
        if (e < 0.9) { rest(); return false; }
        paint();
        return true;
      },
    };
    const size = () => {
      W = el.clientWidth || 1;
      H = el.clientHeight || 1;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      grad.setAttribute('y2', H);
      const f = line == null ? 0 : 1 - (line + 0.0005) / max;
      $('.a', grad).setAttribute('offset', f);
      $('.b', grad).setAttribute('offset', f);
      if (line == null) $('.a', grad).style.stopColor = 'var(--data)';
      paint();
    };
    new ResizeObserver(size).observe(el);
    size();
    const set = (l, d = 0) => {
      target = Math.max(0, l);
      if (reduced() || document.hidden) return rest();
      hold = d;
      wake(k);
    };
    /* the pointer brushes the surface */
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || reduced()) return;
      const r = el.getBoundingClientRect(), i = Math.round((e.clientX - r.left) / r.width * (N - 1));
      const f = clamp(e.movementX * 5 + e.movementY * 4, -60, 60);
      for (let j = -2; j <= 2; j++) if (v[i + j] !== undefined) v[i + j] += f * (1 - Math.abs(j) / 3);
      wake(k);
    });
    if (from === level || reduced() || document.hidden) rest(); else set(level, delay);
    return { set };
  };
})();
