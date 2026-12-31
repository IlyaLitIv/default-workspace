/* Day and evening palettes. Every colour in the scene comes from these tables. */
(function () {
  'use strict';
  const S = window.Snowman;

  const dayHex = {
    skyTop: '#4f93d1',
    skyMid: '#93c9ed',
    skyLow: '#d7eefa',
    skyLine: '#fff2d8',
    sun: '#fff8e4',
    sunGlow: '#ffe7a8',
    sunHalo: '#fff4cf',
    moon: '#fff7e4',
    moonGlow: '#dbe9ff',
    star: '#ffffff',
    mountFar: '#b9d5ec',
    mountFarSnow: '#eaf5fd',
    mountMid: '#9dc0dd',
    mountMidSnow: '#dceefb',
    mountShade: '#86b0d1',
    forestFar: '#7da4bb',
    forestFarSnow: '#edf6fc',
    forestMid: '#568192',
    forestMidSnow: '#f2f9fd',
    forestNear: '#3a6676',
    forestNearSnow: '#fbfdff',
    fieldFar: '#dcecf8',
    fieldMid: '#eef6fd',
    fieldNear: '#f9fcff',
    driftLight: '#ffffff',
    driftShade: '#b5d2ea',
    driftDeep: '#9fc1de',
    sparkle: '#ffffff',
    trail: '#a9c6df',
    trailDeep: '#92b4d2',
    trailRim: '#ffffff',
    flake: '#ffffff',
    flakeShade: '#8fb8d9',
    snowLight: '#ffffff',
    snowBase: '#f1f7fd',
    snowMid: '#d8e9f8',
    snowShadow: '#a6c3e0',
    snowDeep: '#89aacc',
    snowWarm: '#ffe4b8',
    snowRim: '#ffffff',
    snowFleck: '#7697bb',
    snowGlint: '#ffffff',
    snowTint: '#e3f0fb',
    ballShadow: '#6f95bb',
    lampWood: '#7b5644',
    lampWoodLight: '#b18263',
    lampMetal: '#464750',
    lampGlass: '#fff3d0',
    lampGlow: '#ffdd9c',
    cabinWood: '#9c6b50',
    cabinWoodDark: '#6e4b3a',
    cabinRoof: '#f7fbff',
    cabinRoofShade: '#c9deef',
    cabinWindow: '#ffe9b5',
    cabinGlow: '#ffd88e',
    smoke: '#eef3f8',
    arm: '#5c4031',
    armLight: '#8d654c',
    armSnow: '#f9fcff',
    carrot: '#ff9a3f',
    carrotLight: '#ffc16e',
    carrotDark: '#d35f19',
    bead: '#1f202b',
    beadLight: '#5b6072',
    beadGlint: '#ffffff',
    particle: '#ffffff',
    starSparkle: '#fff0c2',
    collar: '#ffffff',
    groundShadow: '#7ea3c6',
    warmPool: '#ffe2a6',
    vignette: '#1d4c78'
  };

  const eveningHex = {
    skyTop: '#050a1c',
    skyMid: '#0d1b3f',
    skyLow: '#2b3d6e',
    skyLine: '#5a5586',
    sun: '#fff8e4',
    sunGlow: '#ffe7a8',
    sunHalo: '#fff4cf',
    moon: '#fff3d4',
    moonGlow: '#9fb7ff',
    star: '#f4f7ff',
    mountFar: '#1e2f5f',
    mountFarSnow: '#33487f',
    mountMid: '#172650',
    mountMidSnow: '#2a3c72',
    mountShade: '#101c3f',
    forestFar: '#16244a',
    forestFarSnow: '#8fa4da',
    forestMid: '#101b3b',
    forestMidSnow: '#b3c3ef',
    forestNear: '#0a132d',
    forestNearSnow: '#c9d6f8',
    fieldFar: '#7f94cb',
    fieldMid: '#5e75b2',
    fieldNear: '#485e9a',
    driftLight: '#bcccf3',
    driftShade: '#33467f',
    driftDeep: '#27386e',
    sparkle: '#e9f0ff',
    trail: '#2f4177',
    trailDeep: '#22335f',
    trailRim: '#dbe6ff',
    flake: '#f4f7ff',
    flakeShade: '#93a6da',
    snowLight: '#ffffff',
    snowBase: '#cbd8f7',
    snowMid: '#a2b4e8',
    snowShadow: '#5d70ad',
    snowDeep: '#3e508a',
    snowWarm: '#ffbe7a',
    snowRim: '#e6eeff',
    snowFleck: '#3c4f8c',
    snowGlint: '#ffffff',
    snowTint: '#dfe6ff',
    ballShadow: '#172550',
    lampWood: '#3b2c38',
    lampWoodLight: '#7a5342',
    lampMetal: '#121524',
    lampGlass: '#ffd88d',
    lampGlow: '#ffb45c',
    cabinWood: '#241e33',
    cabinWoodDark: '#181327',
    cabinRoof: '#c7d3f2',
    cabinRoofShade: '#8b9dd4',
    cabinWindow: '#ffd27a',
    cabinGlow: '#ffb255',
    smoke: '#8d9bc9',
    arm: '#261c2b',
    armLight: '#63463d',
    armSnow: '#d6e0fb',
    carrot: '#f28c33',
    carrotLight: '#ffb560',
    carrotDark: '#b54a12',
    bead: '#10111d',
    beadLight: '#4c5675',
    beadGlint: '#ffffff',
    particle: '#e9f0ff',
    starSparkle: '#ffd58a',
    collar: '#dbe5fb',
    groundShadow: '#15234f',
    warmPool: '#ffb45c',
    vignette: '#050a20'
  };

  function convert(obj) {
    const out = {};
    for (const key in obj) out[key] = S.hexToRgb(obj[key]);
    return out;
  }

  const dayRgb = convert(dayHex);
  const eveningRgb = convert(eveningHex);

  S.mixThemes = function (t) {
    t = S.clamp(t, 0, 1);
    const out = {};
    for (const key in dayRgb) {
      const a = dayRgb[key];
      const b = eveningRgb[key];
      out[key] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    return out;
  };

  S.themes = { dayHex, eveningHex, dayRgb, eveningRgb };
})();
