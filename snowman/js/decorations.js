/* Hand-drawn finishing touches: bead eyes, a carrot nose and branch arms. */
(function () {
  'use strict';
  const S = window.Snowman;
  const TAU = S.TAU;

  function rgba(c, a) {
    if (a === undefined) a = 1;
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }

  function cubicPoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    return [
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]
    ];
  }

  function branchPoints(originX, originY, R, pts) {
    const abs = pts.map(function (p) { return [originX + p[0] * R, originY + p[1] * R]; });
    return abs;
  }

  function strokeTaper(ctx, originX, originY, R, relPts, baseW, tipW, progress, color, alpha) {
    const end = S.clamp(progress, 0, 1);
    if (end <= 0.001) return;
    const pts = branchPoints(originX, originY, R, relPts);
    const N = 26;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(color, alpha === undefined ? 1 : alpha);
    let prev = pts[0];
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      if (t > end + 0.0001) break;
      const p = cubicPoint(pts[0], pts[1], pts[2], pts[3], t);
      const w = S.lerp(baseW, tipW, Math.pow(t, 0.85)) * R;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      prev = p;
    }
    // If the end is between samples, add the last fractional piece.
    if (end > 0 && end < 1) {
      const p = cubicPoint(pts[0], pts[1], pts[2], pts[3], end);
      const w = S.lerp(baseW, tipW, Math.pow(end, 0.85)) * R;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  function snowOnBranch(ctx, originX, originY, R, relPts, pal, t, progress, size, alpha) {
    if (progress < t) return;
    const pts = branchPoints(originX, originY, R, relPts);
    const p = cubicPoint(pts[0], pts[1], pts[2], pts[3], t);
    S.Scene.softEllipse(ctx, p[0] - R * 0.012, p[1] - R * 0.055, R * size * 1.15, R * size * 0.72, pal.armSnow, alpha);
    S.Scene.softEllipse(ctx, p[0] - R * 0.02, p[1] - R * 0.075, R * size * 0.78, R * size * 0.5, [255, 255, 255], alpha * 0.55);
  }

  /* ---------------- Arms ---------------- */

  function drawArm(ctx, originX, originY, R, pal, progress, side, time) {
    const main = side === 'left'
      ? [[0, 0], [-0.5, -0.06], [-1.02, -0.34], [-1.5, -0.7]]
      : [[0, 0], [0.5, -0.04], [0.96, -0.26], [1.52, -0.62]];

    const twigA = side === 'left'
      ? [[-0.7, -0.18], [-0.94, -0.34], [-0.9, -0.62], [-1.04, -0.86]]
      : [[0.72, -0.15], [0.94, -0.32], [0.88, -0.6], [1.02, -0.86]];

    const twigB = side === 'left'
      ? [[-0.52, -0.1], [-0.74, 0.02], [-0.68, 0.24], [-0.82, 0.4]]
      : [[0.86, -0.2], [1.12, -0.24], [1.28, -0.15], [1.48, -0.26]];

    const twigC = side === 'left'
      ? [[-1.14, -0.44], [-1.18, -0.52], [-1.26, -0.54], [-1.28, -0.62]]
      : [[1.12, -0.34], [1.18, -0.46], [1.26, -0.5], [1.28, -0.6]];

    const mainP = S.clamp(progress, 0, 1);
    const twigP = S.easeOutCubic(S.clamp((progress - 0.42) / 0.58, 0, 1));
    const tinyP = S.easeOutCubic(S.clamp((progress - 0.68) / 0.32, 0, 1));

    ctx.save();

    // Soft contact shade where the branch enters the snowball.
    if (mainP > 0.05) {
      const dir = side === 'left' ? -1 : 1;
      S.Scene.softEllipse(ctx, originX + dir * R * 0.02, originY + R * 0.02, R * 0.15, R * 0.1, pal.snowShadow, 0.3);
    }

    // Dark back layer for depth.
    strokeTaper(ctx, originX, originY, R, main, 0.108, 0.024, mainP, pal.arm, 1);
    strokeTaper(ctx, originX, originY, R, twigA, 0.054, 0.017, twigP, pal.arm, 1);
    strokeTaper(ctx, originX, originY, R, twigB, 0.05, 0.016, twigP, pal.arm, 1);
    strokeTaper(ctx, originX, originY, R, twigC, 0.032, 0.012, tinyP, pal.arm, 1);

    // A slightly lighter bark edge gives volume to the dark silhouette.
    strokeTaper(ctx, originX - R * 0.012, originY - R * 0.018, R, main, 0.03, 0.008, S.clamp(mainP * 0.92, 0, 1), pal.armLight, 0.55);
    strokeTaper(ctx, originX - R * 0.008, originY - R * 0.012, R, twigA, 0.016, 0.006, twigP, pal.armLight, 0.45);

    // Gentle winter snow resting on the upper side of the branch.
    snowOnBranch(ctx, originX, originY, R, main, pal, 0.36, mainP, 0.095, 0.85);
    snowOnBranch(ctx, originX, originY, R, main, pal, 0.62, mainP, 0.07, 0.78);
    snowOnBranch(ctx, originX, originY, R, twigA, pal, 0.62, twigP, 0.05, 0.7);
    snowOnBranch(ctx, originX, originY, R, twigB, pal, 0.58, twigP, 0.045, 0.65);

    // A tiny sprig swaying almost imperceptibly.
    const sway = Math.sin(time * 1.1 + (side === 'left' ? 0.4 : 2.2)) * R * 0.008 * mainP;
    ctx.restore();
  }

  function drawArms(ctx, mid, pal, opts) {
    const R = mid.r;
    const mx = mid.x;
    const my = mid.y;
    const pL = opts.leftP === undefined ? 1 : opts.leftP;
    const pR = opts.rightP === undefined ? 1 : opts.rightP;
    const time = opts.time || 0;
    if (pL > 0.001) drawArm(ctx, mx - R * 0.93, my + R * 0.01, R, pal, pL, 'left', time);
    if (pR > 0.001) drawArm(ctx, mx + R * 0.93, my + R * 0.02, R, pal, pR, 'right', time);
  }

  /* ---------------- Bead eyes ---------------- */

  function drawEye(ctx, ex, ey, re, pop, pal, mix) {
    if (pop <= 0.01) return;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(pop, pop);

    // Soft shadow cast onto the snow.
    S.Scene.softEllipse(ctx, re * 0.22, re * 0.32, re * 1.36, re * 1.2, pal.snowShadow, 0.6);

    const g = ctx.createRadialGradient(-re * 0.36, -re * 0.42, re * 0.05, re * 0.05, re * 0.08, re * 1.12);
    g.addColorStop(0, rgba(pal.beadLight, 1));
    g.addColorStop(0.35, rgba(mixRgb(pal.beadLight, pal.bead, 0.55), 1));
    g.addColorStop(0.78, rgba(pal.bead, 1));
    g.addColorStop(1, rgba(mixRgb(pal.bead, [0, 0, 0], 0.35), 1));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, re, 0, TAU);
    ctx.fill();

    // Glossy white highlight.
    ctx.fillStyle = rgba([255, 255, 255], 0.92);
    ctx.beginPath();
    ctx.ellipse(-re * 0.33, -re * 0.38, re * 0.3, re * 0.2, -0.55, 0, TAU);
    ctx.fill();

    // Tiny warm reflection from the lantern in the evening.
    if (mix > 0.01) {
      ctx.fillStyle = rgba(pal.snowWarm, 0.42 * mix);
      ctx.beginPath();
      ctx.arc(re * 0.36, re * 0.38, re * 0.2, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = rgba([255, 255, 255], 0.55);
    ctx.beginPath();
    ctx.arc(Math.max(-re * 0.2, re * 0.42), Math.min(-re * 0.42, -re * 0.18), re * 0.12, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  /* ---------------- Carrot nose ---------------- */

  function drawCarrot(ctx, cx, cy, R, pal, progress, mix) {
    if (progress <= 0.002) return;
    const ax = cx - R * 0.13;
    const ay = cy + R * 0.055;

    // Soft dent where the carrot is pushed into the snow.
    S.Scene.softEllipse(ctx, ax + R * 0.01, ay + R * 0.01, R * 0.28, R * 0.25, pal.snowShadow, 0.38 * Math.min(1, progress * 1.4));

    // Grow out from the base; easeOutBack may overshoot a little for a lively pop.
    const sy = S.clamp(0.4 + 0.6 * progress, 0.3, 1.15);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.sin(progress * Math.PI) * 0.02);
    ctx.scale(progress, sy);

    const tipX = -R * 1.3;
    const tipY = R * 0.1;

    // Main carrot body.
    const body = ctx.createLinearGradient(0, -R * 0.26, 0, R * 0.28);
    body.addColorStop(0, rgba(pal.carrotLight, 1));
    body.addColorStop(0.42, rgba(pal.carrot, 1));
    body.addColorStop(1, rgba(pal.carrotDark, 1));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(R * 0.03, -R * 0.2);
    ctx.bezierCurveTo(-R * 0.36, -R * 0.23, -R * 0.86, -R * 0.1, tipX, tipY);
    ctx.bezierCurveTo(-R * 0.86, R * 0.22, -R * 0.32, R * 0.34, R * 0.06, R * 0.21);
    ctx.quadraticCurveTo(R * 0.14, 0, R * 0.03, -R * 0.2);
    ctx.closePath();
    ctx.fill();

    // Top highlight ribbon.
    ctx.save();
    ctx.strokeStyle = rgba(pal.carrotLight, 0.72);
    ctx.lineCap = 'round';
    ctx.lineWidth = R * 0.06;
    ctx.beginPath();
    ctx.moveTo(-R * 0.04, -R * 0.1);
    ctx.bezierCurveTo(-R * 0.36, -R * 0.13, -R * 0.74, -R * 0.04, -R * 1.06, tipY - R * 0.01);
    ctx.stroke();
    ctx.restore();

    // Darker underside for volume.
    ctx.save();
    ctx.strokeStyle = rgba(pal.carrotDark, 0.45);
    ctx.lineCap = 'round';
    ctx.lineWidth = R * 0.07;
    ctx.beginPath();
    ctx.moveTo(R * 0.02, R * 0.16);
    ctx.bezierCurveTo(-R * 0.32, R * 0.25, -R * 0.78, R * 0.16, -R * 1.12, tipY + R * 0.035);
    ctx.stroke();
    ctx.restore();

    // Carrot ridges: small arcs across the body.
    ctx.strokeStyle = rgba(pal.carrotDark, 0.55);
    ctx.lineWidth = R * 0.026;
    ctx.lineCap = 'round';
    const ridges = [0.2, 0.4, 0.6, 0.78];
    for (let i = 0; i < ridges.length; i++) {
      const t = ridges[i];
      const px = tipX * t;
      const cyR = tipY * t + Math.sin(t * Math.PI) * R * 0.015;
      const ry = R * (0.2 - 0.1 * t);
      ctx.beginPath();
      ctx.ellipse(px, cyR, R * 0.03, ry, 0.08, -1.05, 1.05);
      ctx.stroke();
    }

    // Dewy little glint near the shoulder.
    ctx.fillStyle = rgba([255, 245, 225], 0.55);
    ctx.beginPath();
    ctx.ellipse(-R * 0.22, -R * 0.12, R * 0.09, R * 0.035, -0.18, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  function drawFace(ctx, top, pal, opts) {
    const R = top.r;
    const cx = top.x;
    const cy = top.y;
    const mix = opts.mix || 0;
    const pEyes = opts.eyesP === undefined ? 1 : S.clamp(opts.eyesP, 0, 1.2);
    const pNose = opts.noseP === undefined ? 1 : opts.noseP;

    if (pEyes > 0.001) {
      const pop1 = S.easeOutBack(S.clamp(pEyes, 0, 1));
      const pop2 = S.easeOutBack(S.clamp((pEyes - 0.16) / 0.84, 0, 1));
      // Left (nearer to the viewer) bead is a touch bigger.
      drawEye(ctx, cx - R * 0.3, cy - R * 0.19, R * 0.118, pop1, pal, mix);
      drawEye(ctx, cx + R * 0.1, cy - R * 0.235, R * 0.102, pop2, pal, mix);
    }

    if (pNose > 0.002) {
      drawCarrot(ctx, cx, cy, R, pal, pNose, mix);
    }
  }

  S.Decor = {
    drawArms: drawArms,
    drawFace: drawFace
  };
  S.Decor.drawArm = drawArm;
})();
