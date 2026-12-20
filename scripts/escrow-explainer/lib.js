/*
 * Pure motion math and tiny DOM helpers.
 * Everything here is a function of its arguments: no clocks, no randomness, no CSS transitions.
 */
(() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;

  /** Same solver browsers use for CSS cubic-bezier(), evaluated in JS so frames stay a function of t. */
  const bezier = (x1, y1, x2, y2) => {
    const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
    return (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (at(x1, x2, mid) < x) lo = mid;
        else hi = mid;
      }
      return at(y1, y2, (lo + hi) / 2);
    };
  };

  const ease = {
    linear: (p) => p,
    out: bezier(0.16, 1, 0.3, 1),
    soft: bezier(0.25, 0.6, 0.4, 1),
    inOut: bezier(0.65, 0, 0.2, 1),
    stack: bezier(0.5, 0, 0.12, 1),
    glide: bezier(0.5, 0.02, 0.18, 1),
    drag: bezier(0.45, 0.05, 0.35, 1),
  };

  /** Eased 0..1 progress of t through [a, b]. Exactly 0 before and exactly 1 after. */
  const seg = (t, a, b, e = ease.out) => e(clamp((t - a) / (b - a)));

  /** Closed-form damped spring from 0 to 1. `z` < 1 overshoots. */
  const spring = (t, t0, w = 18, z = 0.72) => {
    const s = t - t0;
    if (s <= 0) return 0;
    const k = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * s) * (Math.cos(k * s) + ((z * w) / k) * Math.sin(k * s));
  };

  /** Rises over [a, b], holds, then falls over [c, d]. */
  const pulse = (t, [a, b, c, d], e = ease.inOut) => Math.min(seg(t, a, b, e), 1 - seg(t, c, d, e));

  const rgb = (hex) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Expected #RRGGBB, got ${hex}`); // a bad colour would silently keep the last frame's
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  };
  const mix = (a, b, p) => {
    const [x, y] = [rgb(a), rgb(b)];
    return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], p))).join(',')})`;
  };
  const rgba = (hex, a) => `rgba(${rgb(hex).join(',')},${a.toFixed(4)})`;

  const bezierPoint = (p0, c1, c2, p1, u) => {
    const v = 1 - u;
    return [0, 1].map((i) => v ** 3 * p0[i] + 3 * v * v * u * c1[i] + 3 * v * u * u * c2[i] + u ** 3 * p1[i]);
  };

  /** Writes the full pose every call, so no frame can inherit state from the one before it. */
  const pose = (el, { x = 0, y = 0, s = 1, r = 0, o = 1 } = {}) => {
    const n = (v) => +v.toFixed(3);
    const parts = [];
    if (n(x) || n(y)) parts.push(`translate(${n(x)}px,${n(y)}px)`);
    if (n(r)) parts.push(`rotate(${n(r)}deg)`);
    if (s !== 1) parts.push(`scale(${s.toFixed(5)})`);
    el.style.transform = parts.join(' ') || 'none';
    el.style.opacity = clamp(o).toFixed(4);
    el.style.visibility = o <= 0.0005 ? 'hidden' : 'inherit';
  };

  const hms = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  };

  window.Lib = { clamp, lerp, ease, seg, spring, pulse, mix, rgba, bezierPoint, pose, hms };
})();
