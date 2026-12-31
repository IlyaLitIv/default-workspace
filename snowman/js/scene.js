/* Scenery: sky, mountains, fir forest, a small cabin, the snowfield, a lantern and the snowfall.
   Everything is drawn procedurally with Canvas 2D, so there are no image assets. */
(function () {
  'use strict';
  const S = window.Snowman;
  const TAU = S.TAU;

  function rgba(c, a) {
    if (a === undefined) a = 1;
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }

  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function softEllipse(ctx, cx, cy, rx, ry, color, alpha) {
    if (rx <= 0 || ry <= 0 || alpha <= 0.001) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.55, rgba(color, alpha * 0.55));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawSpark(ctx, x, y, size, alpha, color) {
    if (alpha <= 0.01) return;
    const s = size;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.16, -s * 0.16, s, 0);
    ctx.quadraticCurveTo(s * 0.16, s * 0.16, 0, s);
    ctx.quadraticCurveTo(-s * 0.16, s * 0.16, -s, 0);
    ctx.quadraticCurveTo(-s * 0.16, -s * 0.16, 0, -s);
    ctx.fill();
    ctx.restore();
  }

  /* ---------------- Layout ---------------- */

  function buildLayout(W, H) {
    const Scl = S.clamp(Math.min(W / 1440, H / 900), 0.58, 1.32);
    const compact = W < 720;
    const horizon = H * (compact ? 0.455 : 0.485);
    const groundY = H * (compact ? 0.795 : 0.822);
    const snowmanX = W * (compact ? 0.60 : 0.605);
    const rng = S.rng(1337);

    const L = {
      W: W,
      H: H,
      S: Scl,
      compact: compact,
      horizon: horizon,
      groundY: groundY,
      snowmanX: snowmanX,
      readyRadii: [112 * Scl, 79 * Scl, 53 * Scl],
      startRadii: [38 * Scl, 28 * Scl, 20 * Scl],
      rollDistances: [1680 * Scl, 1240 * Scl, 880 * Scl],
      maxFactor: 1.0,
      spawns: [
        { x: W * 0.235, y: H * 0.735 },
        { x: W * 0.215, y: H * 0.755 },
        { x: W * 0.26, y: H * 0.74 }
      ],
      cabin: { x: W * 0.14, baseY: horizon + 96 * Scl },
      lamp: (function () {
        const baseY = groundY - 10 * Scl;
        const y = baseY - 250 * Scl;
        const x = W * 0.862;
        return { x: x, y: y, postX: x + 26 * Scl, baseY: baseY };
      })(),
      sun: { x: W * 0.2, y: H * 0.275 },
      moon: { x: W * 0.195, y: H * 0.19 },
      stars: [],
      sparkles: [],
      flakes: [],
      farTrees: [],
      midTrees: [],
      nearTrees: []
    };

    // Stars (shown only in the evening).
    const starCount = Math.round(S.clamp((W * H) / 13000, 60, 160));
    for (let i = 0; i < starCount; i++) {
      L.stars.push({
        x: rng() * W,
        y: rng() * (horizon - 14 * Scl),
        r: 0.55 + rng() * 1.35 * Scl,
        phase: rng() * TAU,
        speed: 0.5 + rng() * 1.6,
        big: rng() > 0.86
      });
    }

    // Twinkling snow crystals on the field.
    const sparkleCount = Math.round(S.clamp((W * H) / 19000, 36, 100));
    for (let i = 0; i < sparkleCount; i++) {
      const y = horizon + 34 * Scl + rng() * (H - horizon - 64 * Scl);
      L.sparkles.push({
        x: rng() * W,
        y: y,
        size: (1.3 + rng() * 2.6) * Scl * (0.7 + (y - horizon) / H),
        phase: rng() * TAU,
        speed: 1.1 + rng() * 1.9
      });
    }

    // Snowflakes: z is depth from far (0) to near (1).
    const flakeCount = Math.round(S.clamp((W * H) / 11000, 70, 190));
    for (let i = 0; i < flakeCount; i++) {
      const z = rng();
      L.flakes.push({
        idx: i,
        x: rng() * W,
        y: rng() * H,
        z: z,
        r: (0.85 + z * z * 4.4) * Math.max(0.82, Scl),
        speed: (20 + z * 62) * Scl,
        phase: rng() * TAU,
        sway: (8 + z * 30) * Scl,
        alpha: 0.36 + z * 0.54
      });
    }

    // Distant tree line: small pale firs standing along the horizon.
    let x = -20 * Scl;
    while (x < W + 20 * Scl) {
      L.farTrees.push({
        x: x,
        baseY: horizon + (2 + rng() * 6) * Scl,
        h: (24 + rng() * 34) * Scl,
        seed: Math.floor(rng() * 100000),
        snow: 0.52 + rng() * 0.16
      });
      x += (16 + rng() * 22) * Scl;
    }

    // Middle row: fuller firs just behind the clearing.
    x = -30 * Scl;
    while (x < W + 30 * Scl) {
      L.midTrees.push({
        x: x,
        baseY: horizon + (34 + rng() * 14) * Scl,
        h: (54 + rng() * 50) * Scl,
        seed: Math.floor(rng() * 100000),
        snow: 0.72 + rng() * 0.14
      });
      x += (44 + rng() * 48) * Scl;
    }

    // Near framing firs at the left and right edges, leaving the clearing open.
    const nearDefs = [
      [0.012, 148, 100], [0.05, 122, 110], [0.086, 170, 104],
      [0.243, 112, 112], [0.286, 148, 106], [0.33, 104, 116],
      [0.922, 162, 104], [0.958, 130, 111], [0.997, 174, 102]
    ];
    for (const d of nearDefs) {
      L.nearTrees.push({
        x: d[0] * W,
        baseY: horizon + d[2] * Scl,
        h: d[1] * Scl,
        seed: Math.floor(rng() * 100000),
        snow: 0.9 + rng() * 0.08
      });
    }

    return L;
  }

  /* ---------------- Snowfall ---------------- */

  function updateFlakes(L, dt, time) {
    const wind = (14 + Math.sin(time * 0.27) * 10 + Math.sin(time * 0.71 + 1.3) * 4) * L.S;
    for (const f of L.flakes) {
      f.y += f.speed * dt;
      f.x += (wind * (0.45 + f.z) + Math.sin(time * 0.8 + f.phase) * f.sway) * dt;
      if (f.y > L.H + 16) {
        f.y = -16;
        f.x = Math.random() * (L.W + 80) - 40;
      }
      if (f.x > L.W + 24) f.x -= L.W + 48;
      if (f.x < -24) f.x += L.W + 48;
    }
  }

  let flakeSprite = null;
  function getFlakeSprite() {
    if (flakeSprite) return flakeSprite;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    flakeSprite = c;
    return flakeSprite;
  }

  function drawFlakes(ctx, L, pal, front, limitFactor) {
    const limit = limitFactor === undefined ? 1 : limitFactor;
    for (const f of L.flakes) {
      if (front ? f.z < 0.5 : f.z >= 0.5) continue;
      if (limit < 0.999) {
        const hash = (f.idx * 0.61803398875) % 1;
        if (hash > limit) continue;
      }
      const r = f.r;
      if (r > 2.6) {
        // Cached soft glow sprite instead of a fresh radial gradient every frame.
        const sp = getFlakeSprite();
        if (sp) {
          ctx.save();
          ctx.globalAlpha = f.alpha;
          ctx.drawImage(sp, f.x - r, f.y - r, r * 2, r * 2);
          ctx.restore();
        }
      } else {
        // A faint cool shadow keeps small daytime flakes visible over bright snow.
        ctx.fillStyle = rgba(pal.flakeShade, f.alpha * 0.35);
        ctx.beginPath();
        ctx.arc(f.x + 0.9, f.y + r + 0.9, r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = rgba(pal.flake, f.alpha);
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, TAU);
        ctx.fill();
      }
    }
  }

  /* ---------------- Sky, sun, moon, stars ---------------- */

  function drawSky(ctx, L, pal, time, mix) {
    const { W, H, horizon, S: s } = L;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon + 2);
    sky.addColorStop(0, rgba(pal.skyTop));
    sky.addColorStop(0.52, rgba(pal.skyMid));
    sky.addColorStop(1, rgba(pal.skyLow));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizon + 2);

    const dayAmt = 1 - mix;

    // Soft daylight clouds.
    if (dayAmt > 0.02) {
      softEllipse(ctx, W * 0.1, H * 0.115, 190 * s, 36 * s, pal.sunHalo, 0.34 * dayAmt);
      softEllipse(ctx, W * 0.36, H * 0.07, 150 * s, 24 * s, pal.sunHalo, 0.24 * dayAmt);
      softEllipse(ctx, W * 0.66, H * 0.14, 220 * s, 34 * s, pal.sunHalo, 0.24 * dayAmt);
      softEllipse(ctx, W * 0.88, H * 0.07, 140 * s, 22 * s, pal.sunHalo, 0.18 * dayAmt);
    }

    // Evening stars.
    if (mix > 0.02) {
      for (const st of L.stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(time * st.speed + st.phase);
        const alpha = mix * (0.32 + 0.58 * twinkle);
        if (st.big) {
          drawSpark(ctx, st.x, st.y, st.r * 2.5, alpha, rgba(pal.star, 1));
        } else {
          ctx.fillStyle = rgba(pal.star, alpha);
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, TAU);
          ctx.fill();
        }
      }
    }

    // Sun in the daytime.
    if (dayAmt > 0.02) {
      const sx = L.sun.x;
      const sy = L.sun.y;
      const halo = ctx.createRadialGradient(sx, sy, 8 * s, sx, sy, 320 * s);
      halo.addColorStop(0, rgba(pal.sunGlow, 0.65 * dayAmt));
      halo.addColorStop(0.35, rgba(pal.sunGlow, 0.26 * dayAmt));
      halo.addColorStop(1, rgba(pal.sunGlow, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, 320 * s, 0, TAU);
      ctx.fill();

      ctx.fillStyle = rgba(pal.sun, 0.96 * dayAmt);
      ctx.beginPath();
      ctx.arc(sx, sy, 40 * s, 0, TAU);
      ctx.fill();

      ctx.fillStyle = rgba([255, 255, 250], 0.55 * dayAmt);
      ctx.beginPath();
      ctx.arc(sx - 8 * s, sy - 8 * s, 22 * s, 0, TAU);
      ctx.fill();
    }

    // Moon in the evening.
    if (mix > 0.02) {
      const mx = L.moon.x;
      const my = L.moon.y;
      const halo = ctx.createRadialGradient(mx, my, 10 * s, mx, my, 210 * s);
      halo.addColorStop(0, rgba(pal.moonGlow, 0.4 * mix));
      halo.addColorStop(0.4, rgba(pal.moonGlow, 0.14 * mix));
      halo.addColorStop(1, rgba(pal.moonGlow, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 210 * s, 0, TAU);
      ctx.fill();

      ctx.fillStyle = rgba(pal.moon, 0.97 * mix);
      ctx.beginPath();
      ctx.arc(mx, my, 31 * s, 0, TAU);
      ctx.fill();

      // Very soft craters so the moon reads as a real, quiet object.
      softEllipse(ctx, mx - 10 * s, my - 5 * s, 9 * s, 8 * s, pal.moonGlow, 0.26 * mix);
      softEllipse(ctx, mx + 9 * s, my + 8 * s, 6 * s, 5.5 * s, pal.moonGlow, 0.22 * mix);
      softEllipse(ctx, mx + 2 * s, my - 14 * s, 4.5 * s, 4 * s, pal.moonGlow, 0.2 * mix);
    }
  }

  /* ---------------- Mountains ---------------- */

  function ridgeY(x, W, horizon, offset, amp, seed) {
    const u = x / W;
    const a = Math.abs(Math.sin(u * Math.PI * 2 * 1.7 + seed));
    const b = Math.abs(Math.sin(u * Math.PI * 2 * 3.9 + seed * 1.7));
    const c = Math.sin(u * Math.PI * 2 * 6.3 + seed * 2.3) * 0.5 + 0.5;
    return horizon + offset - amp * (0.22 + 0.52 * a + 0.2 * b + 0.06 * c);
  }

  function drawRidge(ctx, L, pal, colorTop, colorBottom, offset, amp, seed, crestColor, crestAlpha) {
    const { W, horizon, S: s } = L;
    const topY = horizon - amp;
    const g = ctx.createLinearGradient(0, topY, 0, horizon + offset + 20);
    g.addColorStop(0, rgba(colorTop));
    g.addColorStop(1, rgba(colorBottom));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, horizon + offset + 40);
    for (let x = -12; x <= W + 12; x += 12) {
      ctx.lineTo(x, ridgeY(x, W, horizon, offset, amp, seed));
    }
    ctx.lineTo(W + 12, horizon + offset + 40);
    ctx.closePath();
    ctx.fill();

    // Snow catching light along the crest.
    if (crestAlpha > 0.01) {
      ctx.strokeStyle = rgba(crestColor, crestAlpha);
      ctx.lineWidth = 1.8 * s;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const y = ridgeY(x, W, horizon, offset, amp, seed) + 1.5 * s;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  /* ---------------- Fir tree ---------------- */

  function drawPine(ctx, x, baseY, h, seed, color, snowColor, snowAlpha, s) {
    const rng = S.rng(seed);
    ctx.save();
    ctx.translate(x, baseY);
    // Trunk
    ctx.fillStyle = rgba(mixRgb(color, [10, 16, 26], 0.35));
    ctx.beginPath();
    ctx.moveTo(-h * 0.022, 0);
    ctx.lineTo(-h * 0.013, -h * 0.2);
    ctx.lineTo(h * 0.013, -h * 0.2);
    ctx.lineTo(h * 0.022, 0);
    ctx.closePath();
    ctx.fill();

    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const apexY = -h * (0.4 + i * 0.165);
      const baseTierY = -h * (0.07 + i * 0.165);
      const halfW = h * (0.268 - i * 0.052) * (0.93 + rng() * 0.14);
      const sway = (rng() - 0.5) * h * 0.03;

      // Dark bough silhouette.
      ctx.fillStyle = rgba(color);
      ctx.beginPath();
      ctx.moveTo(sway, apexY);
      ctx.bezierCurveTo(halfW * 0.2, apexY + (baseTierY - apexY) * 0.45, halfW * 0.66, baseTierY - h * 0.09, halfW, baseTierY);
      ctx.quadraticCurveTo(halfW * 0.4, baseTierY + h * 0.03, 0, baseTierY + h * 0.02);
      ctx.quadraticCurveTo(-halfW * 0.4, baseTierY + h * 0.03, -halfW, baseTierY);
      ctx.bezierCurveTo(-halfW * 0.66, baseTierY - h * 0.09, -halfW * 0.2, apexY + (baseTierY - apexY) * 0.45, sway, apexY);
      ctx.closePath();
      ctx.fill();

      // Snow resting on the upper half of the bough.
      const snowBaseY = baseTierY - (baseTierY - apexY) * 0.42 + (rng() - 0.5) * h * 0.014;
      const snowHalf = halfW * 0.7;
      const g = ctx.createLinearGradient(0, apexY, 0, snowBaseY + h * 0.04);
      g.addColorStop(0, rgba(snowColor, snowAlpha));
      g.addColorStop(1, rgba(snowColor, snowAlpha * 0.72));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sway, apexY + h * 0.012);
      ctx.bezierCurveTo(halfW * 0.18, apexY + (baseTierY - apexY) * 0.4, snowHalf * 0.9, snowBaseY - h * 0.05, snowHalf, snowBaseY);
      ctx.quadraticCurveTo(snowHalf * 0.55, snowBaseY + h * 0.045, snowHalf * 0.2, snowBaseY + h * 0.018);
      ctx.quadraticCurveTo(0, snowBaseY + h * 0.055, -snowHalf * 0.2, snowBaseY + h * 0.018);
      ctx.quadraticCurveTo(-snowHalf * 0.55, snowBaseY + h * 0.045, -snowHalf, snowBaseY);
      ctx.bezierCurveTo(-snowHalf * 0.9, snowBaseY - h * 0.05, -halfW * 0.18, apexY + (baseTierY - apexY) * 0.4, sway, apexY + h * 0.012);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawForest(ctx, L, pal, list, color, snowColor, snowAlphaMul, baseMounds) {
    const s = L.S;
    for (const t of list) {
      if (baseMounds) {
        softEllipse(ctx, t.x, t.baseY + 1 * s, t.h * 0.34, t.h * 0.085, pal.driftLight, 0.32);
        softEllipse(ctx, t.x + t.h * 0.05, t.baseY + 4 * s, t.h * 0.34, t.h * 0.075, pal.driftShade, 0.25);
      }
      drawPine(ctx, t.x, t.baseY, t.h, t.seed, color, snowColor, t.snow * snowAlphaMul, s);
    }
  }

  /* ---------------- Cabin ---------------- */

  function drawCabin(ctx, L, pal, time, mix, withSmoke) {
    const s = L.S;
    const sc = s * 0.98;
    const c = L.cabin;
    ctx.save();
    ctx.translate(c.x, c.baseY);
    ctx.scale(sc, sc);

    // Warm halo around the windows in the evening.
    if (mix > 0.01) {
      const halo = ctx.createRadialGradient(0, -46, 4, 0, -46, 128);
      halo.addColorStop(0, rgba(pal.cabinGlow, 0.36 * mix));
      halo.addColorStop(0.45, rgba(pal.cabinGlow, 0.14 * mix));
      halo.addColorStop(1, rgba(pal.cabinGlow, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -46, 128, 0, TAU);
      ctx.fill();
    }

    // Snow mound at the foot of the cabin.
    softEllipse(ctx, 0, 4, 124, 26, pal.driftLight, 0.42);
    softEllipse(ctx, 10, 10, 122, 22, pal.driftShade, 0.3);

    // Chimney behind the roof.
    ctx.fillStyle = rgba(pal.cabinWoodDark);
    ctx.fillRect(27, -128, 19, 46);
    ctx.fillStyle = rgba(pal.cabinRoof);
    roundRectPath(ctx, 24, -136, 25, 12, 5);
    ctx.fill();

    // Walls.
    const wall = ctx.createLinearGradient(0, -78, 0, 0);
    wall.addColorStop(0, rgba(pal.cabinWood));
    wall.addColorStop(1, rgba(pal.cabinWoodDark));
    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.rect(-60, -78, 120, 78);
    ctx.fill();

    // Plank shadows.
    ctx.strokeStyle = rgba(pal.cabinWoodDark, 0.55);
    ctx.lineWidth = 1.4;
    for (let y = -64; y < 0; y += 15) {
      ctx.beginPath();
      ctx.moveTo(-60, y);
      ctx.lineTo(60, y);
      ctx.stroke();
    }

    // Roof shadow shape.
    ctx.fillStyle = rgba(pal.cabinWoodDark);
    ctx.beginPath();
    ctx.moveTo(-79, -71);
    ctx.lineTo(0, -125);
    ctx.lineTo(79, -71);
    ctx.closePath();
    ctx.fill();

    // Thick snow blanket on the roof.
    const roof = ctx.createLinearGradient(0, -138, 0, -62);
    roof.addColorStop(0, rgba(pal.cabinRoof));
    roof.addColorStop(1, rgba(mixRgb(pal.cabinRoof, pal.cabinRoofShade, 0.55)));
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(0, -139);
    ctx.quadraticCurveTo(12, -139, 21, -130);
    ctx.lineTo(90, -74);
    ctx.quadraticCurveTo(96, -67, 84, -65);
    ctx.quadraticCurveTo(72, -62, 60, -68);
    ctx.quadraticCurveTo(0, -94, -60, -68);
    ctx.quadraticCurveTo(-72, -62, -84, -65);
    ctx.quadraticCurveTo(-96, -67, -90, -74);
    ctx.lineTo(-21, -130);
    ctx.quadraticCurveTo(-12, -139, 0, -139);
    ctx.closePath();
    ctx.fill();

    // Soft blue shadow under the snow blanket.
    ctx.strokeStyle = rgba(pal.cabinRoofShade, 0.7);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-82, -68);
    ctx.quadraticCurveTo(-70, -63, -58, -68);
    ctx.quadraticCurveTo(0, -92, 58, -68);
    ctx.quadraticCurveTo(70, -63, 82, -68);
    ctx.stroke();

    // Windows with a warm light.
    const winX = [-33, 13];
    for (const wx of winX) {
      // frame
      ctx.fillStyle = rgba(pal.cabinWoodDark);
      roundRectPath(ctx, wx - 3, -60, 32, 36, 4);
      ctx.fill();
      // glass
      const glass = ctx.createLinearGradient(0, -56, 0, -28);
      glass.addColorStop(0, rgba(mixRgb(pal.cabinWindow, [255, 250, 235], 0.35)));
      glass.addColorStop(1, rgba(pal.cabinWindow));
      ctx.fillStyle = glass;
      roundRectPath(ctx, wx, -57, 26, 30, 2);
      ctx.fill();
      // cross bars
      ctx.strokeStyle = rgba(pal.cabinWoodDark);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(wx + 13, -57);
      ctx.lineTo(wx + 13, -27);
      ctx.moveTo(wx, -42);
      ctx.lineTo(wx + 26, -42);
      ctx.stroke();
    }

    // A little door step shadow.
    ctx.fillStyle = rgba(pal.cabinWoodDark, 0.55);
    ctx.fillRect(-12, -26, 24, 26);

    ctx.restore();

    if (withSmoke !== false) drawSmoke(ctx, c, sc, pal, time, mix);
  }

  // Smoke drifting up from the chimney.
  function drawSmoke(ctx, c, sc, pal, time, mix) {
    const chimX = c.x + 38 * sc;
    const chimY = c.baseY - 134 * sc;
    for (let i = 0; i < 6; i++) {
      const p = (time * 0.065 + i / 6) % 1;
      const px = chimX + p * 44 * sc + Math.sin(time * 1.05 + i * 2.1) * (3 + p * 9) * sc;
      const py = chimY - p * 92 * sc;
      const r = (4 + p * 10) * sc;
      const a = (1 - p) * (0.26 - 0.1 * mix);
      softEllipse(ctx, px, py, r * 1.8, r * 1.4, pal.smoke, a);
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /* ---------------- Lantern ---------------- */

  function drawLamp(ctx, L, pal, time, mix) {
    const s = L.S;
    const l = L.lamp;
    const postX = l.postX;
    const topX = postX - 5 * s;
    const topY = l.y - 48 * s;

    ctx.save();

    // A soft halo around the lantern (strong in the evening).
    const haloR = 255 * s;
    const halo = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, haloR);
    halo.addColorStop(0, rgba(pal.lampGlow, 0.12 + 0.45 * mix));
    halo.addColorStop(0.3, rgba(pal.lampGlow, 0.06 + 0.22 * mix));
    halo.addColorStop(1, rgba(pal.lampGlow, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(l.x, l.y, haloR, 0, TAU);
    ctx.fill();

    // Snow mound at the foot of the post.
    softEllipse(ctx, postX, l.baseY + 1 * s, 34 * s, 9 * s, pal.driftLight, 0.55);
    softEllipse(ctx, postX + 3 * s, l.baseY + 4 * s, 30 * s, 7 * s, pal.driftShade, 0.3);

    // Crooked wooden post.
    const post = ctx.createLinearGradient(postX - 5 * s, 0, postX + 6 * s, 0);
    post.addColorStop(0, rgba(pal.lampWoodLight));
    post.addColorStop(0.45, rgba(pal.lampWood));
    post.addColorStop(1, rgba(mixRgb(pal.lampWood, [0, 0, 0], 0.25)));
    ctx.fillStyle = post;
    ctx.beginPath();
    ctx.moveTo(postX - 5 * s, l.baseY + 2 * s);
    ctx.quadraticCurveTo(postX - 1 * s, l.baseY - 115 * s, topX - 3.2 * s, topY);
    ctx.lineTo(topX + 3.2 * s, topY);
    ctx.quadraticCurveTo(postX + 6.5 * s, l.baseY - 108 * s, postX + 6 * s, l.baseY + 2 * s);
    ctx.closePath();
    ctx.fill();

    // Cross-arm reaching over the lantern, with a curled end.
    ctx.strokeStyle = rgba(pal.lampWood);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5.4 * s;
    ctx.beginPath();
    ctx.moveTo(topX + 8 * s, topY - 2 * s);
    ctx.quadraticCurveTo(l.x - 4 * s, topY - 12 * s, l.x - 14 * s, topY - 4 * s);
    ctx.stroke();
    ctx.lineWidth = 2.6 * s;
    ctx.strokeStyle = rgba(pal.lampWoodLight, 0.8);
    ctx.beginPath();
    ctx.moveTo(topX + 8 * s, topY - 2 * s);
    ctx.quadraticCurveTo(l.x - 4 * s, topY - 12 * s, l.x - 14 * s, topY - 4 * s);
    ctx.stroke();

    // A little curl at the end of the arm.
    ctx.strokeStyle = rgba(pal.lampWood);
    ctx.lineWidth = 3.2 * s;
    ctx.beginPath();
    ctx.arc(l.x - 16 * s, topY - 1 * s, 4.6 * s, Math.PI * 0.55, Math.PI * 1.9);
    ctx.stroke();

    // Hook and chain.
    ctx.strokeStyle = rgba(pal.lampMetal);
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.moveTo(l.x, topY - 3 * s);
    ctx.lineTo(l.x, l.y - 25 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(l.x, l.y - 28 * s, 4 * s, 0, TAU);
    ctx.stroke();

    // ---- Lantern body ----
    const x = l.x;
    const y = l.y;

    // Snow cap on top of the lantern.
    ctx.fillStyle = rgba(pal.collar, 0.94 - 0.2 * mix);
    ctx.beginPath();
    ctx.ellipse(x, y - 26 * s, 19 * s, 7 * s, -0.06, 0, TAU);
    ctx.ellipse(x - 7 * s, y - 29 * s, 9 * s, 6 * s, 0.1, 0, TAU);
    ctx.ellipse(x + 8 * s, y - 28 * s, 10 * s, 5.5 * s, -0.1, 0, TAU);
    ctx.fill();

    // Metal cap.
    ctx.fillStyle = rgba(pal.lampMetal);
    ctx.beginPath();
    ctx.moveTo(x - 17 * s, y - 22 * s);
    ctx.lineTo(x + 17 * s, y - 22 * s);
    ctx.lineTo(x + 12 * s, y - 12 * s);
    ctx.lineTo(x - 12 * s, y - 12 * s);
    ctx.closePath();
    ctx.fill();

    // Glowing glass.
    const glowAmt = 0.35 + 0.65 * mix;
    const glass = ctx.createRadialGradient(x, y - 2 * s, 1, x, y, 22 * s);
    glass.addColorStop(0, rgba(mixRgb(pal.lampGlass, [255, 253, 236], 0.7), 0.98));
    glass.addColorStop(0.55, rgba(pal.lampGlass, 0.95));
    glass.addColorStop(1, rgba(mixRgb(pal.lampGlass, pal.lampGlow, 0.8), 0.95));
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(x - 11.5 * s, y - 12 * s);
    ctx.lineTo(x + 11.5 * s, y - 12 * s);
    ctx.quadraticCurveTo(x + 11 * s, y + 2 * s, x + 8.8 * s, y + 13 * s);
    ctx.lineTo(x - 8.8 * s, y + 13 * s);
    ctx.quadraticCurveTo(x - 11 * s, y + 2 * s, x - 11.5 * s, y - 12 * s);
    ctx.closePath();
    ctx.fill();

    // Flame-like warmth inside the glass.
    const flame = ctx.createRadialGradient(x, y + 1 * s, 0.5 * s, x, y + 1 * s, 10 * s);
    flame.addColorStop(0, rgba([255, 252, 232], 0.95 * glowAmt));
    flame.addColorStop(0.5, rgba(pal.lampGlow, 0.5 * glowAmt));
    flame.addColorStop(1, rgba(pal.lampGlow, 0));
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(x, y + 1 * s, 10 * s, 0, TAU);
    ctx.fill();

    // Thin metal ribs of the lantern.
    ctx.strokeStyle = rgba(pal.lampMetal, 0.75);
    ctx.lineWidth = 1.9 * s;
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 12 * s);
    ctx.quadraticCurveTo(x - 11.5 * s, y + 2 * s, x - 9 * s, y + 13 * s);
    ctx.moveTo(x + 12 * s, y - 12 * s);
    ctx.quadraticCurveTo(x + 11.5 * s, y + 2 * s, x + 9 * s, y + 13 * s);
    ctx.stroke();

    // Base plate.
    ctx.fillStyle = rgba(pal.lampMetal);
    ctx.beginPath();
    ctx.moveTo(x - 10.5 * s, y + 13 * s);
    ctx.lineTo(x + 10.5 * s, y + 13 * s);
    ctx.lineTo(x + 12.5 * s, y + 19 * s);
    ctx.lineTo(x - 12.5 * s, y + 19 * s);
    ctx.closePath();
    ctx.fill();

    // Tiny twinkle of the flame, like a living light.
    const flick = 0.72 + 0.28 * Math.sin(time * 6.3) * Math.sin(time * 2.1 + 1.4);
    ctx.fillStyle = rgba([255, 250, 228], 0.7 * flick * mix);
    ctx.beginPath();
    ctx.arc(x + 0.5 * s, y + 0.5 * s, 2.6 * s * flick, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  /* ---------------- Field ---------------- */

  function drawField(ctx, L, pal, time, mix) {
    const { W, H, horizon, S: s } = L;
    const g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, rgba(pal.fieldFar));
    g.addColorStop(0.42, rgba(pal.fieldMid));
    g.addColorStop(1, rgba(pal.fieldNear));
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, W, H - horizon);

    // Soft warm/cool light falling across the snowfield from above.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, W, H - horizon);
    ctx.clip();

    softEllipse(ctx, W * 0.22, horizon + 70 * s, W * 0.42, H * 0.32, pal.sunHalo, 0.3 * (1 - mix));
    softEllipse(ctx, W * 0.8, horizon + 50 * s, W * 0.3, H * 0.24, pal.moonGlow, 0.13 * mix);

    // Rolling drifts: light crests and soft blue hollows.
    softEllipse(ctx, W * 0.07, H * 1.01, W * 0.34, H * 0.17, pal.driftShade, 0.44);
    softEllipse(ctx, W * 0.52, H * 1.04, W * 0.4, H * 0.15, pal.driftShade, 0.28);
    softEllipse(ctx, W * 0.99, H * 0.93, W * 0.28, H * 0.2, pal.driftShade, 0.36);

    softEllipse(ctx, W * 0.33, H * 0.955, W * 0.26, H * 0.1, pal.driftLight, 0.55);
    softEllipse(ctx, W * 0.71, H * 0.9, W * 0.25, H * 0.095, pal.driftLight, 0.5);
    softEllipse(ctx, W * 0.07, H * 0.78, W * 0.24, H * 0.085, pal.driftLight, 0.36);
    softEllipse(ctx, W * 0.97, H * 0.74, W * 0.2, H * 0.08, pal.driftLight, 0.32);
    softEllipse(ctx, W * 0.52, H * 0.755, W * 0.3, H * 0.07, pal.driftLight, 0.38);

    // Warm pool under the lantern in the evening.
    if (mix > 0.01) {
      softEllipse(ctx, L.lamp.x - 30 * s, L.lamp.baseY + 12 * s, 330 * s, 96 * s, pal.warmPool, 0.3 * mix);
    }

    // Haze right at the horizon.
    const haze = ctx.createLinearGradient(0, horizon, 0, horizon + 64 * s);
    haze.addColorStop(0, rgba(pal.skyLine, 0.62));
    haze.addColorStop(1, rgba(pal.skyLine, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon, W, 64 * s);
    ctx.restore();

    // Twinkling crystals on the snow surface.
    for (const sp of L.sparkles) {
      const tw = Math.max(0, Math.sin(time * sp.speed + sp.phase));
      const alpha = (0.16 + 0.7 * tw * tw) * (0.62 + 0.3 * tw);
      const warm = mix > 0.5 && Math.hypot(sp.x - L.lamp.x, sp.y - L.lamp.baseY) < 230 * s;
      drawSpark(ctx, sp.x, sp.y, sp.size, alpha * (warm ? 1.15 : 0.9), rgba(warm ? pal.starSparkle : pal.sparkle, 1));
    }
  }

  /* ---------------- Back layer ---------------- */

  function drawBack(ctx, L, pal, time, mix) {
    const { W, H, horizon, S: s } = L;

    drawSky(ctx, L, pal, time, mix);

    // Mountains: two layers of quiet snowy ridges.
    const m1Top = pal.mountFar;
    const m1Bot = mixRgb(pal.mountFar, pal.skyLow, 0.55);
    drawRidge(ctx, L, pal, m1Top, m1Bot, 2 * s, H * 0.15, 1.25, pal.mountFarSnow, 0.4);

    const m2Top = pal.mountMid;
    const m2Bot = mixRgb(pal.mountMid, pal.skyLow, 0.38);
    drawRidge(ctx, L, pal, m2Top, m2Bot, 14 * s, H * 0.092, 4.2, pal.mountMidSnow, 0.5);

    // Far line of small firs.
    drawForest(ctx, L, pal, L.farTrees, pal.forestFar, pal.forestFarSnow, 0.84, false);

    // Snowfield.
    drawField(ctx, L, pal, time, mix);

    // Middle row of firs standing on the field.
    drawForest(ctx, L, pal, L.midTrees, pal.forestMid, pal.forestMidSnow, 0.92, true);

    // Cozy cabin on the left.
    drawCabin(ctx, L, pal, time, mix);

    // Tall framing firs near the edges.
    drawForest(ctx, L, pal, L.nearTrees, pal.forestNear, pal.forestNearSnow, 1, true);

    // Lantern on the right.
    drawLamp(ctx, L, pal, time, mix);

    // Flakes far behind the gameplay objects.
    drawFlakes(ctx, L, pal, false);
  }

  function drawFront(ctx, L, pal, time, mix, flakeFactor) {
    drawFlakes(ctx, L, pal, true, flakeFactor);
  }

  /* Heavy, unchanging layers. Painted once per theme into an offscreen canvas. */
  function drawBackCached(ctx, L, pal, mix) {
    const { H, S: s } = L;
    drawSky(ctx, L, pal, 0, mix);

    const m1Top = pal.mountFar;
    const m1Bot = mixRgb(pal.mountFar, pal.skyLow, 0.55);
    drawRidge(ctx, L, pal, m1Top, m1Bot, 2 * s, H * 0.15, 1.25, pal.mountFarSnow, 0.4);

    const m2Top = pal.mountMid;
    const m2Bot = mixRgb(pal.mountMid, pal.skyLow, 0.38);
    drawRidge(ctx, L, pal, m2Top, m2Bot, 14 * s, H * 0.092, 4.2, pal.mountMidSnow, 0.5);

    drawForest(ctx, L, pal, L.farTrees, pal.forestFar, pal.forestFarSnow, 0.84, false);
    drawField(ctx, L, pal, 0, mix);
    drawForest(ctx, L, pal, L.midTrees, pal.forestMid, pal.forestMidSnow, 0.92, true);
    drawCabin(ctx, L, pal, 0, mix, false);
    // Framing firs and the lantern body are static as well.
    drawForest(ctx, L, pal, L.nearTrees, pal.forestNear, pal.forestNearSnow, 1, true);
    drawLamp(ctx, L, pal, 0, mix);
  }

  /* Lively layers painted over the cached background every frame. */
  function drawBackMotion(ctx, L, pal, time, mix, flakeFactor) {
    const s = L.S;
    drawSmoke(ctx, L.cabin, s * 0.98, pal, time, mix);
    drawFlakes(ctx, L, pal, false, flakeFactor);
  }

  function drawWarmGlow(ctx, L, pal, mix) {
    if (mix <= 0.01) return;
    const { W, H, S: s } = L;
    const x = L.lamp.x;
    const y = L.lamp.y;
    const r = 390 * s;
    const g = ctx.createRadialGradient(x, y, 6 * s, x, y, r);
    g.addColorStop(0, rgba(pal.lampGlow, 0.34 * mix));
    g.addColorStop(0.42, rgba(pal.lampGlow, 0.14 * mix));
    g.addColorStop(1, rgba(pal.lampGlow, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawVignette(ctx, L, pal, mix) {
    const { W, H } = L;
    const rIn = Math.min(W, H) * 0.46;
    const rOut = Math.hypot(W, H) * 0.62;
    const g = ctx.createRadialGradient(W * 0.52, H * 0.5, rIn, W * 0.52, H * 0.5, rOut);
    g.addColorStop(0, rgba(pal.vignette, 0));
    g.addColorStop(1, rgba(pal.vignette, 0.1 + 0.3 * mix));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  S.Scene = {
    buildLayout: buildLayout,
    updateFlakes: updateFlakes,
    drawFlakes: drawFlakes,
    drawBack: drawBack,
    drawBackCached: drawBackCached,
    drawBackMotion: drawBackMotion,
    drawFront: drawFront,
    drawWarmGlow: drawWarmGlow,
    drawVignette: drawVignette,
    drawSpark: drawSpark,
    softEllipse: softEllipse,
    rgba: rgba,
    mixRgb: mixRgb
  };
})();
