/* Realistic snow soundscape built from real CC0 field recordings (Freesound).
   The recordings are embedded in audio-assets.js, decoded with Web Audio and
   turned into granular textures at runtime:
     - rolling: overlapping grains of really crushed snow, real footsteps in
       fresh snow, occasional creaks of a snowball on snow, plus a soft low
       rumble under everything;
     - stacking: real snow pats, a real snowball impact and a soft low body.
   Only the small musical cues (ready / finale) remain softly synthesised. */
(function () {
  'use strict';
  const S = window.Snowman;

  function SnowAudio() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.noise = null;
    this.enabled = true;
    this.volume = 0.8;
    this.roll = null;
    this.activeGrains = 0;
    this.buffers = {};
    this.loaded = false;
    this.preloadPromise = null;
  }

  SnowAudio.prototype.supported = function () {
    return !!(window.AudioContext || window.webkitAudioContext);
  };

  /* Decode the embedded real recordings once, without creating the audible
     AudioContext before the first user gesture. */
  SnowAudio.prototype.preload = function () {
    if (this.preloadPromise) return this.preloadPromise;
    const self = this;
    const assets = window.SnowmanAudioAssets || {};
    const keys = Object.keys(assets);
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!keys.length || !OC) {
      this.preloadPromise = Promise.resolve(false);
      return this.preloadPromise;
    }
    let decCtx;
    try {
      decCtx = new OC(1, 1, 44100);
    } catch (err) {
      this.preloadPromise = Promise.resolve(false);
      return this.preloadPromise;
    }
    const jobs = keys.map(function (key) {
      const item = assets[key];
      try {
        const bin = atob(item.mp3);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return decCtx.decodeAudioData(bytes.buffer).then(function (buffer) {
          let peak = 0.0001;
          for (let c = 0; c < buffer.numberOfChannels; c++) {
            const data = buffer.getChannelData(c);
            for (let i = 0; i < data.length; i++) {
              const v = data[i] < 0 ? -data[i] : data[i];
              if (v > peak) peak = v;
            }
          }
          self.buffers[key] = {
            buffer: buffer,
            regions: (item.regions || [[0, buffer.duration]]).slice(),
            norm: 0.85 / Math.max(peak, 0.0001)
          };
        }).catch(function () { /* a single missing preview never breaks the game */ });
      } catch (err) {
        return Promise.resolve();
      }
    });
    this.preloadPromise = Promise.all(jobs).then(function () {
      self.loaded = Object.keys(self.buffers).length > 0;
      return self.loaded;
    });
    return this.preloadPromise;
  };

  /* Create the live AudioContext after a user gesture. */
  SnowAudio.prototype.ensure = function () {
    if (!this.supported()) return false;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? this.volume : 0;
        try {
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -12;
          comp.knee.value = 18;
          comp.ratio.value = 4;
          comp.attack.value = 0.004;
          comp.release.value = 0.18;
          this.master.connect(comp);
          comp.connect(this.ctx.destination);
          this.comp = comp;
        } catch (err) {
          this.master.connect(this.ctx.destination);
        }
        this.noise = this.makeNoise(2.2);
      }
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      return true;
    } catch (err) {
      return false;
    }
  };

  SnowAudio.prototype.makeNoise = function (seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.35 + white * 0.65;
      data[i] = white * 0.72 + last * 0.28;
    }
    return buffer;
  };

  SnowAudio.prototype.unlock = function () {
    this.preload();
    return this.ensure();
  };

  SnowAudio.prototype.setEnabled = function (on) {
    this.enabled = !!on;
    if (!this.ctx || !this.master) return;
    try {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, now, 0.04);
      if (!this.enabled) this.stopRoll();
    } catch (err) { /* ignore */ }
  };

  /* ---------------- Grain selection ---------------- */

  SnowAudio.prototype.pickCrunchSource = function (forceCrush) {
    const available = [];
    const order = forceCrush
      ? ['crush01', 'crush02', 'crush03']
      : ['crush01', 'crush02', 'crush03', 'footsteps'];
    for (let i = 0; i < order.length; i++) {
      if (this.buffers[order[i]]) available.push(order[i]);
    }
    if (!available.length) return null;
    if (available.length === 1) return { key: available[0], meta: this.buffers[available[0]] };
    // Weighted: crushed snow is the main body, real footsteps add airy crunch.
    const weights = { crush01: 0.22, crush02: 0.25, crush03: 0.31, footsteps: 0.22 };
    let sum = 0;
    for (let i = 0; i < available.length; i++) sum += weights[available[i]] || 0.2;
    let r = Math.random() * sum;
    for (let i = 0; i < available.length; i++) {
      r -= weights[available[i]] || 0.2;
      if (r <= 0) return { key: available[i], meta: this.buffers[available[i]] };
    }
    return { key: available[0], meta: this.buffers[available[0]] };
  };

  /* Schedule one short grain cut from a real recording. */
  SnowAudio.prototype.scheduleGrain = function (norm, kind, delay, gainMul, forceCrush) {
    if (!this.loaded || !this.ctx || !this.enabled) return;
    const picked = kind === 'creak'
      ? (this.buffers.ballmedium ? { key: 'ballmedium', meta: this.buffers.ballmedium } : null)
      : this.pickCrunchSource(forceCrush);
    if (!picked) return;
    const meta = picked.meta;
    const key = picked.key;
    const ctx = this.ctx;

    let dur, rate, gainPeak, cutoff, attack;
    if (kind === 'creak') {
      dur = 0.085 + Math.random() * 0.15;
      rate = 0.9 + Math.random() * 0.22;
      gainPeak = (0.13 + 0.4 * norm) * (0.55 + Math.random() * 0.65);
      cutoff = 6500;
      attack = 0.014 + Math.random() * 0.016;
    } else if (key === 'footsteps') {
      dur = 0.048 + Math.random() * 0.075;
      rate = 0.72 + Math.random() * 0.36;
      cutoff = 4200 + Math.random() * 1900;
      gainPeak = (0.2 + 0.48 * norm) * (0.6 + Math.random() * 0.8);
      attack = 0.007 + Math.random() * 0.012;
    } else {
      dur = 0.058 + Math.random() * 0.1;
      rate = 0.62 + Math.random() * 0.44;
      cutoff = 4300 + Math.random() * 2400;
      gainPeak = (0.24 + 0.66 * norm) * (0.55 + Math.random() * 0.8);
      attack = 0.008 + Math.random() * 0.016;
    }
    gainPeak *= (gainMul === undefined ? 1 : gainMul);

    // Pick an active region; trim if the region is shorter than the grain.
    const need = dur * rate + 0.012;
    let region = null;
    const fitting = [];
    for (let i = 0; i < meta.regions.length; i++) {
      if (meta.regions[i][1] - meta.regions[i][0] >= need) fitting.push(meta.regions[i]);
    }
    if (fitting.length) {
      region = fitting[Math.floor(Math.random() * fitting.length)];
    } else {
      region = meta.regions[0];
      dur = (region[1] - region[0]) / rate * 0.85;
      if (dur < 0.022) return;
    }
    const maxOff = Math.max(0, (region[1] - region[0]) - dur * rate - 0.004);
    const offset = region[0] + Math.random() * maxOff;
    const when = ctx.currentTime + 0.012 + (delay || 0);

    try {
      const src = ctx.createBufferSource();
      src.buffer = meta.buffer;
      src.playbackRate.value = rate;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      filter.Q.value = 0.4;

      const g = ctx.createGain();
      const peak = Math.max(0.0005, gainPeak * meta.norm);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

      src.connect(filter);
      filter.connect(g);
      let out = g;
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = (Math.random() * 2 - 1) * (kind === 'creak' ? 0.28 : 0.42);
        g.connect(pan);
        out = pan;
      }
      out.connect(this.master);

      this.activeGrains++;
      const self = this;
      src.onended = function () { self.activeGrains = Math.max(0, self.activeGrains - 1); };
      src.start(when, offset, dur * rate + 0.02);
      src.stop(when + dur + 0.07);
    } catch (err) { /* ignore */ }
  };

  /* ---------------- Rolling: real snow crunch ---------------- */

  SnowAudio.prototype.startRoll = function () {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    this.preload();
    if (this.roll) return;
    try {
      const ctx = this.ctx;
      // Low rolling rumble: the weight of a big snowball pressing into snow.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 95;
      lp.Q.value = 0.4;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 36;
      hp.Q.value = 0.3;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(lp);
      lp.connect(hp);
      hp.connect(gain);
      gain.connect(this.master);
      src.start(0, Math.random() * 1.4);
      this.roll = { rumbleSrc: src, rumbleGain: gain, rumbleLp: lp, accMain: 0, accCreak: 0 };
    } catch (err) { this.roll = null; }
  };

  SnowAudio.prototype.updateRoll = function (speedNorm, dt) {
    if (!this.roll) return;
    const norm = S.clamp(speedNorm, 0, 1.35);
    const mn = Math.min(1, norm);
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const r = this.roll;
      r.rumbleGain.gain.setTargetAtTime(norm > 0.03 ? 0.045 + 0.17 * mn : 0, now, 0.07);
      r.rumbleLp.frequency.setTargetAtTime(85 + 55 * mn, now, 0.1);

      if (!this.enabled || norm < 0.035 || !this.loaded) {
        r.accMain = Math.min(r.accMain, 0.6);
        r.accCreak = Math.min(r.accCreak, 0.6);
        return;
      }

      // Dense overlapping real-snow grains: rolling, not crackling.
      const mainRate = 15 + 48 * Math.pow(mn, 0.85);
      r.accMain += mainRate * dt;
      let guard = 0;
      while (r.accMain >= 1 && guard++ < 4) {
        r.accMain -= 1;
        if (this.activeGrains < 38) this.scheduleGrain(mn, 'crunch', 0, 1, false);
      }
      r.accMain = Math.min(r.accMain, 1);

      // Occasional real creak of a snowball moving over snow.
      const creakRate = 1.2 + 3.8 * mn;
      r.accCreak += creakRate * dt;
      guard = 0;
      while (r.accCreak >= 1 && guard++ < 3) {
        r.accCreak -= 1;
        if (this.activeGrains < 40) this.scheduleGrain(mn, 'creak', 0, 1, false);
      }
      r.accCreak = Math.min(r.accCreak, 1);
    } catch (err) { /* ignore */ }
  };

  SnowAudio.prototype.stopRoll = function () {
    if (!this.roll) return;
    const r = this.roll;
    this.roll = null;
    try {
      const now = this.ctx.currentTime;
      r.rumbleGain.gain.cancelScheduledValues(now);
      r.rumbleGain.gain.setTargetAtTime(0, now, 0.05);
      r.rumbleSrc.stop(now + 0.3);
    } catch (err) { /* ignore */ }
  };

  /* ---------------- One-shot real recordings ---------------- */

  SnowAudio.prototype.playOneShot = function (key, opts) {
    opts = opts || {};
    if (!this.enabled || !this.ensure()) return;
    const meta = this.buffers[key];
    if (!meta) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + (opts.delay || 0);
    const rate = opts.rate || 1;
    const dur = opts.duration || Math.min(0.55, meta.buffer.duration / rate);
    const offset = opts.offset || 0;
    const bufferSeconds = Math.min(meta.buffer.duration - offset, dur * rate + 0.04);
    if (bufferSeconds <= 0.01) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = meta.buffer;
      src.playbackRate.value = rate;
      let node = src;

      if (opts.highpass) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = opts.highpass;
        hp.Q.value = 0.5;
        node.connect(hp);
        node = hp;
      }
      if (opts.lowpass) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = opts.lowpass;
        lp.Q.value = opts.q || 0.6;
        node.connect(lp);
        node = lp;
      }

      const g = ctx.createGain();
      const peak = Math.max(0.0004, (opts.gain === undefined ? 0.8 : opts.gain) * meta.norm);
      const attack = Math.min(opts.attack === undefined ? 0.01 : opts.attack, dur * 0.4);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      node.connect(g);
      let out = g;
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = opts.pan || 0;
        g.connect(p);
        out = p;
      }
      out.connect(this.master);
      src.start(now, offset, bufferSeconds);
      src.stop(now + dur + 0.08);
    } catch (err) { /* ignore */ }
  };

  /* ---------------- Synth helpers (musical cues + soft body tone) ---------------- */

  SnowAudio.prototype.tone = function (freqStart, freqEnd, dur, vol, type, delay) {
    try {
      if (!this.enabled || !this.ensure()) return;
      const ctx = this.ctx;
      const now = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd && freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), now + Math.min(0.018, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    } catch (err) { /* ignore */ }
  };

  SnowAudio.prototype.grain = function (dur, vol, filterType, f0, f1, q, delay) {
    try {
      if (!this.ctx || !this.noise) return;
      const ctx = this.ctx;
      const now = ctx.currentTime + (delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const off = Math.random() * 1.8;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.Q.value = q || 0.8;
      filter.frequency.setValueAtTime(f0, now);
      if (f1 && f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), now + Math.min(0.008, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      this.activeGrains++;
      const self = this;
      src.onended = function () { self.activeGrains = Math.max(0, self.activeGrains - 1); };
      src.start(now, off, dur + 0.03);
      src.stop(now + dur + 0.04);
    } catch (err) { /* ignore */ }
  };

  SnowAudio.prototype.burst = function (dur, vol, type, f0, f1, delay) {
    if (!this.enabled || !this.ensure()) return;
    this.grain(dur, vol, type || 'lowpass', f0, f1, 0.6, delay || 0);
  };

  /* Soft bright cue when the current snowball has grown enough. */
  SnowAudio.prototype.readyCue = function () {
    if (!this.enabled) return;
    this.ensure();
    this.tone(880, 880, 0.32, 0.038, 'sine');
    this.tone(1318.5, 1318.5, 0.38, 0.022, 'sine', 0.045);
  };

  /* Landing of a snowball: real snow pat + real snowball hit + deep soft body. */
  SnowAudio.prototype.playPlace = function (stage) {
    if (!this.enabled || !this.ensure()) return;
    this.preload();
    if (stage === 0) {
      // Heavy bottom ball settles into deep snow.
      this.playOneShot('impact', { offset: 0.02, duration: 0.5, rate: 0.7, gain: 0.5, lowpass: 420, attack: 0.006 });
      this.playOneShot('pat', { offset: 0.0, duration: 0.58, rate: 0.68, gain: 0.7, lowpass: 5200, attack: 0.008 });
      this.tone(92, 38, 0.36, 0.3, 'sine', 0.004);
      this.tone(52, 36, 0.3, 0.1, 'triangle', 0.014);
      for (let i = 0; i < 7; i++) {
        this.scheduleGrain(0.55, 'crunch', 0.005 + Math.random() * 0.16, 0.34, true);
      }
    } else {
      // Upper ball is laid onto the snowman: soft pat + snowy "пуф" with body.
      const base = stage === 1 ? 0.94 : 1.04;
      this.playOneShot('pat', { offset: 0.0, duration: 0.55, rate: base, gain: 0.86, lowpass: 5600, attack: 0.007 });
      this.playOneShot('hit', { offset: 0.065, duration: 0.4, rate: stage === 1 ? 0.9 : 0.98, gain: 0.52, lowpass: 2400, attack: 0.006 });
      this.tone(stage === 1 ? 148 : 168, 60, 0.18, 0.26, 'sine', 0.004);
      this.tone(74, 44, 0.2, 0.1, 'triangle', 0.01);
      for (let i = 0; i < 5; i++) {
        this.scheduleGrain(0.5, 'crunch', 0.004 + Math.random() * 0.13, 0.3, true);
      }
    }
  };

  /* Tiny real snow pat when the next snowball arrives. */
  SnowAudio.prototype.playPoof = function () {
    if (!this.enabled || !this.ensure()) return;
    this.preload();
    if (this.buffers.pat) {
      this.playOneShot('pat', { offset: 0.0, duration: 0.22, rate: 1.25, gain: 0.2, lowpass: 3800, attack: 0.012 });
    } else {
      this.grain(0.16, 0.1, 'lowpass', 1200, 400, 0.6, 0);
      this.tone(240, 140, 0.14, 0.08, 'sine');
    }
  };

  /* Gentle sparkle arpeggio when the snowman is finished. */
  SnowAudio.prototype.playFinale = function () {
    if (!this.enabled || !this.ensure()) return;
    const notes = [659.25, 783.99, 987.77, 1318.51, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      const f = notes[i];
      const delay = i * 0.095;
      const dur = i === notes.length - 1 ? 1.35 : 0.95;
      this.tone(f, f, dur, 0.072 - i * 0.005, 'sine', delay);
      this.tone(f * 2, f * 2, dur * 0.55, 0.016, 'sine', delay);
    }
    this.tone(2637, 2637, 1.1, 0.014, 'sine', 0.48);
    this.burst(0.55, 0.045, 'bandpass', 3200, 4200, 0.45);
  };

  S.SnowAudio = SnowAudio;
})();
