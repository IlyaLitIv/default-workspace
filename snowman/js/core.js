/* Core helpers: math, seeded random, colour mixing. */
(function () {
  'use strict';
  const S = (window.Snowman = window.Snowman || {});
  const TAU = Math.PI * 2;
  S.TAU = TAU;

  S.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  S.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  S.invLerp = function (a, b, v) {
    if (a === b) return 0;
    return S.clamp((v - a) / (b - a), 0, 1);
  };

  S.smoothstep = function (t) {
    t = S.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };

  S.easeOutCubic = function (t) {
    t = 1 - S.clamp(t, 0, 1);
    return 1 - t * t * t;
  };

  S.easeInCubic = function (t) {
    t = S.clamp(t, 0, 1);
    return t * t * t;
  };

  S.easeInOutCubic = function (t) {
    t = S.clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  S.easeOutQuad = function (t) {
    t = S.clamp(t, 0, 1);
    return 1 - (1 - t) * (1 - t);
  };

  S.easeOutBack = function (t) {
    t = S.clamp(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  /* Mulberry32 seeded PRNG. */
  S.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  S.randRange = function (rng, lo, hi) {
    return lo + (hi - lo) * rng();
  };

  S.hashString = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  /* ---------- Colour utilities ---------- */

  S.hexToRgb = function (hex) {
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  S.toRgba = function (rgb, alpha) {
    if (alpha === undefined) alpha = 1;
    return 'rgba(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ',' + alpha + ')';
  };

  /* Multiply colour brightness while keeping rgb array shape. */
  S.shadeRgb = function (rgb, factor, alpha) {
    if (alpha === undefined) alpha = 1;
    const f = factor;
    return 'rgba(' + Math.round(S.clamp(rgb[0] * f, 0, 255)) + ',' + Math.round(S.clamp(rgb[1] * f, 0, 255)) + ',' + Math.round(S.clamp(rgb[2] * f, 0, 255)) + ',' + alpha + ')';
  };

  /* A small deterministic wobble built from sines, used by scenery. */
  S.noise1 = function (x, seed) {
    const s = (seed || 1) * 0.137;
    return (
      Math.sin(x * 0.91 + s * 12.9) * 0.5 +
      Math.sin(x * 1.73 + s * 31.7) * 0.3 +
      Math.sin(x * 3.11 + s * 7.3) * 0.2
    );
  };
})();
