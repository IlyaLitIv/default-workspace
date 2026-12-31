/* Main game: state machine, dragging physics, stacking, particles, trails and HUD. */
(function () {
  'use strict';
  const S = window.Snowman;
  const TAU = S.TAU;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const themeBtn = document.getElementById('themeBtn');
  const themeLabel = document.getElementById('themeLabel');
  const soundBtn = document.getElementById('soundBtn');
  const soundLabel = document.getElementById('soundLabel');
  const resetBtn = document.getElementById('resetBtn');
  const hintText = document.getElementById('hintText');
  const pipEls = Array.from(document.querySelectorAll('#pips .pip'));
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const audio = new S.SnowAudio();

  const HINTS = {
    idle0: 'Зажмите снежный ком и потяните по полю — шар начнёт расти.',
    drag0: 'Катайте шар по снегу: чем дальше он катится, тем больше становится.',
    drag1: 'Отлично! Теперь скатайте шар поменьше — для середины снеговика.',
    drag2: 'Остался последний, самый маленький шар — для головы.',
    ready0: 'Большой шар готов! Тащите его к снежной лунке и отпустите кнопку.',
    ready1: 'Средний шар готов! Тащите его к снеговику и отпустите — он встанет сверху.',
    ready2: 'Верхний шар готов! Тащите его к снеговику и отпустите — он займёт место головы.',
    release0: 'Отпустите кнопку — и шар встанет в снежную лунку.',
    releaseUp: 'Отпустите кнопку — и шар поднимется на снеговика.',
    tooSmall: 'Шар ещё маловат — покатайте его по снегу подольше.',
    installing: 'Шар ложится на место…',
    between1: 'Нижний шар на месте! Скатайте следующий — поменьше.',
    between2: 'Средний шар встал! Остался самый маленький — для головы.',
    finale: 'Ещё мгновение — и снеговик оживёт…',
    done: 'Снеговик готов! Полюбуйтесь им или нажмите «Заново», чтобы слепить нового.',
    idle1: 'Скатайте средний шар: зажмите его и потяните по снегу — он вырастет.',
    idle2: 'Остался верхний шар — самый маленький. Зажмите его и покатайте по снегу.'
  };

  const state = {
    W: 0,
    H: 0,
    dpr: 1,
    L: null,
    time: 0,
    lastTs: 0,
    theme: 'day',
    mix: 0,
    mixTarget: 0,
    phase: 'rolling',
    stage: 0,
    activeBall: null,
    planted: [null, null, null],
    installing: false,
    nextSpawnAt: 0,
    dragging: false,
    pointerId: null,
    pointer: { x: 0, y: 0 },
    grabOffset: { x: 0, y: 0 },
    trails: [],
    currentTrail: null,
    particles: [],
    sprayAcc: 0,
    hintKey: '',
    nudgeUntil: 0,
    decor: makeDecor(),
    nextAmbient: 0,
    ambientUntil: 0,
    trailEpoch: 0,
    qualityLevel: 0,
    quality: { dprCap: 1.5, flakeFactor: 1, particleFactor: 1, maxParticles: 260 },
    perf: { ema: 16.7, slow: 0, grace: 2.0, cooldown: 0 },
    hoverCursor: 'default'
  };

  function makeDecor() {
    return {
      startTime: null,
      eyesRaw: 0,
      noseRaw: 0,
      armLRaw: 0,
      armRRaw: 0,
      ev: { face: false, nose: false, armL: false, armR: false, chime: false, done: false }
    };
  }

  const rgba = S.Scene.rgba;

  const THEME_KEYS = ['day', 'evening'];
  const THEME_PAL = { day: S.mixThemes(0), evening: S.mixThemes(1) };

  // Automatic quality levels. No UI switch: the game starts at the highest
  // sane pixel ratio and steps down only if the frame rate stays low.
  const QUALITY_LEVELS = [
    { dprCap: 1.5, flakeFactor: 1, particleFactor: 1, maxParticles: 260 },
    { dprCap: 1.0, flakeFactor: 0.65, particleFactor: 0.6, maxParticles: 160 },
    { dprCap: 1.0, flakeFactor: 0.4, particleFactor: 0.35, maxParticles: 90 }
  ];

  /* ---------------- Render caches ---------------- */

  const backCaches = {
    day: { canvas: null, key: '' },
    evening: { canvas: null, key: '' }
  };
  const trailLayers = {
    day: { canvas: null, key: '' },
    evening: { canvas: null, key: '' }
  };
  const ballSprites = new Map();
  const decorSprites = new Map();
  const overlaySprites = { key: '', glow: null, vignetteDay: null, vignetteEvening: null };
  let puffSprite = null;

  function clearRenderCaches() {
    backCaches.day.key = '';
    backCaches.evening.key = '';
    trailLayers.day.key = '';
    trailLayers.evening.key = '';
    ballSprites.clear();
    decorSprites.clear();
    overlaySprites.key = '';
  }

  /* Painted background for one fixed theme. Both are kept ready for crossfades. */
  function ensureBackCache(themeKey) {
    const W = state.W;
    const H = state.H;
    const dpr = state.dpr;
    const c = backCaches[themeKey];
    const key = W + 'x' + H + '@' + dpr + '|' + themeKey;
    if (c.canvas && c.key === key) return c.canvas;
    if (!c.canvas) c.canvas = document.createElement('canvas');
    if (c.canvas.width !== canvas.width || c.canvas.height !== canvas.height) {
      c.canvas.width = canvas.width;
      c.canvas.height = canvas.height;
    }
    const bc = c.canvas.getContext('2d');
    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.clearRect(0, 0, c.canvas.width, c.canvas.height);
    bc.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.Scene.drawBackCached(bc, state.L, THEME_PAL[themeKey], themeKey === 'day' ? 0 : 1);
    c.key = key;
    return c.canvas;
  }

  /* Low-resolution overlay sprites: a soft lantern glow and two vignettes. */
  function ensureOverlaySprites() {
    const W = state.W;
    const H = state.H;
    const key = W + 'x' + H;
    if (overlaySprites.key === key) return;
    overlaySprites.key = key;

    if (!overlaySprites.glow) {
      const gc = document.createElement('canvas');
      gc.width = 256;
      gc.height = 256;
      const g = gc.getContext('2d');
      const grad = g.createRadialGradient(128, 128, 2, 128, 128, 128);
      grad.addColorStop(0, rgba(THEME_PAL.evening.lampGlow, 0.34));
      grad.addColorStop(0.42, rgba(THEME_PAL.evening.lampGlow, 0.14));
      grad.addColorStop(1, rgba(THEME_PAL.evening.lampGlow, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
      overlaySprites.glow = gc;
    }

    function makeVignette(themeKey) {
      const wi = 512;
      const hi = Math.max(64, Math.round(512 * H / W));
      const vc = document.createElement('canvas');
      vc.width = wi;
      vc.height = hi;
      const g = vc.getContext('2d');
      const rIn = Math.min(wi, hi) * 0.46;
      const rOut = Math.hypot(wi, hi) * 0.62;
      const grad = g.createRadialGradient(wi * 0.52, hi * 0.5, rIn, wi * 0.52, hi * 0.5, rOut);
      const pal = THEME_PAL[themeKey];
      grad.addColorStop(0, rgba(pal.vignette, 0));
      grad.addColorStop(1, rgba(pal.vignette, themeKey === 'day' ? 0.1 : 0.4));
      g.fillStyle = grad;
      g.fillRect(0, 0, wi, hi);
      return vc;
    }
    overlaySprites.vignetteDay = makeVignette('day');
    overlaySprites.vignetteEvening = makeVignette('evening');
  }

  function getPuffSprite() {
    if (puffSprite) return puffSprite;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    puffSprite = c;
    return puffSprite;
  }

  /* A planted snowball (with its seam collar) baked once per theme and DPR. */
  function getBallSprite(b, themeKey) {
    const key = b.uid + '|' + themeKey + '|' + state.dpr;
    let sp = ballSprites.get(key);
    if (sp) return sp;
    const r = b.r;
    const pad = Math.ceil(r * 1.42);
    const sizeCss = pad * 2;
    const px = Math.max(4, Math.ceil(sizeCss * state.dpr));
    const cvs = document.createElement('canvas');
    cvs.width = px;
    cvs.height = px;
    const c = cvs.getContext('2d');
    c.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const proxy = Object.create(b);
    proxy.x = pad;
    proxy.y = pad;
    const pal = THEME_PAL[themeKey];
    S.drawBall(c, proxy, pal, {
      time: 0,
      mix: themeKey === 'evening' ? 1 : 0,
      S: state.L.S,
      groundShadow: b.stage === 0,
      ao: b.stage > 0,
      flatten: b.stage === 0,
      squash: false
    });
    if (b.stage > 0) S.drawCollar(c, proxy, pal, 1);
    sp = { canvas: cvs, pad: pad, sizeCss: sizeCss };
    ballSprites.set(key, sp);
    return sp;
  }

  function drawPlantedBall(ctx2, b, mix) {
    // Build both variants once so a later day/evening switch is just a crossfade.
    const spDay = getBallSprite(b, 'day');
    const spEve = getBallSprite(b, 'evening');
    ctx2.save();
    if (b.bounceActive) {
      const t = b.bounceT;
      const env = Math.exp(-t * 7.2);
      const sy = 1 - 0.135 * env * Math.cos(t * 23);
      const sx = 1 + 0.085 * env * Math.cos(t * 23);
      const wobble = 2.2 * env * Math.sin(t * 17) * state.L.S;
      ctx2.translate(b.x + wobble, b.y + b.r * 0.62);
      ctx2.scale(sx, sy);
      ctx2.translate(-b.x, -(b.y + b.r * 0.62));
    }
    const draw = function (sp, alpha) {
      ctx2.globalAlpha = alpha;
      ctx2.drawImage(sp.canvas, b.x - sp.pad, b.y - sp.pad, sp.sizeCss, sp.sizeCss);
    };
    if (mix <= 0.001) draw(spDay, 1);
    else if (mix >= 0.999) draw(spEve, 1);
    else {
      draw(spDay, 1 - mix);
      draw(spEve, mix);
    }
    ctx2.restore();
  }

  /* Arms, bead eyes and the carrot baked into a theme-specific decoration layer. */
  function getDecorSprite(mid, top, themeKey) {
    const key = mid.uid + '|' + top.uid + '|' + themeKey + '|' + state.dpr;
    let sp = decorSprites.get(key);
    if (sp) return sp;
    const Rm = mid.r;
    const left = Math.min(top.x - 1.8 * top.r, mid.x - 2.7 * Rm);
    const right = Math.max(top.x + 1.6 * top.r, mid.x + 2.7 * Rm);
    const topY = Math.min(top.y - 1.3 * top.r, mid.y - 1.05 * Rm);
    const bottomY = mid.y + 0.65 * Rm;
    const w = Math.max(4, Math.ceil(right - left));
    const h = Math.max(4, Math.ceil(bottomY - topY));
    const cvs = document.createElement('canvas');
    cvs.width = Math.max(2, Math.round(w * state.dpr));
    cvs.height = Math.max(2, Math.round(h * state.dpr));
    const c = cvs.getContext('2d');
    c.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    c.translate(-left, -topY);
    const pal = THEME_PAL[themeKey];
    S.Decor.drawArms(c, mid, pal, { leftP: 1, rightP: 1, time: 0 });
    S.Decor.drawFace(c, top, pal, { mix: themeKey === 'evening' ? 1 : 0, eyesP: 1, noseP: 1 });
    sp = { canvas: cvs, left: left, topY: topY, w: w, h: h };
    decorSprites.set(key, sp);
    return sp;
  }

  function drawDecorations(ctx2, pal, mix, time) {
    const mid = state.planted[1];
    const top = state.planted[2];
    const d = state.decor;
    if (!mid || !top || d.startTime === null) return;
    if (d.ev.done) {
      const spDay = getDecorSprite(mid, top, 'day');
      const spEve = getDecorSprite(mid, top, 'evening');
      ctx2.save();
      const draw = function (sp, alpha) {
        ctx2.globalAlpha = alpha;
        ctx2.drawImage(sp.canvas, sp.left, sp.topY, sp.w, sp.h);
      };
      if (mix <= 0.001) draw(spDay, 1);
      else if (mix >= 0.999) draw(spEve, 1);
      else {
        draw(spDay, 1 - mix);
        draw(spEve, mix);
      }
      ctx2.restore();
      return;
    }
    // Short appearance animation: drawn live for ~1.4 seconds.
    S.Decor.drawArms(ctx2, mid, pal, {
      leftP: S.easeOutBack(d.armLRaw),
      rightP: S.easeOutBack(d.armRRaw),
      time: time
    });
    S.Decor.drawFace(ctx2, top, pal, {
      mix: mix,
      eyesP: d.eyesRaw,
      noseP: S.easeOutBack(d.noseRaw)
    });
  }

  function drawWarmGlowSprite(ctx2, L, mix) {
    if (mix <= 0.01) return;
    ensureOverlaySprites();
    const r = 390 * L.S;
    ctx2.save();
    ctx2.globalCompositeOperation = 'screen';
    ctx2.globalAlpha = mix;
    ctx2.drawImage(overlaySprites.glow, L.lamp.x - r, L.lamp.y - r, r * 2, r * 2);
    ctx2.restore();
  }

  function drawVignetteSprites(ctx2, mix) {
    ensureOverlaySprites();
    const W = state.W;
    const H = state.H;
    ctx2.save();
    if (mix <= 0.001) {
      ctx2.drawImage(overlaySprites.vignetteDay, 0, 0, W, H);
    } else if (mix >= 0.999) {
      ctx2.drawImage(overlaySprites.vignetteEvening, 0, 0, W, H);
    } else {
      ctx2.globalAlpha = 1 - mix;
      ctx2.drawImage(overlaySprites.vignetteDay, 0, 0, W, H);
      ctx2.globalAlpha = mix;
      ctx2.drawImage(overlaySprites.vignetteEvening, 0, 0, W, H);
    }
    ctx2.restore();
  }

  /* ---------------- Geometry ---------------- */

  function seatFor(stage, r) {
    const L = state.L;
    if (stage === 0) {
      return { x: L.snowmanX, y: L.groundY - r * 0.93 };
    }
    const lower = state.planted[stage - 1];
    if (!lower) return { x: L.snowmanX, y: L.groundY - r * 0.93 };
    const sink = stage === 1 ? 0.12 : 0.125;
    const dist = lower.r + r * (1 - sink);
    const dx = (stage === 1 ? 1 : -1) * lower.r * 0.03;
    const dy = Math.sqrt(Math.max(1, dist * dist - dx * dx));
    return { x: lower.x + dx, y: lower.y - dy };
  }

  /* Where does the rolling ball have to go to be installed? */
  function getDock(ball) {
    if (ball.stage === 0) {
      const seat = seatFor(0, ball.r);
      const d = Math.hypot(ball.x - seat.x, ball.y - seat.y);
      const snap = state.L.S * 72 + ball.r * 0.36;
      return { seat: seat, armed: d <= snap, near: d <= snap * 1.42, proximity: 1 - d / (snap * 1.42) };
    }
    const L = state.L;
    const seat = seatFor(ball.stage, ball.r);
    const cx = L.snowmanX;
    const cy = L.groundY - L.readyRadii[0] * 0.66;
    const rx = L.readyRadii[0] * 1.52 + ball.r * 0.24;
    const ry = L.readyRadii[0] * 1.98;
    const nd = Math.hypot((ball.x - cx) / rx, (ball.y - cy) / ry);
    return { seat: seat, armed: nd <= 1.0, near: nd <= 1.38, proximity: 1 - nd / 1.38 };
  }

  function clampBall(b) {
    const L = state.L;
    const s = L.S;
    const minX = s * 38 + b.r;
    const maxX = L.W - s * 38 - b.r;
    const minY = L.horizon + s * 76 + b.r * 0.42;
    const maxY = L.H - s * 86 - b.r * 0.935;
    if (b.x < minX) { b.x = minX; if (b.vx < 0) b.vx = 0; }
    else if (b.x > maxX) { b.x = maxX; if (b.vx > 0) b.vx = 0; }
    if (b.y < minY) { b.y = minY; if (b.vy < 0) b.vy = 0; }
    else if (b.y > maxY) { b.y = maxY; if (b.vy > 0) b.vy = 0; }
  }

  /* ---------------- HUD ---------------- */

  function computeHintKey() {
    const b = state.activeBall;
    if (state.time < state.nudgeUntil) return 'tooSmall';
    if (state.phase === 'installing') return 'installing';
    if (state.phase === 'between') return state.stage === 0 ? 'between1' : 'between2';
    if (state.phase === 'celebrating') return 'finale';
    if (state.phase === 'ready') return 'done';
    if (b && b.ready) {
      if (state.dragging) {
        const dock = getDock(b);
        if (dock.armed) return b.stage === 0 ? 'release0' : 'releaseUp';
      }
      return 'ready' + b.stage;
    }
    if (state.dragging && b) return 'drag' + b.stage;
    if (b && b.stage > 0) return 'idle' + b.stage;
    return 'idle0';
  }

  function updateHint(force) {
    const key = computeHintKey();
    if (!force && key === state.hintKey) return;
    state.hintKey = key;
    const text = HINTS[key] || HINTS.idle0;
    hintText.textContent = text;
    hintText.classList.remove('swap');
    // Restart the tiny text transition.
    void hintText.offsetWidth;
    hintText.classList.add('swap');
  }

  function nudgeTooSmall() {
    state.nudgeUntil = state.time + 2.4;
    updateHint(true);
  }

  function updatePips(justDoneIndex) {
    pipEls.forEach(function (pip, i) {
      const done = !!state.planted[i];
      pip.classList.toggle('is-done', done);
      pip.classList.toggle('is-current', !done && state.stage === i && (state.phase === 'rolling' || state.phase === 'between' || state.phase === 'installing'));
      if (!done) pip.classList.remove('is-just-done');
      if (justDoneIndex === i && done) {
        pip.classList.remove('is-just-done');
        void pip.offsetWidth;
        pip.classList.add('is-just-done');
      }
    });
  }

  function applyThemeToDom() {
    const evening = state.theme === 'evening';
    document.body.dataset.theme = state.theme;
    state.mixTarget = evening ? 1 : 0;
    themeLabel.textContent = evening ? 'Вечер' : 'День';
    themeBtn.setAttribute('aria-label', evening ? 'Время суток: вечер. Переключить на день' : 'Время суток: день. Переключить на вечер');
    themeBtn.title = evening ? 'Переключить на день' : 'Переключить на вечер';
    if (themeMeta) themeMeta.setAttribute('content', evening ? '#0d1b3f' : '#bfe2f5');
  }

  function applySoundToDom() {
    const on = audio.enabled;
    soundBtn.classList.toggle('is-muted', !on);
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', on ? 'Звук включён. Отключить звук' : 'Звук отключён. Включить звук');
    soundLabel.textContent = on ? 'Звук' : 'Без звука';
  }

  /* ---------------- Snowballs ---------------- */

  function spawnBall(stage, initial) {
    const L = state.L;
    state.stage = stage;
    state.phase = 'rolling';
    state.installing = false;
    state.dragging = false;
    state.pointerId = null;
    const startR = L.startRadii[stage];
    const spawn = L.spawns[stage];
    const seed = (Math.random() * 0x7fffffff) | 0;
    const ball = new S.Snowball(stage, spawn.x, spawn.y, startR, seed);
    ball.startR = startR;
    ball.readyR = L.readyRadii[stage];
    ball.maxR = ball.readyR * L.maxFactor;
    ball.growthRate = (ball.readyR - ball.startR) / L.rollDistances[stage];
    ball.ready = false;
    ball.bornT = 0;
    ball.vx = 0;
    ball.vy = 0;
    clampBall(ball);
    state.activeBall = ball;
    state.currentTrail = { points: [{ x: ball.x, y: ball.y, r: ball.r }] };
    state.trails.push(state.currentTrail);
    state.sprayAcc = 0;
    state.nudgeUntil = 0;
    if (!initial) {
      audio.playPoof();
      spawnArrivalPoof(ball);
      ball.bornT = 0;
    }
    updatePips();
    updateHint();
    updateCursor();
  }

  function startDrag(px, py, pointerId) {
    const b = state.activeBall;
    if (!b || state.phase !== 'rolling') return false;
    const pad = 24 * state.L.S;
    if (!b.hitTest(px, py, pad)) return false;
    state.dragging = true;
    state.pointerId = pointerId;
    state.pointer.x = px;
    state.pointer.y = py;
    state.grabOffset.x = b.x - px;
    state.grabOffset.y = b.y - py;
    state.nudgeUntil = 0;
    state.sprayAcc = 0;
    try { canvas.setPointerCapture(pointerId); } catch (err) { /* ignore */ }
    audio.unlock();
    audio.startRoll();
    updateCursor();
    updateHint();
    return true;
  }

  function endDrag(px, py, allowInstall) {
    if (!state.dragging) return;
    const b = state.activeBall;
    state.dragging = false;
    const wasId = state.pointerId;
    state.pointerId = null;
    if (wasId !== null) {
      try { canvas.releasePointerCapture(wasId); } catch (err) { /* ignore */ }
    }
    audio.stopRoll();
    if (!b) { updateHint(); updateCursor(); return; }
    if (allowInstall && b.ready) {
      const dock = getDock(b);
      if (dock.armed) {
        startInstall(b);
        return;
      }
    }
    // Helpful nudge when a ball is dropped at the snowman while still too small.
    const dock = getDock(b);
    if (!b.ready && dock.proximity > 0.45) {
      nudgeTooSmall();
    }
    updateHint();
    updateCursor();
  }

  function startInstall(b) {
    state.dragging = false;
    state.phase = 'installing';
    state.installing = true;
    audio.stopRoll();
    const L = state.L;
    const s = L.S;
    const seat = seatFor(b.stage, b.r);
    const lift = (b.stage === 0 ? 36 : 64) * s;
    const hover = { x: seat.x, y: seat.y - lift };
    b.vx = 0;
    b.vy = 0;
    b.install = {
      phase: 'move',
      t: 0,
      moveDur: 0.32,
      start: { x: b.x, y: b.y },
      hover: hover,
      seat: seat,
      vy: 0
    };
    updateHint();
    updateCursor();
  }

  function updateInstall(dt) {
    const b = state.activeBall;
    if (!b || !b.install) return;
    const ins = b.install;
    const L = state.L;
    const s = L.S;
    if (ins.phase === 'move') {
      ins.t += dt;
      const u = S.clamp(ins.t / ins.moveDur, 0, 1);
      const e = S.easeInOutCubic(u);
      b.x = S.lerp(ins.start.x, ins.hover.x, e);
      b.y = S.lerp(ins.start.y, ins.hover.y, e) - Math.sin(u * Math.PI) * 16 * s;
      // Keep an eye on the landing point in case the ball grew meanwhile.
      const seat = seatFor(b.stage, b.r);
      ins.seat = seat;
      ins.hover = { x: seat.x, y: seat.y - (b.stage === 0 ? 36 : 64) * s };
      if (u >= 1) {
        b.x = ins.hover.x;
        b.y = ins.hover.y;
        ins.phase = 'fall';
        ins.t = 0;
        ins.vy = 0;
      }
    } else if (ins.phase === 'fall') {
      ins.vy += 2700 * s * dt;
      b.y += ins.vy * dt;
      if (b.y >= ins.seat.y) {
        b.x = ins.seat.x;
        b.y = ins.seat.y;
        landBall(b);
      }
    }
  }

  function landBall(b) {
    const L = state.L;
    b.install = null;
    b.vx = 0;
    b.vy = 0;
    b.bounceActive = true;
    b.bounceT = 0;
    b.settled = true;
    state.planted[b.stage] = b;
    state.activeBall = null;
    state.installing = false;
    state.phase = b.stage === 2 ? 'celebrating' : 'between';
    audio.playPlace(b.stage);
    spawnLandingBurst(b);
    updatePips(b.stage);
    if (b.stage === 2) {
      state.decor = makeDecor();
      state.decor.startTime = state.time;
      state.nextAmbient = state.time + 0.25;
      state.ambientUntil = state.time + 7;
      updateHint();
    } else {
      state.nextSpawnAt = state.time + 0.62;
      updateHint();
    }
    updateCursor();
  }

  /* ---------------- Trails ---------------- */

  function addTrailPoint(b) {
    const tr = state.currentTrail;
    if (!tr) return;
    const pts = tr.points;
    const last = pts[pts.length - 1];
    const minDist = Math.max(6, b.r * 0.08);
    if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= minDist) {
      pts.push({ x: b.x, y: b.y, r: b.r });
      if (pts.length > 900) pts.shift();
    }
  }

  function drawTrailRibbon(ctx2, pts, factor, color, alpha) {
    const n = pts.length;
    if (n === 0) return;
    const left = [];
    const right = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const len = Math.hypot(tx, ty);
      if (len < 0.0001) { tx = 1; ty = 0; }
      else { tx /= len; ty /= len; }
      const nx = -ty;
      const ny = tx;
      const hw = Math.max(1.2, p.r * factor);
      left.push({ x: p.x + nx * hw, y: p.y + ny * hw });
      right.push({ x: p.x - nx * hw, y: p.y - ny * hw });
    }
    ctx2.save();
    ctx2.fillStyle = rgba(color, alpha);
    ctx2.beginPath();
    if (n === 1) {
      const p = pts[0];
      ctx2.ellipse(p.x, p.y + p.r * 0.55, p.r * factor, p.r * factor * 0.35, 0, 0, TAU);
    } else {
      ctx2.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < n; i++) {
        const a = left[i - 1];
        const b2 = left[i];
        ctx2.quadraticCurveTo(a.x, a.y, (a.x + b2.x) / 2, (a.y + b2.y) / 2);
      }
      ctx2.lineTo(left[n - 1].x, left[n - 1].y);
      ctx2.lineTo(right[n - 1].x, right[n - 1].y);
      for (let i = n - 2; i >= 0; i--) {
        const a = right[i + 1];
        const b2 = right[i];
        ctx2.quadraticCurveTo(a.x, a.y, (a.x + b2.x) / 2, (a.y + b2.y) / 2);
      }
      ctx2.lineTo(right[0].x, right[0].y);
      ctx2.closePath();
    }
    ctx2.fill();
    ctx2.restore();
  }

  function renderTrailGeometry(ctx2, tr, pal, s) {
    const pts = tr.points;
    if (!pts.length) return;
    // Feathered pressed-snow track made of several soft vector layers.
    // No Canvas blur filter: it was the main cause of frame drops on HiDPI screens.
    drawTrailRibbon(ctx2, pts, 0.50, pal.trail, 0.055);
    drawTrailRibbon(ctx2, pts, 0.46, pal.trail, 0.07);
    drawTrailRibbon(ctx2, pts, 0.42, pal.trail, 0.075);
    drawTrailRibbon(ctx2, pts, 0.37, pal.trail, 0.08);
    drawTrailRibbon(ctx2, pts, 0.31, pal.trailDeep, 0.085);
    drawTrailRibbon(ctx2, pts, 0.22, pal.trailDeep, 0.085);
    drawTrailRibbon(ctx2, pts, 0.12, pal.trailDeep, 0.09);
  }

  /* Finished tracks are baked per theme; during a day/evening crossfade both
     already painted layers are simply blended with alpha. */
  function ensureTrailLayer(themeKey, staticTrails, key) {
    const layer = trailLayers[themeKey];
    if (layer.canvas && layer.key === key) return layer.canvas;
    if (!layer.canvas) layer.canvas = document.createElement('canvas');
    if (layer.canvas.width !== canvas.width || layer.canvas.height !== canvas.height) {
      layer.canvas.width = canvas.width;
      layer.canvas.height = canvas.height;
    }
    const tc = layer.canvas.getContext('2d');
    tc.setTransform(1, 0, 0, 1, 0, 0);
    tc.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    tc.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const pal = THEME_PAL[themeKey];
    const s = state.L.S;
    for (const tr of staticTrails) renderTrailGeometry(tc, tr, pal, s);
    layer.key = key;
    return layer.canvas;
  }

  function drawTrails(ctx2, pal) {
    const s = state.L.S;
    const live = (state.phase === 'rolling' && state.activeBall) ? state.currentTrail : null;
    const staticTrails = live ? state.trails.slice(0, -1) : state.trails;
    if (staticTrails.length) {
      const key = [state.W, state.H, state.dpr, state.trailEpoch, staticTrails.length, staticTrails.map(function (t) { return t.points.length; }).join('.')].join('|');
      const dayCanvas = ensureTrailLayer('day', staticTrails, key);
      const eveCanvas = ensureTrailLayer('evening', staticTrails, key);
      const W = state.W;
      const H = state.H;
      if (state.mix <= 0.001) {
        ctx2.drawImage(dayCanvas, 0, 0, W, H);
      } else if (state.mix >= 0.999) {
        ctx2.drawImage(eveCanvas, 0, 0, W, H);
      } else {
        ctx2.save();
        ctx2.globalAlpha = 1 - state.mix;
        ctx2.drawImage(dayCanvas, 0, 0, W, H);
        ctx2.globalAlpha = state.mix;
        ctx2.drawImage(eveCanvas, 0, 0, W, H);
        ctx2.restore();
      }
    }
    if (live) renderTrailGeometry(ctx2, live, pal, s);
  }

  /* ---------------- Particles ---------------- */

  function addParticle(p) {
    if (state.particles.length >= state.quality.maxParticles) return;
    state.particles.push(p);
  }

  function puff(x, y, vx, vy, r, life, colorKey, alpha, gravity, drag) {
    addParticle({
      type: 'puff', x: x, y: y, vx: vx, vy: vy, r: r, life: life, maxLife: life,
      colorKey: colorKey || 'snowLight', alpha: alpha === undefined ? 0.75 : alpha,
      gravity: gravity === undefined ? 260 : gravity, drag: drag === undefined ? 1.4 : drag
    });
  }

  function spark(x, y, vx, vy, size, life, colorKey, alpha, gravity) {
    addParticle({
      type: 'spark', x: x, y: y, vx: vx, vy: vy, size: size, life: life, maxLife: life,
      colorKey: colorKey || 'starSparkle', alpha: alpha === undefined ? 0.95 : alpha,
      gravity: gravity === undefined ? 40 : gravity, drag: 1.1,
      phase: Math.random() * TAU, speed: 2 + Math.random() * 3
    });
  }

  function spawnArrivalPoof(b) {
    const s = state.L.S;
    const pf = state.quality.particleFactor;
    const puffCount = Math.max(3, Math.round(6 * pf));
    const sparkCount = Math.max(1, Math.round(3 * pf));
    for (let i = 0; i < puffCount; i++) {
      const a = Math.random() * TAU;
      const d = b.r * (0.3 + Math.random() * 0.75);
      puff(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d * 0.6 + b.r * 0.25,
        Math.cos(a) * (20 + Math.random() * 40) * s, -(8 + Math.random() * 25) * s,
        (4 + Math.random() * 7) * s, 0.45 + Math.random() * 0.4, 'snowLight', 0.75, 80 * s, 1.6);
    }
    for (let i = 0; i < sparkCount; i++) {
      spark(b.x + (Math.random() - 0.5) * b.r, b.y + (Math.random() - 0.5) * b.r, (Math.random() - 0.5) * 30 * s, -(15 + Math.random() * 30) * s, (2.5 + Math.random() * 2.5) * s, 0.5 + Math.random() * 0.4, 'snowGlint', 0.8, 20 * s);
    }
  }

  function emitRollSpray(b, speed) {
    const L = state.L;
    const s = L.S;
    if (speed < 55 * s) return;
    state.sprayAcc += speed * (1 / 60);
    const step = 26 * s;
    if (state.sprayAcc < step) return;
    state.sprayAcc = 0;
    const dirX = speed > 0.001 ? b.vx / speed : 1;
    const dirY = speed > 0.001 ? b.vy / speed : 0;
    const pf = state.quality.particleFactor;
    const count = speed > 380 * s && pf >= 0.8 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const side = (Math.random() - 0.5) * b.r * 1.3;
      const px = b.x - dirX * b.r * 0.62 - dirY * side;
      const py = b.y + b.r * 0.86 + dirX * side * 0.2;
      puff(px, py, -dirX * (30 + Math.random() * 60) * s + (Math.random() - 0.5) * 30 * s,
        -(14 + Math.random() * 34) * s, (2.2 + Math.random() * 4.4) * s,
        0.36 + Math.random() * 0.32, 'snowLight', 0.72, 150 * s, 1.8);
    }
    if (Math.random() < 0.26 * pf) {
      spark(b.x + (Math.random() - 0.5) * b.r, b.y + b.r * 0.6, (Math.random() - 0.5) * 40 * s, -(20 + Math.random() * 30) * s, (1.8 + Math.random() * 2) * s, 0.4 + Math.random() * 0.3, 'snowGlint', 0.8, 30 * s);
    }
  }

  function spawnReadySparkles(b) {
    const s = state.L.S;
    const n = Math.max(4, Math.round(8 * state.quality.particleFactor));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.4;
      const d = b.r + (8 + Math.random() * 20) * s;
      spark(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d,
        Math.cos(a) * 26 * s, Math.sin(a) * 20 * s - 16 * s,
        (2.6 + Math.random() * 3.2) * s, 0.65 + Math.random() * 0.55, 'starSparkle', 0.95, 10 * s);
    }
  }

  function spawnLandingBurst(b) {
    const L = state.L;
    const s = L.S;
    const r = b.r;
    const bottom = b.stage === 0;
    const pf = state.quality.particleFactor;
    const count = bottom ? Math.max(10, Math.round(16 * pf)) : Math.max(9, Math.round(14 * pf));
    for (let i = 0; i < count; i++) {
      let px, py, vx, vy;
      if (bottom) {
        const off = (Math.random() - 0.5) * r * 2.3;
        px = b.x + off;
        py = L.groundY - Math.random() * 8 * s;
        vx = off * 1.5 + (Math.random() - 0.5) * 60 * s;
        vy = -(18 + Math.random() * 105) * s;
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        const off = (0.25 + Math.random() * 0.55) * r * side;
        px = b.x + off;
        py = b.y + r * (0.78 + Math.random() * 0.12);
        vx = off * 2.5 + (Math.random() - 0.5) * 50 * s;
        vy = -(16 + Math.random() * 70) * s;
      }
      puff(px, py, vx, vy, (2.8 + Math.random() * 6.5) * s, 0.48 + Math.random() * 0.55,
        Math.random() < 0.4 ? 'particle' : 'snowLight', 0.8, 260 * s, 1.9);
    }
    const sparkCount = Math.max(3, Math.round(5 * pf));
    for (let i = 0; i < sparkCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const px = b.x + side * (0.4 + Math.random() * 0.7) * r;
      const py = bottom ? L.groundY - 6 * s : b.y + r * 0.82;
      spark(px, py, side * (30 + Math.random() * 70) * s, -(25 + Math.random() * 65) * s,
        (2.4 + Math.random() * 3.2) * s, 0.55 + Math.random() * 0.5, 'starSparkle', 0.92, 70 * s);
    }
  }

  function spawnFinaleSparkles() {
    const L = state.L;
    const s = L.S;
    const cx = L.snowmanX;
    const cy = L.groundY - L.readyRadii[0] * 1.9;
    const pf = state.quality.particleFactor;
    const mainCount = Math.max(6, Math.round(18 * pf));
    const puffCount = Math.max(3, Math.round(8 * pf));
    const topCount = Math.max(1, Math.round(4 * pf));
    for (let i = 0; i < mainCount; i++) {
      const a = Math.random() * TAU;
      const d = Math.random() * L.readyRadii[0] * 2.1;
      const px = cx + Math.cos(a) * d;
      const py = cy + Math.sin(a) * d * 1.05;
      const key = Math.random() < 0.65 ? 'starSparkle' : 'snowGlint';
      spark(px, py, Math.cos(a) * (18 + Math.random() * 55) * s, -(10 + Math.random() * 55) * s,
        (2.6 + Math.random() * 4.6) * s, 0.9 + Math.random() * 1.1, key, 0.95, 18 * s);
    }
    for (let i = 0; i < puffCount; i++) {
      const a = Math.random() * TAU;
      const d = L.readyRadii[0] * (0.5 + Math.random() * 1.35);
      puff(cx + Math.cos(a) * d, cy + Math.sin(a) * d, Math.cos(a) * 26 * s, -(12 + Math.random() * 28) * s,
        (4 + Math.random() * 7) * s, 0.8 + Math.random() * 0.6, 'snowLight', 0.6, 30 * s, 1.2);
    }
    // A few twinkles right by the new face and hands.
    const top = state.planted[2];
    if (top) {
      for (let i = 0; i < topCount; i++) {
        spark(top.x + (Math.random() - 0.5) * top.r * 2.4, top.y + (Math.random() - 0.5) * top.r * 1.8,
          (Math.random() - 0.5) * 36 * s, -(18 + Math.random() * 30) * s,
          (3 + Math.random() * 3) * s, 0.8 + Math.random() * 0.8, 'starSparkle', 0.95, 12 * s);
      }
    }
  }

  function spawnTinySparkAtTop() {
    const top = state.planted[2];
    const mid = state.planted[1];
    const L = state.L;
    const s = L.S;
    if (!top || !mid) return;
    const ch = Math.random();
    let px, py;
    if (ch < 0.5) {
      px = top.x + (Math.random() - 0.5) * top.r * 2.3;
      py = top.y + (Math.random() - 0.5) * top.r * 2;
    } else {
      px = mid.x + (Math.random() - 0.5) * mid.r * 4;
      py = mid.y - (Math.random() * 0.4 + 0.15) * mid.r;
    }
    spark(px, py, (Math.random() - 0.5) * 12 * s, -(5 + Math.random() * 12) * s,
      (1.6 + Math.random() * 2.2) * s, 0.7 + Math.random() * 0.7, Math.random() < 0.7 ? 'starSparkle' : 'snowGlint', 0.85, 2 * s);
  }

  function updateParticles(dt) {
    const list = state.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.vx *= Math.exp(-p.drag * dt);
      p.vy *= Math.exp(-p.drag * 0.35 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function drawParticles(ctx2, pal, time) {
    for (const p of state.particles) {
      const frac = S.clamp(p.life / p.maxLife, 0, 1);
      const color = pal[p.colorKey] || pal.particle;
      if (p.type === 'puff') {
        const a = p.alpha * Math.pow(frac, 0.75);
        const sp = getPuffSprite();
        ctx2.save();
        ctx2.globalAlpha = Math.min(1, a);
        ctx2.drawImage(sp, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        ctx2.restore();
      } else {
        const tw = 0.72 + 0.28 * Math.sin(time * p.speed + p.phase);
        const a = p.alpha * Math.pow(frac, 0.5) * tw;
        S.Scene.drawSpark(ctx2, p.x, p.y, p.size * (0.8 + 0.25 * tw), a, rgba(color, 1));
      }
    }
  }

  /* ---------------- Finale timeline ---------------- */

  function updateDecor() {
    const d = state.decor;
    if (d.startTime !== null) {
      const t = state.time - d.startTime;
      d.eyesRaw = S.clamp(t / 0.34, 0, 1);
      d.noseRaw = S.clamp((t - 0.2) / 0.46, 0, 1);
      d.armLRaw = S.clamp((t - 0.5) / 0.5, 0, 1);
      d.armRRaw = S.clamp((t - 0.66) / 0.5, 0, 1);
      const top = state.planted[2];
      const mid = state.planted[1];
      const s = state.L.S;
      const pf = state.quality.particleFactor;
      const faceSparks = Math.max(3, Math.round(5 * pf));
      const smallPuffs = Math.max(2, Math.round(3 * pf));
      if (!d.ev.face && top) {
        d.ev.face = true;
        for (let i = 0; i < faceSparks; i++) {
          spark(top.x + (Math.random() - 0.5) * top.r * 1.9, top.y + (Math.random() - 0.5) * top.r * 1.5,
            (Math.random() - 0.5) * 28 * s, -(14 + Math.random() * 26) * s,
            (2.6 + Math.random() * 2.4) * s, 0.55 + Math.random() * 0.5, 'starSparkle', 0.9, 12 * s);
        }
      }
      if (!d.ev.nose && t >= 0.2 && top) {
        d.ev.nose = true;
        for (let i = 0; i < smallPuffs; i++) {
          puff(top.x - top.r * 0.3 + (Math.random() - 0.5) * top.r * 0.7, top.y + top.r * 0.05,
            (Math.random() - 0.5) * 30 * s, -(8 + Math.random() * 22) * s,
            (3 + Math.random() * 4) * s, 0.4 + Math.random() * 0.3, 'snowLight', 0.65, 80 * s, 1.6);
        }
      }
      if (!d.ev.armL && t >= 0.5 && mid) {
        d.ev.armL = true;
        for (let i = 0; i < smallPuffs; i++) {
          puff(mid.x - mid.r * 0.95, mid.y + mid.r * 0.02, -(15 + Math.random() * 30) * s, -(10 + Math.random() * 30) * s,
            (3 + Math.random() * 5) * s, 0.4 + Math.random() * 0.3, 'snowLight', 0.65, 70 * s, 1.5);
        }
      }
      if (!d.ev.armR && t >= 0.66 && mid) {
        d.ev.armR = true;
        for (let i = 0; i < smallPuffs; i++) {
          puff(mid.x + mid.r * 0.95, mid.y + mid.r * 0.02, (15 + Math.random() * 30) * s, -(10 + Math.random() * 30) * s,
            (3 + Math.random() * 5) * s, 0.4 + Math.random() * 0.3, 'snowLight', 0.65, 70 * s, 1.5);
        }
      }
      if (!d.ev.chime && t >= 0.5) {
        d.ev.chime = true;
        audio.playFinale();
        spawnFinaleSparkles();
      }
      if (!d.ev.done && t >= 1.4) {
        d.ev.done = true;
        state.phase = 'ready';
        updateHint();
        updatePips();
      }
    }
    if ((state.phase === 'ready' || state.phase === 'celebrating') && state.time >= state.nextAmbient) {
      if (state.time <= state.ambientUntil) {
        const pf = Math.max(0.45, state.quality.particleFactor);
        state.nextAmbient = state.time + (reduceMotion ? 1.4 : 0.42 + Math.random() * 0.42) / pf;
        spawnTinySparkAtTop();
      } else {
        state.nextAmbient = state.time + 10;
      }
    }
  }

  /* ---------------- Update ---------------- */

  function tick(dt) {
    state.time += dt;
    const diff = state.mixTarget - state.mix;
    if (Math.abs(diff) > 0.0005) {
      state.mix += diff * (1 - Math.exp(-dt * 5.5));
      if (Math.abs(state.mixTarget - state.mix) < 0.002) state.mix = state.mixTarget;
    } else {
      state.mix = state.mixTarget;
    }

    if (state.L) {
      S.Scene.updateFlakes(state.L, dt * (reduceMotion ? 0.55 : 1), state.time);
    }

    const b = state.activeBall;
    if (state.phase === 'rolling' && b) {
      b.bornT += dt;
      if (state.dragging) {
        const targetX = state.pointer.x + state.grabOffset.x;
        const targetY = state.pointer.y + state.grabOffset.y;
        // Critically damped spring (omega = 32). Small sub-steps keep the drag silky
        // even if a frame arrives late, and the ball stays close to the cursor.
        const k = 1024;
        const c = 64;
        const maxSpeed = 1650 * state.L.S;
        const prevX = b.x;
        const prevY = b.y;
        let remaining = dt;
        while (remaining > 0.00001) {
          const h = Math.min(remaining, 0.008);
          remaining -= h;
          const ax = (targetX - b.x) * k - b.vx * c;
          const ay = (targetY - b.y) * k - b.vy * c;
          b.vx += ax * h;
          b.vy += ay * h;
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > maxSpeed) { b.vx *= maxSpeed / sp; b.vy *= maxSpeed / sp; }
          b.x += b.vx * h;
          b.y += b.vy * h;
        }
        clampBall(b);
        const dx = b.x - prevX;
        const dy = b.y - prevY;
        const moved = Math.hypot(dx, dy);
        if (moved > 0.0001) {
          b.rot += dx / b.r * 0.94;
          if (b.r < b.maxR) {
            b.r = Math.min(b.maxR, b.r + moved * b.growthRate);
            clampBall(b);
          }
          emitRollSpray(b, Math.hypot(b.vx, b.vy));
        }
        addTrailPoint(b);
        if (!b.ready && b.r >= b.readyR - 0.001) {
          b.ready = true;
          b.readyTime = state.time;
          audio.readyCue();
          spawnReadySparkles(b);
          updateHint();
        }
        const speedNorm = Math.hypot(b.vx, b.vy) / (950 * state.L.S);
        audio.updateRoll(speedNorm, dt);
        if (state.bornT > 0.2) updateHint();
      } else {
        const fr = Math.exp(-dt * 4.8);
        b.vx *= fr;
        b.vy *= fr;
        if (Math.abs(b.vx) < 1.2 && Math.abs(b.vy) < 1.2) { b.vx = 0; b.vy = 0; }
        const prevX = b.x;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        clampBall(b);
        const dx = b.x - prevX;
        if (Math.abs(dx) > 0.0001) {
          b.rot += dx / b.r * 0.94;
          addTrailPoint(b);
        }
        audio.updateRoll(0, dt);
      }
    } else if (state.phase === 'installing') {
      updateInstall(dt);
      audio.updateRoll(0, dt);
    } else {
      audio.updateRoll(0, dt);
    }

    if (state.phase === 'between' && state.time >= state.nextSpawnAt) {
      spawnBall(state.stage + 1);
    }

    for (const pb of state.planted) {
      if (pb && pb.bounceActive) {
        pb.bounceT += dt;
        if (pb.bounceT > 1.0) pb.bounceActive = false;
      }
    }

    updateParticles(dt);
    updateDecor();
    updateHint();
  }

  /* ---------------- Draw ---------------- */

  function drawNest(ctx2, pal) {
    if (state.planted[0]) return;
    const L = state.L;
    const s = L.S;
    const rx = L.readyRadii[0] * 1.04;
    const ry = L.readyRadii[0] * 0.235;
    const cx = L.snowmanX;
    const cy = L.groundY;
    S.Scene.softEllipse(ctx2, cx, cy + 2 * s, rx * 1.08, ry * 1.08, pal.ballShadow, 0.4);
    S.Scene.softEllipse(ctx2, cx, cy, rx, ry, pal.driftLight, 0.45);

    ctx2.save();
    ctx2.setLineDash([6.5 * s, 7.5 * s]);
    ctx2.lineDashOffset = state.time * 8 * s;
    ctx2.strokeStyle = rgba(pal.carrot, 0.62);
    ctx2.lineWidth = 2.1 * s;
    ctx2.beginPath();
    ctx2.ellipse(cx, cy, rx * 0.95, ry * 0.95, 0, 0, TAU);
    ctx2.stroke();
    ctx2.restore();
  }

  function drawGhost(ctx2, pal) {
    const b = state.activeBall;
    if (!b || !b.ready || state.phase !== 'rolling' || !state.dragging) return;
    const dock = getDock(b);
    if (!dock.near) return;
    const s = state.L.S;
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 5.2);
    const seat = dock.seat;
    const flattenLimit = b.stage === 0 ? seat.y + b.r * 0.935 : null;
    const path = b.path(seat.x, seat.y, b.r, 0, flattenLimit);
    ctx2.save();
    ctx2.fillStyle = rgba(pal.snowLight, dock.armed ? 0.15 + 0.08 * pulse : 0.07);
    ctx2.fill(path);
    ctx2.setLineDash([8 * s, 6 * s]);
    ctx2.lineDashOffset = -state.time * 24 * s;
    ctx2.lineWidth = (dock.armed ? 3 : 2) * s;
    ctx2.strokeStyle = rgba(dock.armed ? pal.starSparkle : pal.snowLight, dock.armed ? 0.86 + 0.14 * pulse : 0.55);
    ctx2.stroke(path);
    ctx2.restore();
  }

  function drawRollingUi(ctx2, b, pal) {
    if (!b) return;
    const s = state.L.S;
    const prog = S.clamp((b.r - b.startR) / (b.readyR - b.startR), 0, 1);
    if (!state.dragging && prog < 0.02) return;
    const rr = b.r + 11 * s;
    ctx2.save();
    ctx2.lineCap = 'round';
    ctx2.lineWidth = 3 * s;
    ctx2.strokeStyle = rgba(pal.snowShadow, 0.24);
    ctx2.beginPath();
    ctx2.arc(b.x, b.y, rr, 0, TAU);
    ctx2.stroke();
    ctx2.strokeStyle = rgba(b.ready ? pal.carrot : pal.carrot, b.ready ? 0.95 : 0.78);
    ctx2.beginPath();
    ctx2.arc(b.x, b.y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
    ctx2.stroke();
    if (b.ready) {
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 4.6);
      ctx2.lineWidth = 5.5 * s;
      ctx2.strokeStyle = rgba(pal.carrot, 0.16 + 0.22 * pulse);
      ctx2.beginPath();
      ctx2.arc(b.x, b.y, rr + 2.5 * s, 0, TAU);
      ctx2.stroke();
    }
    ctx2.restore();
  }

  function draw() {
    if (!state.L) return;
    const { W, H, dpr, L } = state;
    const mix = state.mix;
    const pal = S.mixThemes(mix);
    const time = state.time;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Both painted backgrounds stay cached. A day/evening switch is a smooth
    // crossfade between two ready images instead of a slow live redraw.
    const dayBg = ensureBackCache('day');
    const eveBg = ensureBackCache('evening');
    ctx.globalAlpha = 1;
    ctx.drawImage(dayBg, 0, 0, W, H);
    if (mix > 0.001) {
      ctx.globalAlpha = mix;
      ctx.drawImage(eveBg, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    // Only smoke and far snowflakes are live over the cached scenery.
    S.Scene.drawBackMotion(ctx, L, pal, time, mix, state.quality.flakeFactor);

    drawNest(ctx, pal);
    drawTrails(ctx, pal);
    drawGhost(ctx, pal);

    // Planted snowballs come from per-theme sprites, from the bottom ball up.
    for (let i = 0; i < 3; i++) {
      const b = state.planted[i];
      if (!b) continue;
      drawPlantedBall(ctx, b, mix);
    }

    // Decorations are live during their short appearance, then come from sprites.
    drawDecorations(ctx, pal, mix, time);

    const b = state.activeBall;
    if (b) {
      S.drawBall(ctx, b, pal, {
        time: time, mix: mix, S: L.S,
        groundShadow: true,
        ao: false,
        flatten: true,
        squash: false
      });
      drawRollingUi(ctx, b, pal);
    }

    drawWarmGlowSprite(ctx, L, mix);
    drawParticles(ctx, pal, time);
    S.Scene.drawFront(ctx, L, pal, time, mix, state.quality.flakeFactor);
    drawVignetteSprites(ctx, mix);
  }

  /* ---------------- Main loop ---------------- */

  function applyQualityLevel(level) {
    state.qualityLevel = Math.max(0, Math.min(QUALITY_LEVELS.length - 1, level));
    state.quality = QUALITY_LEVELS[state.qualityLevel];
    const dpr = Math.min(window.devicePixelRatio || 1, state.quality.dprCap);
    state.dpr = dpr;
    if (state.W > 0) {
      canvas.width = Math.round(state.W * dpr);
      canvas.height = Math.round(state.H * dpr);
      canvas.style.width = state.W + 'px';
      canvas.style.height = state.H + 'px';
    }
    clearRenderCaches();
    state.perf.ema = 16.7;
    state.perf.slow = 0;
    state.perf.grace = 1.6;
    state.perf.cooldown = 0;
  }

  function frame(ts) {
    if (!state.lastTs) state.lastTs = ts;
    let dt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    if (!isFinite(dt) || dt < 0) dt = 0;
    const rawMs = dt * 1000;
    dt = Math.min(dt, 0.05);
    tick(dt);
    draw();
    // Automatic quality: if the frame time stays above ~24 ms (below ~42 fps),
    // step the render down. This never cancels a drag or changes game logic.
    const perf = state.perf;
    if (perf.grace > 0) {
      perf.grace -= dt;
    } else if (!document.hidden && rawMs > 4 && rawMs < 180) {
      perf.ema = perf.ema * 0.9 + rawMs * 0.1;
      if (perf.ema > 24) perf.slow += Math.min(rawMs / 1000, 0.5);
      else perf.slow = Math.max(0, perf.slow - dt * 2);
      if (perf.cooldown > 0) perf.cooldown -= dt;
      if (perf.slow > 1.6 && state.qualityLevel < QUALITY_LEVELS.length - 1 && perf.cooldown <= 0) {
        applyQualityLevel(state.qualityLevel + 1);
      }
    }
    window.requestAnimationFrame(frame);
  }

  /* ---------------- Resize ---------------- */

  function resize() {
    const W = Math.max(320, window.innerWidth);
    const H = Math.max(320, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, state.quality.dprCap);
    const old = state.L;
    state.W = W;
    state.H = H;
    state.dpr = dpr;
    clearRenderCaches();
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    const L = S.Scene.buildLayout(W, H);
    state.L = L;

    if (old) {
      const sx = W / old.W;
      const sy = H / old.H;
      const sr = L.S / old.S;
      // Resizing cancels a drag, never an installation.
      if (state.dragging) {
        state.dragging = false;
        state.pointerId = null;
        audio.stopRoll();
      }
      for (let i = 0; i < 3; i++) {
        const b = state.planted[i];
        if (!b) continue;
        b.r *= sr;
        b.bounceActive = false;
        const seat = seatFor(i, b.r);
        b.x = seat.x;
        b.y = seat.y;
      }
      const b = state.activeBall;
      if (b) {
        if (state.phase === 'installing' || b.install) {
          // Finish the landing immediately at the new scale.
          const seat = seatFor(b.stage, b.r * sr);
          b.r *= sr;
          b.x = seat.x;
          b.y = seat.y;
          b.install = null;
          landBall(b);
        } else {
          const stage = b.stage;
          const oldProg = S.clamp((b.r - b.startR) / (b.readyR - b.startR), 0, 1.15);
          b.readyR = L.readyRadii[stage];
          b.startR = L.startRadii[stage];
          b.maxR = b.readyR * L.maxFactor;
          b.growthRate = (b.readyR - b.startR) / L.rollDistances[stage];
          b.r = b.startR + oldProg * (b.readyR - b.startR);
          b.x *= sx;
          b.y *= sy;
          b.vx = 0;
          b.vy = 0;
          clampBall(b);
          b.ready = b.r >= b.readyR - 0.001;
        }
      }
      for (const tr of state.trails) {
        for (const p of tr.points) {
          p.x *= sx;
          p.y *= sy;
          p.r *= sr;
        }
      }
      for (const p of state.particles) {
        p.x *= sx;
        p.y *= sy;
        p.vx *= sx;
        p.vy *= sy;
        if (p.r) p.r *= sr;
        if (p.size) p.size *= sr;
      }
      updateHint();
      updatePips();
    } else {
      spawnBall(0, true);
    }
  }

  /* ---------------- Cursor and input ---------------- */

  function updateCursor() {
    let cur = 'default';
    if (state.dragging) {
      cur = 'grabbing';
    } else if (state.phase === 'rolling' && state.activeBall) {
      const L = state.L;
      const pad = 24 * L.S;
      if (state.pointer.inside && state.activeBall.hitTest(state.pointer.x, state.pointer.y, pad)) cur = 'grab';
    }
    if (cur !== state.hoverCursor) {
      state.hoverCursor = cur;
      canvas.style.cursor = cur;
    }
  }

  function localPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (state.dragging) return;
    const p = localPoint(e);
    state.pointer.inside = true;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    audio.unlock();
    if (startDrag(p.x, p.y, e.pointerId)) {
      e.preventDefault();
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    const p = localPoint(e);
    state.pointer.inside = true;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    if (state.dragging && e.pointerId === state.pointerId) {
      e.preventDefault();
    }
    updateCursor();
  });

  canvas.addEventListener('pointerup', function (e) {
    const p = localPoint(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    if (state.dragging && e.pointerId === state.pointerId) {
      e.preventDefault();
      endDrag(p.x, p.y, true);
    }
    updateCursor();
  });

  canvas.addEventListener('pointercancel', function (e) {
    if (state.dragging && e.pointerId === state.pointerId) {
      endDrag(state.pointer.x, state.pointer.y, false);
    }
  });

  canvas.addEventListener('pointerleave', function () {
    state.pointer.inside = false;
    updateCursor();
  });

  window.addEventListener('blur', function () {
    if (state.dragging) endDrag(state.pointer.x, state.pointer.y, false);
  });

  themeBtn.addEventListener('click', function () {
    state.theme = state.theme === 'day' ? 'evening' : 'day';
    applyThemeToDom();
    audio.unlock();
  });

  soundBtn.addEventListener('click', function () {
    audio.setEnabled(!audio.enabled);
    applySoundToDom();
    if (audio.enabled) {
      audio.unlock();
      if (state.dragging) audio.startRoll();
    }
  });

  resetBtn.addEventListener('click', function () {
    resetGame();
  });

  function resetGame() {
    audio.stopRoll();
    audio.unlock();
    const oldPlanted = state.planted.slice();
    for (const b of oldPlanted) {
      if (!b) continue;
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * TAU;
        const d = b.r * (0.4 + Math.random() * 0.9);
        puff(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, Math.cos(a) * 40 * state.L.S, -(20 + Math.random() * 50) * state.L.S,
          (3 + Math.random() * 6) * state.L.S, 0.5 + Math.random() * 0.5, 'snowLight', 0.7, 40 * state.L.S, 1.4);
      }
    }
    if (state.activeBall) {
      const b = state.activeBall;
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * TAU;
        puff(b.x + Math.cos(a) * b.r * 0.6, b.y + Math.sin(a) * b.r * 0.6, Math.cos(a) * 38 * state.L.S, -(15 + Math.random() * 35) * state.L.S,
          (3 + Math.random() * 5) * state.L.S, 0.45 + Math.random() * 0.4, 'snowLight', 0.72, 60 * state.L.S, 1.5);
      }
    }
    state.dragging = false;
    state.installing = false;
    state.pointerId = null;
    state.activeBall = null;
    state.planted = [null, null, null];
    state.phase = 'rolling';
    state.trails = [];
    state.trailEpoch++;
    state.currentTrail = null;
    state.decor = makeDecor();
    state.nudgeUntil = 0;
    state.nextAmbient = 0;
    state.ambientUntil = 0;
    ballSprites.clear();
    decorSprites.clear();
    state.stage = 0;
    spawnBall(0, true);
  }

  /* ---------------- Boot ---------------- */

  applyThemeToDom();
  applySoundToDom();
  resize();
  window.addEventListener('resize', resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () { /* window resize covers layout; keep hook for mobile browsers */ });
  }

  // Decode the embedded CC0 recordings in the background, before the first click.
  audio.preload();

  // Small debug handle (read-only introspection for tests, not required by the game).
  S.state = state;
  S.audio = audio;
  S.resetGame = resetGame;

  window.requestAnimationFrame(frame);
})();
