/* Snowballs: lumpy hand-made silhouettes, matte snow shading, sparkling flecks.
   The same object is used while rolling and when planted in the snowman. */
(function () {
  'use strict';
  const S = window.Snowman;
  const TAU = S.TAU;

  function rgba(c, a) {
    if (a === undefined) a = 1;
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }

  function Snowball(stage, x, y, r, seed) {
    S._ballSeq = (S._ballSeq || 0) + 1;
    this.uid = S._ballSeq;
    this.stage = stage;
    this.x = x;
    this.y = y;
    this.r = r;
    this.seed = seed >>> 0;
    this.rot = (S.rng(seed + 11)() - 0.5) * 0.6;
    this.vx = 0;
    this.vy = 0;
    this.ready = false;
    this.readyTime = 0;
    this.settled = false;
    this.bounceT = 0;
    this.bounceActive = false;
    this.install = null;
    this.bornT = 0;
    this.harmonics = [];
    this.flecks = [];

    const rng = S.rng(this.seed || 7);
    const defs = [
      [2, 0.021], [3, 0.017], [4, 0.012], [5, 0.009],
      [6, 0.0065], [7, 0.0048], [8, 0.0036], [9, 0.0028]
    ];
    for (const d of defs) {
      this.harmonics.push({
        k: d[0],
        amp: d[1] * (0.55 + rng() * 0.85),
        phase: rng() * TAU
      });
    }

    // A bigger, low-frequency "hand pressed" dent adds character.
    const lumpCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < lumpCount; i++) {
      this.harmonics.push({
        k: 1,
        amp: 0.006 + rng() * 0.006,
        phase: rng() * TAU,
        axis: true
      });
    }

    // Surface flecks in the ball's local unit disc.
    const fleckCount = 58;
    for (let i = 0; i < fleckCount; i++) {
      const kindRoll = rng();
      const type = kindRoll < 0.44 ? 'speck' : kindRoll < 0.64 ? 'clump' : kindRoll < 0.82 ? 'dimple' : 'glint';
      const rr = Math.sqrt(rng()) * 0.9;
      const ang = rng() * TAU;
      this.flecks.push({
        ux: Math.cos(ang) * rr,
        uy: Math.sin(ang) * rr,
        type: type,
        size: type === 'dimple' ? 0.035 + rng() * 0.055 : type === 'glint' ? 0.014 + rng() * 0.022 : 0.006 + rng() * 0.017,
        alpha: 0.22 + rng() * 0.45,
        angle: rng() * TAU,
        stretch: 1.15 + rng() * 0.6,
        phase: rng() * TAU,
        speed: 1.4 + rng() * 1.6
      });
    }
  }

  /* Deformation factor for a local angle. */
  Snowball.prototype.deform = function (theta) {
    let d = 1;
    for (let i = 0; i < this.harmonics.length; i++) {
      const h = this.harmonics[i];
      if (h.axis) {
        d += h.amp * Math.cos(theta + h.phase);
      } else {
        d += h.amp * Math.cos(h.k * theta + h.phase);
      }
    }
    return d;
  };

  Snowball.prototype.path = function (x, y, r, rot, flattenLimit) {
    const N = 96;
    const path = new Path2D();
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (let i = 0; i <= N; i++) {
      const theta = (i / N) * TAU;
      const rr = r * this.deform(theta);
      const lx = Math.cos(theta) * rr;
      const ly = Math.sin(theta) * rr;
      let wx = x + lx * cr - ly * sr;
      let wy = y + lx * sr + ly * cr;
      if (flattenLimit !== null && flattenLimit !== undefined && wy > flattenLimit) {
        wy = flattenLimit;
      }
      if (i === 0) path.moveTo(wx, wy);
      else path.lineTo(wx, wy);
    }
    path.closePath();
    return path;
  };

  Snowball.prototype.hitTest = function (px, py, pad) {
    const dx = px - this.x;
    const dy = py - this.y;
    return dx * dx + dy * dy <= Math.pow(this.r + (pad || 0), 2);
  };

  /* ---------------- Drawing ---------------- */

  function drawBall(ctx, ball, pal, opts) {
    opts = opts || {};
    const x = ball.x;
    const y = ball.y;
    const r = ball.r;
    const rot = ball.rot;
    const time = opts.time || 0;
    const mix = opts.mix || 0;
    const s = opts.S || 1;

    // Soft contact shadows beneath the shape.
    if (opts.groundShadow) {
      S.Scene.softEllipse(ctx, x + r * 0.05, y + r * 0.9, r * 1.2, r * 0.27, pal.ballShadow, 0.46);
      S.Scene.softEllipse(ctx, x, y + r * 0.92, r * 0.86, r * 0.13, pal.ballShadow, 0.34);
    }
    if (opts.ao) {
      S.Scene.softEllipse(ctx, x + r * 0.04, y + r * 0.8, r * 0.82, r * 0.3, pal.ballShadow, 0.3);
    }

    // Slight elastic squash while settling after a landing.
    let sx = 1;
    let sy = 1;
    let wobble = 0;
    if (opts.squash && ball.bounceActive) {
      const t = ball.bounceT;
      const env = Math.exp(-t * 7.2);
      sy = 1 - 0.135 * env * Math.cos(t * 23);
      sx = 1 + 0.085 * env * Math.cos(t * 23);
      wobble = 2.2 * env * Math.sin(t * 17) * s;
    }

    const flattenLimit = opts.flatten !== false ? y + r * 0.935 : null;

    ctx.save();
    if (opts.squash) {
      // Squash around the contact point at the bottom of the ball.
      ctx.translate(x + wobble, y + r * 0.62);
      ctx.scale(sx, sy);
      ctx.translate(-x, -(y + r * 0.62));
    }

    const path = ball.path(x, y, r, rot, flattenLimit);

    ctx.save();
    ctx.clip(path);

    // 1. Main snow volume.
    const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.05, x + r * 0.06, y + r * 0.1, r * 1.38);
    g.addColorStop(0, rgba(pal.snowLight, 1));
    g.addColorStop(0.26, rgba(pal.snowBase, 1));
    g.addColorStop(0.58, rgba(pal.snowMid, 1));
    g.addColorStop(0.86, rgba(pal.snowShadow, 1));
    g.addColorStop(1, rgba(pal.snowDeep, 1));
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7);

    // 2. Cool shade gathering near the bottom.
    const shade = ctx.createRadialGradient(x - r * 0.16, y + r * 0.7, r * 0.08, x - r * 0.05, y + r * 0.58, r * 1.02);
    shade.addColorStop(0, rgba(pal.snowShadow, 0.38));
    shade.addColorStop(0.55, rgba(pal.snowShadow, 0.15));
    shade.addColorStop(1, rgba(pal.snowShadow, 0));
    ctx.fillStyle = shade;
    ctx.fillRect(x - r * 1.3, y - r * 0.4, r * 2.6, r * 1.8);

    // 3. Warm evening light wrapping the right side from the lantern.
    if (mix > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const warm = ctx.createRadialGradient(x + r * 0.62, y + r * 0.02, r * 0.06, x + r * 0.45, y + r * 0.05, r * 1.25);
      warm.addColorStop(0, rgba(pal.snowWarm, 0.62 * mix));
      warm.addColorStop(0.42, rgba(pal.snowWarm, 0.28 * mix));
      warm.addColorStop(1, rgba(pal.snowWarm, 0));
      ctx.fillStyle = warm;
      ctx.fillRect(x - r * 1.2, y - r * 1.4, r * 2.6, r * 2.8);
      ctx.restore();
    }

    // 4. Soft daylight highlight on the upper-left shoulder.
    const hi = ctx.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.02, x - r * 0.3, y - r * 0.36, r * 0.8);
    hi.addColorStop(0, rgba(pal.snowLight, 0.62));
    hi.addColorStop(0.38, rgba(pal.snowLight, 0.2));
    hi.addColorStop(1, rgba(pal.snowLight, 0));
    ctx.fillStyle = hi;
    ctx.fillRect(x - r * 1.2, y - r * 1.3, r * 1.8, r * 1.8);

    // 5. Flecks, dents and tiny snow clumps in the local rotating frame.
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (const f of ball.flecks) {
      const wx = f.ux * cr - f.uy * sr;
      const wy = f.ux * sr + f.uy * cr;
      const px = x + wx * r;
      const py = y + wy * r;

      if (f.type === 'speck') {
        ctx.fillStyle = rgba(pal.snowFleck, f.alpha * 0.72);
        ctx.beginPath();
        ctx.ellipse(px, py, r * f.size * 1.25, r * f.size, f.angle, 0, TAU);
        ctx.fill();
      } else if (f.type === 'clump') {
        const cg = ctx.createRadialGradient(px, py, 0, px, py, r * f.size * 2.4);
        cg.addColorStop(0, rgba(pal.snowLight, 0.3));
        cg.addColorStop(0.6, rgba(pal.snowLight, 0.12));
        cg.addColorStop(1, rgba(pal.snowLight, 0));
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(px, py, r * f.size * 2.4, 0, TAU);
        ctx.fill();
      } else if (f.type === 'dimple') {
        const rad = r * f.size;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.angle);
        ctx.scale(f.stretch, 1);
        const dg = ctx.createRadialGradient(0, 0, rad * 0.05, 0, 0, rad);
        dg.addColorStop(0, rgba(pal.snowShadow, 0.42));
        dg.addColorStop(0.55, rgba(pal.snowShadow, 0.2));
        dg.addColorStop(1, rgba(pal.snowShadow, 0));
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (f.type === 'glint') {
        const tw = 0.55 + 0.45 * Math.sin(time * f.speed + f.phase);
        S.Scene.drawSpark(ctx, px, py, r * f.size * (0.9 + 0.25 * tw), (0.5 + 0.45 * tw) * Math.min(1, f.alpha + 0.35), rgba(pal.snowGlint, 1));
      }
    }

    // 6. Thin rim light along the upper-left inner edge.
    const rim = ctx.createLinearGradient(x - r, y - r, x + r * 0.55, y + r * 0.8);
    rim.addColorStop(0, rgba(pal.snowRim, 0.62));
    rim.addColorStop(0.45, rgba(pal.snowRim, 0.12));
    rim.addColorStop(1, rgba(pal.snowRim, 0));
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(2, r * 0.026);
    ctx.stroke(path);

    ctx.restore(); // clip
    ctx.restore(); // squash transform
  }

  /* The little ridge of snow squeezed out where an upper ball meets a lower one. */
  function drawCollar(ctx, upper, pal, alpha) {
    const r = upper.r;
    const x = upper.x;
    const y = upper.y;
    ctx.save();
    // Soft, wide overlapping radial-gradient puffs blend into one cloud at the seam.
    // No Canvas blur filter here: it was the main cause of frame drops at high DPR.

    // Quiet cool shadow under the ridge so it sits on the lower ball.
    S.Scene.softEllipse(ctx, x + r * 0.02, y + r * 0.955, r * 0.58, r * 0.115, pal.snowDeep, 0.3 * alpha);

    // One long soft ridge...
    S.Scene.softEllipse(ctx, x - r * 0.04, y + r * 0.885, r * 0.56, r * 0.14, pal.snowLight, 0.74 * alpha);
    // ...plus a few larger puffs that break its symmetry.
    const puffs = [
      [-0.38, 0.83, 0.21, 0.125], [-0.2, 0.885, 0.2, 0.115], [0.02, 0.905, 0.22, 0.125],
      [0.24, 0.875, 0.2, 0.12], [0.4, 0.825, 0.185, 0.11]
    ];
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      S.Scene.softEllipse(ctx, x + p[0] * r, y + p[1] * r, p[2] * r, p[3] * r, pal.snowLight, 0.52 * alpha);
    }
    ctx.restore();

    // A couple of tiny crisp sparkles on the ridge.
    const glintA = 0.55 + 0.35 * Math.sin(r * 0.07);
    S.Scene.softEllipse(ctx, x - r * 0.28, y + r * 0.82, r * 0.08, r * 0.045, [255, 255, 255], 0.55 * glintA * alpha);
    S.Scene.softEllipse(ctx, x + r * 0.22, y + r * 0.845, r * 0.07, r * 0.04, [255, 255, 255], 0.45 * glintA * alpha);
  }

  S.Snowball = Snowball;
  S.drawBall = drawBall;
  S.drawCollar = drawCollar;
})();
