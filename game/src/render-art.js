// Twin Tide - render-art.js
// Scene backgrounds + illustrated object painters (flat vector, seeded).
// Canonical OBJECT_TYPES are the 24 types scenes.js emits; PAINTERS also
// keeps the legacy set (rowboat, oranges, starfish, ...) paintable.
// Classic-script IIFE attaching painters to window.TT.
// Exports:
//   TT.paintBackground(ctx, scene, w, h)
//   TT.drawBackground(ctx, scene, w, h)          (alias)
//   TT.paintObject(ctx, type, x, y, scale, seed, variant)
//   TT.drawObject(ctx, type, x, y, scale, seed, variant)  (alias)
//   TT.OBJECT_TYPES  - canonical type keys (24)
//   TT.PAINTERS      - map of type -> painter(ctx, x, y, scale, seed, variant)
// scene: scene id number | { id, zoneIdx/zone, seed } | zone index object.
//        Background is seeded by scene id only, so both plates match exactly.
// variant: string color | palette index | { color, night } - night darkens.

(function () {
  'use strict';
  var TT = (window.TT = window.TT || {});

  // ---------- tiny seeded rng (mulberry32) ----------
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seedRand(seed) {
    var n = 0;
    if (typeof seed === 'number' && isFinite(seed)) n = Math.floor(Math.abs(seed));
    else if (typeof seed === 'string') {
      for (var i = 0; i < seed.length; i++) n = (n * 31 + seed.charCodeAt(i)) >>> 0;
    }
    return mulberry32(n * 2654435761 + 1013904223);
  }
  function shade(hex, f) {
    if (typeof hex !== 'string' || hex.charAt(0) !== '#') return hex;
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    r = Math.max(0, Math.min(255, Math.round(r * f)));
    g = Math.max(0, Math.min(255, Math.round(g * f)));
    b = Math.max(0, Math.min(255, Math.round(b * f)));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function isNightVariant(v) {
    if (!v || typeof v !== 'object') return false;
    return !!(v.night || v.isNight || v.dark);
  }
  function variantColor(v, fallback, palette) {
    if (typeof v === 'string' && v.length > 0) {
      if (v.charAt(0) === '#' || /^[a-zA-Z]+$/.test(v)) return v;
    }
    if (typeof v === 'number' && palette && palette.length) {
      var idx = ((Math.floor(Math.abs(v)) % palette.length) + palette.length) % palette.length;
      return palette[idx];
    }
    if (v && typeof v === 'object' && palette && palette.length) {
      var ci = (typeof v.idx === 'number') ? v.idx
        : (typeof v.index === 'number') ? v.index
        : (typeof v.colorIdx === 'number') ? v.colorIdx
        : (typeof v.paletteIndex === 'number') ? v.paletteIndex : null;
      if (ci != null) {
        var idx2 = ((Math.floor(Math.abs(ci)) % palette.length) + palette.length) % palette.length;
        return palette[idx2];
      }
    }
    if (v && typeof v === 'object' && typeof v.color === 'string') return v.color;
    return fallback;
  }

  // Night state of the most recently painted background. Plates and
  // screens always paint the background immediately before its objects,
  // and they pass only a numeric variant (no night flag, no colour), so
  // paintObject borrows the night-ness from the background it follows.
  var lastNight = false;
  function withNight(variant) {
    if (!lastNight) return variant;
    if (variant && typeof variant === 'object') {
      if (variant.night || variant.isNight || variant.dark) return variant;
      var c = {};
      for (var k in variant) c[k] = variant[k];
      c.night = true;
      return c;
    }
    if (typeof variant === 'number') return { idx: variant, night: true };
    if (typeof variant === 'string' && variant.length > 0) return { color: variant, night: true };
    return { night: true };
  }

  // ---------- zone palettes ----------
  // 0 Harbor Dawn, 1 Market Row, 2 Lantern Festival, 3 Boatyard,
  // 4 Lighthouse Point, 5 Night Pier
  var ZONE_BG = [
    { skyTop: '#5b7fb8', skyMid: '#e89a6b', skyBot: '#ffd9a3', sun: '#ffdf8a', sunY: 0.46, moon: false, night: false,
      hill: '#7a6a8f', skyline: '#4c3f63', winLit: '#ffe9a8', waterTop: '#e8a06a', waterBot: '#5f6f9e', quay: '#8a6a52', quayDark: '#6b4f3a', cloud: 'rgba(255,235,210,0.55)' },
    { skyTop: '#5aa7e8', skyMid: '#9fd0f5', skyBot: '#d8eefc', sun: '#fff3b0', sunY: 0.16, moon: false, night: false,
      hill: '#7fae8f', skyline: '#5d7f9e', winLit: '#eaf6ff', waterTop: '#7fc4e8', waterBot: '#3f7fb8', quay: '#9a7a5c', quayDark: '#75583f', cloud: 'rgba(255,255,255,0.75)' },
    { skyTop: '#3d2a6b', skyMid: '#b85a8a', skyBot: '#ff9a5c', sun: '#ffb36b', sunY: 0.44, moon: false, night: false,
      hill: '#4a3566', skyline: '#2e2148', winLit: '#ffd98a', waterTop: '#c97a6b', waterBot: '#4a3a6e', quay: '#6e5548', quayDark: '#544034', cloud: 'rgba(255,200,180,0.35)' },
    { skyTop: '#a8c8dc', skyMid: '#cfe4ee', skyBot: '#eef4f2', sun: '#fff8d8', sunY: 0.15, moon: false, night: false,
      hill: '#8aa88f', skyline: '#6d8a96', winLit: '#ffffff', waterTop: '#a8cfd8', waterBot: '#6f9aa8', quay: '#8f7a66', quayDark: '#6e5c4a', cloud: 'rgba(255,255,255,0.6)' },
    { skyTop: '#3f9ae0', skyMid: '#8ecdf5', skyBot: '#d8f2fc', sun: '#fff6c0', sunY: 0.17, moon: false, night: false,
      hill: '#6f9e8a', skyline: '#4f7d99', winLit: '#eaf8ff', waterTop: '#6fc0e8', waterBot: '#2f6fb0', quay: '#8a745e', quayDark: '#685540', cloud: 'rgba(255,255,255,0.7)' },
    { skyTop: '#0b1633', skyMid: '#16264d', skyBot: '#24365e', sun: '#e8eefc', sunY: 0.18, moon: true, night: true,
      hill: '#1d2c4a', skyline: '#101c33', winLit: '#ffce7a', waterTop: '#2a3f66', waterBot: '#141f3a', quay: '#3d3428', quayDark: '#2c251c', cloud: 'rgba(160,180,230,0.18)' }
  ];

  var ZONE_NAMES = ['Harbor Dawn', 'Market Row', 'Lantern Festival', 'Boatyard', 'Lighthouse Point', 'Night Pier'];
  var PALETTE_KEYS = ['harborDawn', 'marketRow', 'lanternFestival', 'boatyard', 'lighthousePoint', 'nightPier'];

  function resolveScene(scene) {
    var id = 1, zone = 0, variantIdx = null, sunPos = null;
    // Unwrap wrappers (app/state objects) down to the buildScene result.
    var depth = 0;
    while (scene && typeof scene === 'object' && depth < 4) {
      if (typeof scene.zoneIdx === 'number' || typeof scene.id === 'number' ||
          typeof scene.zone === 'number' || typeof scene.zone === 'string' ||
          typeof scene.paletteKey === 'string' || Array.isArray(scene.left)) break;
      if (scene.scene && typeof scene.scene === 'object') { scene = scene.scene; depth++; continue; }
      if (scene.state && typeof scene.state === 'object' && scene.state.scene) { scene = scene.state.scene; depth++; continue; }
      break;
    }
    if (typeof scene === 'number' && isFinite(scene)) {
      id = Math.max(1, Math.floor(scene));
      zone = Math.floor((id - 1) / 4) % 6;
      variantIdx = (id - 1) % 4;
    } else if (scene && typeof scene === 'object') {
      if (typeof scene.id === 'number') id = Math.max(1, Math.floor(scene.id));
      else if (typeof scene.sceneId === 'number') id = Math.max(1, Math.floor(scene.sceneId));
      if (typeof scene.zoneIdx === 'number') zone = scene.zoneIdx;
      else if (typeof scene.zone === 'number') zone = scene.zone;
      else if (typeof scene.zone === 'string') {
        var zi = ZONE_NAMES.indexOf(scene.zone);
        zone = zi >= 0 ? zi : Math.floor((id - 1) / 4) % 6;
      } else if (typeof scene.paletteKey === 'string') {
        var pi = PALETTE_KEYS.indexOf(scene.paletteKey);
        zone = pi >= 0 ? pi : Math.floor((id - 1) / 4) % 6;
      } else zone = Math.floor((id - 1) / 4) % 6;
      if (typeof scene.variantIdx === 'number') variantIdx = scene.variantIdx;
      else if (typeof scene.variant === 'number') variantIdx = scene.variant;
      else variantIdx = (id - 1) % 4;
      if (typeof scene.seed === 'number' && scene.id === undefined && scene.sceneId === undefined &&
          typeof scene.zoneIdx !== 'number' && !Array.isArray(scene.left)) {
        id = Math.max(1, Math.floor(Math.abs(scene.seed)) % 100000 + 1);
      }
      var sp = scene.sunPos || scene.sun || scene.moonPos;
      if (sp && typeof sp.x === 'number' && typeof sp.y === 'number') sunPos = sp;
    }
    zone = ((zone % 6) + 6) % 6;
    if (variantIdx == null || !isFinite(variantIdx)) variantIdx = (id - 1) % 4;
    variantIdx = ((Math.floor(variantIdx) % 4) + 4) % 4;
    var pal = ZONE_BG[zone];
    // Lantern Festival's last variant is staged as midnight (scenes.js
    // epithet "midnight row"); Night Pier is night throughout.
    var night = !!pal.night || (zone === 2 && variantIdx === 3);
    return { id: id, zone: zone, variantIdx: variantIdx, pal: pal, night: night, sunPos: sunPos };
  }

  // ---------- background ----------
  function paintBackground(ctx, scene, w, h) {
    if (!ctx || !w || !h) return;
    var info = resolveScene(scene);
    var pal = info.pal;
    lastNight = !!info.night;
    var rnd = seedRand(info.id * 7919 + info.zone * 104729 + 12345);
    var horizon = h * 0.56, waterTopY = horizon, quayY = h * 0.86;
    // Plates slide the scene horizontally (right plate offset), so paint
    // past both edges or a dark strip shows where the slide begins.
    var PAD = 140;

    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, pal.skyTop); sky.addColorStop(0.55, pal.skyMid); sky.addColorStop(1, pal.skyBot);
    ctx.fillStyle = sky; ctx.fillRect(-PAD, 0, w + PAD * 2, horizon + 1);

    // stars (night scenes, extended field)
    if (info.night) {
      ctx.fillStyle = '#ffffff';
      for (var si = 0; si < 170; si++) {
        var sx = rnd() * w, sy = rnd() * h * 0.52;
        var sr = 0.6 + rnd() * 1.5;
        ctx.globalAlpha = 0.35 + rnd() * 0.65;
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // sun / moon disc with glow. scenes.js stages an anchor per variant
    // (sunPos in 1000x760 scene coords); honour it when present so the
    // backdrop sun sits where the scene design put it.
    var sunX, sunY, sunR = h * 0.045 + 6;
    if (info.sunPos) {
      sunX = info.sunPos.x * (w / 1000);
      sunY = info.sunPos.y * (h / 760);
    } else {
      sunX = w * (0.14 + rnd() * 0.68); sunY = h * pal.sunY;
    }
    var glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 3.4);
    glow.addColorStop(0, pal.moon ? 'rgba(210,225,255,0.5)' : 'rgba(255,230,160,0.65)');
    glow.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 3.4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = pal.sun;
    if (pal.moon) {
      // crescent path (no erase disc: that would punch a sky-coloured
      // hole that mismatches the gradient behind it)
      ctx.beginPath();
      ctx.moveTo(sunX + sunR * 0.18, sunY - sunR * 0.98);
      ctx.quadraticCurveTo(sunX - sunR * 1.05, sunY, sunX + sunR * 0.18, sunY + sunR * 0.98);
      ctx.quadraticCurveTo(sunX + sunR * 0.5, sunY, sunX + sunR * 0.18, sunY - sunR * 0.98);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 6.2832); ctx.fill();
    }

    // soft cloud layer across upper sky
    ctx.fillStyle = pal.cloud;
    for (var ci = 0; ci < 9; ci++) {
      var cx = rnd() * w, cy = h * (0.05 + rnd() * 0.22), cw = w * (0.10 + rnd() * 0.16);
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, cw * 0.22, 0, 0, 6.2832);
      ctx.ellipse(cx - cw * 0.4, cy + cw * 0.05, cw * 0.55, cw * 0.16, 0, 0, 6.2832);
      ctx.ellipse(cx + cw * 0.45, cy + cw * 0.04, cw * 0.6, cw * 0.15, 0, 0, 6.2832);
      ctx.fill();
    }

    // far-shore hills
    ctx.fillStyle = pal.hill;
    ctx.beginPath(); ctx.moveTo(-PAD, horizon);
    var hx = -PAD;
    while (hx < w + PAD) {
      var hw = w * (0.10 + rnd() * 0.16);
      var peak = horizon - h * (0.03 + rnd() * 0.09);
      ctx.quadraticCurveTo(hx + hw * 0.5, peak, hx + hw, horizon - h * rnd() * 0.02);
      hx += hw;
    }
    ctx.lineTo(w + PAD, horizon); ctx.closePath(); ctx.fill();

    // distant shoreline skyline silhouette with lit windows
    var baseY = horizon + h * 0.012;
    var bx = -PAD - 10;
    ctx.fillStyle = pal.skyline;
    var buildings = [];
    while (bx < w + PAD + 10) {
      var bw = 18 + rnd() * 46, bh = h * (0.05 + rnd() * 0.13);
      buildings.push({ x: bx, w: bw, h: bh });
      ctx.fillRect(bx, baseY - bh, bw, bh);
      if (rnd() > 0.55) {
        ctx.fillRect(bx + bw * 0.3, baseY - bh - h * 0.018, bw * 0.18, h * 0.02);
      }
      bx += bw + 2 + rnd() * 8;
    }
    ctx.fillStyle = pal.winLit;
    for (var bi = 0; bi < buildings.length; bi++) {
      var b = buildings[bi];
      var cols = Math.max(1, Math.floor(b.w / 10)), rows = Math.max(1, Math.floor(b.h / 11));
      for (var r2 = 0; r2 < rows; r2++) {
        for (var c2 = 0; c2 < cols; c2++) {
          if (rnd() > (info.night ? 0.45 : 0.82)) continue;
          ctx.globalAlpha = 0.55 + rnd() * 0.45;
          ctx.fillRect(b.x + 3 + c2 * 10, baseY - b.h + 4 + r2 * 11, 4, 5);
        }
      }
    }
    ctx.globalAlpha = 1;

    // water band
    var wat = ctx.createLinearGradient(0, waterTopY, 0, quayY);
    wat.addColorStop(0, pal.waterTop); wat.addColorStop(1, pal.waterBot);
    ctx.fillStyle = wat; ctx.fillRect(-PAD, waterTopY, w + PAD * 2, quayY - waterTopY);
    ctx.fillStyle = pal.moon ? 'rgba(210,225,255,0.30)' : 'rgba(255,230,170,0.40)';
    for (var wi = 0; wi < 26; wi++) {
      var wy = waterTopY + 6 + rnd() * (quayY - waterTopY - 14);
      var spread = 8 + (wy - waterTopY) * 0.35;
      var wx = sunX + (rnd() - 0.5) * spread * 2;
      ctx.globalAlpha = 0.25 + rnd() * 0.5;
      ctx.fillRect(wx - 6 - rnd() * 14, wy, 12 + rnd() * 28, 2.5);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.6;
    for (var wv = 0; wv < 40; wv++) {
      var wvx = rnd() * w, wvy = waterTopY + 4 + rnd() * (quayY - waterTopY - 8);
      var wl = 8 + rnd() * 22;
      ctx.beginPath(); ctx.moveTo(wvx, wvy);
      ctx.quadraticCurveTo(wvx + wl * 0.5, wvy - 3, wvx + wl, wvy); ctx.stroke();
    }

    // foreground quay strip: shaded deck, plank seams, bollards
    ctx.fillStyle = pal.quay; ctx.fillRect(-PAD, quayY, w + PAD * 2, h - quayY);
    ctx.fillStyle = pal.quayDark; ctx.fillRect(-PAD, quayY, w + PAD * 2, Math.max(4, h * 0.012));
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1.4;
    var seamStep = Math.max(26, w / 36);
    ctx.beginPath();
    for (var px = -PAD + seamStep * 0.5; px < w + PAD; px += seamStep) {
      ctx.moveTo(px, quayY + 3); ctx.lineTo(px - 3, h);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    for (var py = quayY + (h - quayY) * 0.45; py < h; py += (h - quayY) * 0.3) {
      ctx.moveTo(-PAD, py); ctx.lineTo(w + PAD, py);
    }
    ctx.stroke();
    ctx.fillStyle = pal.quayDark;
    var bolStep = w / 7;
    for (var bo = 0; bo < 7; bo++) {
      var bolX = bolStep * (bo + 0.5) + (rnd() - 0.5) * 14;
      var bolH = (h - quayY) * (0.5 + rnd() * 0.2), bolW = Math.max(8, w * 0.012);
      ctx.beginPath();
      ctx.moveTo(bolX - bolW, quayY + bolH);
      ctx.lineTo(bolX - bolW, quayY + bolH * 0.25);
      ctx.quadraticCurveTo(bolX - bolW, quayY, bolX, quayY);
      ctx.quadraticCurveTo(bolX + bolW, quayY, bolX + bolW, quayY + bolH * 0.25);
      ctx.lineTo(bolX + bolW, quayY + bolH);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(bolX - bolW * 1.25, quayY + bolH * 0.55, bolW * 2.5, Math.max(2, h * 0.006));
    }
  }

  // ---------- drawing helpers ----------
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function poly(ctx, pts) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function ell(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); }
  function ncol(hex, night) { return night ? shade(hex, 0.72) : hex; }

  // ---------- 24 object painters ----------
  var PAINTERS = {
    sailboat: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var hull = ncol(variantColor(variant, '#c94f3d', ['#c94f3d', '#2f7fc4', '#3fae6a', '#e8b23a']), night);
      var sail = ncol('#f6efdd', night), sail2 = ncol('#e8d9b8', night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = sail2;
      poly(ctx, [[0, -s * 0.92], [0, s * 0.18], [s * 0.62, s * 0.18]]); ctx.fill();
      ctx.fillStyle = sail;
      poly(ctx, [[-s * 0.04, -s * 0.78], [-s * 0.04, s * 0.18], [-s * 0.58, s * 0.18]]); ctx.fill();
      ctx.strokeStyle = ncol('#5a4632', night); ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath(); ctx.moveTo(0, -s * 0.95); ctx.lineTo(0, s * 0.3); ctx.stroke();
      ctx.fillStyle = hull;
      poly(ctx, [[-s * 0.72, s * 0.22], [s * 0.72, s * 0.22], [s * 0.5, s * 0.58], [-s * 0.5, s * 0.58]]); ctx.fill();
      ctx.fillStyle = ncol('#ffd23a', night);
      poly(ctx, [[0, -s * 0.95], [s * 0.34, -s * 0.86], [0, -s * 0.78]]); ctx.fill();
      ctx.restore();
    },
    rowboat: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#3f8a5a', ['#3f8a5a', '#c46a2f', '#4a7fc4', '#b84a5a']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = ncol('#7a5a3a', night); ctx.lineWidth = Math.max(2, s * 0.08); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.15, s * 0.1); ctx.lineTo(-s * 0.75, s * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s * 0.2, s * 0.05); ctx.lineTo(s * 0.8, s * 0.55); ctx.stroke();
      ctx.fillStyle = body;
      poly(ctx, [[-s * 0.85, -s * 0.05], [s * 0.85, -s * 0.05], [s * 0.55, s * 0.45], [-s * 0.55, s * 0.45]]); ctx.fill();
      ctx.fillStyle = ncol('#2e6b44', night);
      rr(ctx, -s * 0.62, -s * 0.16, s * 1.24, s * 0.16, s * 0.06); ctx.fill();
      ctx.fillStyle = ncol('#d8b98a', night);
      ctx.fillRect(-s * 0.3, -s * 0.02, s * 0.6, s * 0.12);
      ctx.restore();
    },
    crate: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var wood = ncol(variantColor(variant, '#b07f4a', ['#b07f4a', '#8a6a44', '#c49a62']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = wood; rr(ctx, -s * 0.62, -s * 0.52, s * 1.24, s * 1.04, s * 0.08); ctx.fill();
      ctx.strokeStyle = ncol('#6e4f2c', night); ctx.lineWidth = Math.max(2, s * 0.09);
      ctx.strokeRect(-s * 0.62, -s * 0.52, s * 1.24, s * 1.04);
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, -s * 0.52); ctx.lineTo(s * 0.62, s * 0.52);
      ctx.moveTo(s * 0.62, -s * 0.52); ctx.lineTo(-s * 0.62, s * 0.52);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, -s * 0.18); ctx.lineTo(s * 0.62, -s * 0.18);
      ctx.moveTo(-s * 0.62, s * 0.18); ctx.lineTo(s * 0.62, s * 0.18);
      ctx.stroke();
      ctx.restore();
    },
    barrel: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var wood = ncol(variantColor(variant, '#8a5f38', ['#8a5f38', '#6e7f4a', '#4a6f8a']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = wood;
      ctx.beginPath();
      ctx.moveTo(-s * 0.45, -s * 0.62);
      ctx.quadraticCurveTo(-s * 0.68, 0, -s * 0.45, s * 0.62);
      ctx.lineTo(s * 0.45, s * 0.62);
      ctx.quadraticCurveTo(s * 0.68, 0, s * 0.45, -s * 0.62);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ncol('#3d3d44', night); ctx.lineWidth = Math.max(2, s * 0.1);
      [-0.42, 0, 0.42].forEach(function (fy) {
        ctx.beginPath();
        ctx.moveTo(-s * (0.5 + (fy === 0 ? 0.16 : 0)), s * fy);
        ctx.quadraticCurveTo(0, s * fy + s * 0.1, s * (0.5 + (fy === 0 ? 0.16 : 0)), s * fy);
        ctx.stroke();
      });
      ctx.strokeStyle = ncol('#5f4126', night); ctx.lineWidth = Math.max(1.5, s * 0.05);
      [-0.28, 0.28].forEach(function (fx) {
        ctx.beginPath(); ctx.moveTo(s * fx, -s * 0.6); ctx.lineTo(s * fx, s * 0.6); ctx.stroke();
      });
      ctx.restore();
    },
    buoy: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var main = ncol(variantColor(variant, '#e8442e', ['#e8442e', '#f28c28', '#2f9e6e']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = main;
      ctx.beginPath(); ctx.arc(0, s * 0.12, s * 0.52, 0, 6.2832); ctx.fill();
      ctx.fillStyle = ncol('#f6f2e8', night);
      ctx.fillRect(-s * 0.52, -s * 0.05, s * 1.04, s * 0.26);
      ctx.fillStyle = ncol('#ffd23a', night);
      poly(ctx, [[0, -s * 0.72], [s * 0.2, -s * 0.32], [-s * 0.2, -s * 0.32]]); ctx.fill();
      ctx.fillStyle = ncol('#33333c', night);
      ctx.beginPath(); ctx.arc(0, -s * 0.78, s * 0.09, 0, 6.2832); ctx.fill();
      if (night) {
        ctx.fillStyle = 'rgba(255,210,90,0.35)';
        ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.8, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    },
    gull: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#f2f4f6', ['#f2f4f6', '#d8dee6', '#ffffff']), night);
      var rnd = seedRand(seed);
      var flap = rnd() > 0.5 ? 1 : -1;
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = body;
      ell(ctx, 0, 0, s * 0.55, s * 0.3); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.42, -s * 0.22, s * 0.24, 0, 6.2832); ctx.fill();
      ctx.fillStyle = ncol('#9fb4c4', night);
      poly(ctx, [[-s * 0.1, -s * 0.08], [-s * 0.85, -s * 0.3 * flap - s * 0.15], [-s * 0.55, s * 0.12]]); ctx.fill();
      poly(ctx, [[s * 0.15, -s * 0.12], [s * 0.7, -s * 0.42 * flap - s * 0.1], [s * 0.5, s * 0.1]]); ctx.fill();
      ctx.fillStyle = ncol('#f28c28', night);
      poly(ctx, [[s * 0.6, -s * 0.26], [s * 0.92, -s * 0.18], [s * 0.6, -s * 0.12]]); ctx.fill();
      ctx.fillStyle = ncol('#22242a', night);
      ctx.beginPath(); ctx.arc(s * 0.46, -s * 0.26, Math.max(1.6, s * 0.06), 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    flag: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var cloth = ncol(variantColor(variant, '#e8442e', ['#e8442e', '#2f7fc4', '#2f9e6e', '#f2c230']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = ncol('#5a4632', night); ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.75); ctx.lineTo(-s * 0.4, -s * 0.75); ctx.stroke();
      ctx.fillStyle = ncol('#ffd23a', night);
      ctx.beginPath(); ctx.arc(-s * 0.4, -s * 0.8, s * 0.1, 0, 6.2832); ctx.fill();
      ctx.fillStyle = cloth;
      poly(ctx, [[-s * 0.4, -s * 0.75], [s * 0.65, -s * 0.5], [-s * 0.4, -s * 0.25]]); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(-s * 0.05, -s * 0.5, s * 0.13, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    net: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var rope = ncol(variantColor(variant, '#c8a86a', ['#c8a86a', '#8fae8a', '#7a9ab8']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = rope; ctx.lineWidth = Math.max(1.6, s * 0.055);
      ctx.beginPath();
      for (var i = -3; i <= 3; i++) {
        ctx.moveTo(s * i * 0.22, -s * 0.62);
        ctx.quadraticCurveTo(s * i * 0.22 + s * 0.12, 0, s * i * 0.22, s * 0.62);
        ctx.moveTo(-s * 0.66, s * i * 0.2);
        ctx.quadraticCurveTo(0, s * i * 0.2 + s * 0.1, s * 0.66, s * i * 0.2);
      }
      ctx.stroke();
      ctx.strokeStyle = ncol('#7a5f36', night); ctx.lineWidth = Math.max(2.4, s * 0.09);
      ctx.beginPath(); ctx.moveTo(-s * 0.7, -s * 0.62); ctx.lineTo(s * 0.7, -s * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.7, s * 0.62); ctx.lineTo(s * 0.7, s * 0.62); ctx.stroke();
      ctx.restore();
    },
    stall: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var stripe = ncol(variantColor(variant, '#e8442e', ['#e8442e', '#2f7fc4', '#f28c28']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = ncol('#7a5a3a', night);
      ctx.fillRect(-s * 0.62, -s * 0.1, s * 0.1, s * 0.75);
      ctx.fillRect(s * 0.52, -s * 0.1, s * 0.1, s * 0.75);
      ctx.fillStyle = ncol('#a67c4e', night);
      rr(ctx, -s * 0.75, s * 0.08, s * 1.5, s * 0.3, s * 0.05); ctx.fill();
      for (var i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? ncol('#f6f2e8', night) : stripe;
        var cx0 = -s * 0.85 + i * s * (1.7 / 6);
        poly(ctx, [[cx0, -s * 0.38], [cx0 + s * (1.7 / 6), -s * 0.38], [cx0 + s * (1.7 / 6) + s * 0.08, -s * 0.78], [cx0 + s * 0.08, -s * 0.78]]); ctx.fill();
      }
      for (var j = 0; j < 7; j++) {
        ctx.fillStyle = ncol(j % 2 ? '#f28c28' : '#3fae6a', night);
        ctx.beginPath(); ctx.arc(-s * 0.45 + j * s * 0.15, -s * 0.02 - (j % 3) * s * 0.05, s * 0.11, 0, 6.2832); ctx.fill();
      }
      if (night) {
        ctx.fillStyle = 'rgba(255,200,110,0.22)';
        ctx.beginPath(); ctx.arc(0, -s * 0.1, s * 0.85, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    },
    lantern: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var paper = ncol(variantColor(variant, '#e85a3a', ['#e85a3a', '#f2c230', '#e85a8a', '#3fae9a']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = ncol('#4a3a2a', night); ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.lineTo(0, -s * 0.45); ctx.stroke();
      if (night) {
        var glow = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 1.15);
        glow.addColorStop(0, 'rgba(255,205,110,0.85)'); glow.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 1.15, 0, 6.2832); ctx.fill();
      }
      ctx.fillStyle = paper;
      ell(ctx, 0, 0, s * 0.5, s * 0.58); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(1.4, s * 0.05);
      [-0.28, 0, 0.28].forEach(function (fy) {
        ctx.beginPath(); ctx.ellipse(0, s * fy, s * 0.5 * Math.sqrt(Math.max(0.05, 1 - (fy / 0.58) * (fy / 0.58))), s * 0.12, 0, 0, 6.2832); ctx.stroke();
      });
      ctx.fillStyle = ncol('#8a2f1d', night);
      ctx.fillRect(-s * 0.2, -s * 0.66, s * 0.4, s * 0.14);
      ctx.fillRect(-s * 0.2, s * 0.52, s * 0.4, s * 0.14);
      ctx.strokeStyle = ncol('#f2c230', night); ctx.lineWidth = Math.max(1.6, s * 0.06);
      ctx.beginPath(); ctx.moveTo(0, s * 0.66); ctx.lineTo(0, s * 0.9); ctx.stroke();
      ctx.restore();
    },
    lighthouse: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var band = ncol(variantColor(variant, '#e8442e', ['#e8442e', '#2f2f38', '#2f7fc4']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = ncol('#f6f2e8', night);
      poly(ctx, [[-s * 0.42, s * 0.75], [-s * 0.28, -s * 0.45], [s * 0.28, -s * 0.45], [s * 0.42, s * 0.75]]); ctx.fill();
      ctx.fillStyle = band;
      poly(ctx, [[-s * 0.355, -s * 0.08], [s * 0.355, -s * 0.08], [s * 0.375, s * 0.18], [-s * 0.375, s * 0.18]]); ctx.fill();
      poly(ctx, [[-s * 0.305, -s * 0.45], [s * 0.305, -s * 0.45], [s * 0.325, -s * 0.3], [-s * 0.325, -s * 0.3]]); ctx.fill();
      ctx.fillStyle = ncol('#33333c', night);
      ctx.fillRect(-s * 0.32, -s * 0.62, s * 0.64, s * 0.2);
      ctx.fillStyle = night ? '#ffe9a8' : ncol('#ffd23a', night);
      ctx.fillRect(-s * 0.18, -s * 0.6, s * 0.36, s * 0.16);
      if (night) {
        ctx.fillStyle = 'rgba(255,225,150,0.35)';
        poly(ctx, [[s * 0.18, -s * 0.52], [s * 1.1, -s * 0.3], [s * 1.1, -s * 0.62]]); ctx.fill();
      }
      ctx.fillStyle = ncol('#c93a2a', night);
      poly(ctx, [[-s * 0.42, -s * 0.62], [0, -s * 0.95], [s * 0.42, -s * 0.62]]); ctx.fill();
      ctx.fillStyle = ncol('#5a4632', night);
      rr(ctx, -s * 0.12, s * 0.3, s * 0.24, s * 0.45, s * 0.08); ctx.fill();
      ctx.restore();
    },
    umbrella: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var cloth = ncol(variantColor(variant, '#2f7fc4', ['#2f7fc4', '#e85a8a', '#f2c230', '#e8442e']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = ncol('#5a4632', night); ctx.lineWidth = Math.max(2, s * 0.08); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -s * 0.25); ctx.lineTo(0, s * 0.55);
      ctx.quadraticCurveTo(0, s * 0.8, s * 0.25, s * 0.78); ctx.stroke();
      ctx.fillStyle = cloth;
      ctx.beginPath();
      ctx.moveTo(-s * 0.85, s * 0.05);
      ctx.quadraticCurveTo(0, -s * 0.95, s * 0.85, s * 0.05);
      ctx.quadraticCurveTo(s * 0.55, -s * 0.12, s * 0.28, s * 0.05);
      ctx.quadraticCurveTo(0, -s * 0.12, -s * 0.28, s * 0.05);
      ctx.quadraticCurveTo(-s * 0.55, -s * 0.12, -s * 0.85, s * 0.05);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = Math.max(1.4, s * 0.05);
      [-0.42, 0, 0.42].forEach(function (fx) {
        ctx.beginPath(); ctx.moveTo(0, -s * 0.72); ctx.quadraticCurveTo(s * fx * 0.6, -s * 0.3, s * fx * 1.4, s * 0.02); ctx.stroke();
      });
      ctx.fillStyle = ncol('#33333c', night);
      ctx.beginPath(); ctx.arc(0, -s * 0.78, s * 0.09, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    bucket: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#2f9e8a', ['#2f9e8a', '#e8442e', '#2f7fc4', '#f2c230']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = ncol('#8a8f96', night); ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath(); ctx.arc(0, -s * 0.15, s * 0.5, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = body;
      poly(ctx, [[-s * 0.52, -s * 0.3], [s * 0.52, -s * 0.3], [s * 0.4, s * 0.6], [-s * 0.4, s * 0.6]]); ctx.fill();
      ctx.fillStyle = ncol('#5fc4d8', night);
      ell(ctx, 0, -s * 0.3, s * 0.52, s * 0.14); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ell(ctx, -s * 0.18, -s * 0.32, s * 0.18, s * 0.06); ctx.fill();
      ctx.restore();
    },
    oranges: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var fruit = ncol(variantColor(variant, '#f28c28', ['#f28c28', '#e86a2a', '#f2a83a']), night);
      ctx.save(); ctx.translate(x, y);
      var spots = [[-0.32, -0.18], [0, -0.26], [0.32, -0.18], [-0.16, 0.02], [0.16, 0.02], [0, -0.02]];
      spots.forEach(function (p) {
        ctx.fillStyle = fruit;
        ctx.beginPath(); ctx.arc(s * p[0], s * p[1], s * 0.2, 0, 6.2832); ctx.fill();
        ctx.fillStyle = ncol('#3fae6a', night);
        ctx.beginPath(); ctx.arc(s * p[0] + s * 0.06, s * p[1] - s * 0.18, s * 0.07, 0, 6.2832); ctx.fill();
      });
      ctx.fillStyle = ncol('#8a5f38', night);
      poly(ctx, [[-s * 0.58, s * 0.12], [s * 0.58, s * 0.12], [s * 0.42, s * 0.62], [-s * 0.42, s * 0.62]]); ctx.fill();
      ctx.strokeStyle = ncol('#5f4126', night); ctx.lineWidth = Math.max(1.6, s * 0.06);
      ctx.beginPath(); ctx.moveTo(-s * 0.5, s * 0.36); ctx.lineTo(s * 0.5, s * 0.36); ctx.stroke();
      ctx.restore();
    },
    greens: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var leaf = ncol(variantColor(variant, '#3fae6a', ['#3fae6a', '#5fc45a', '#2f8a4a']), night);
      var rnd = seedRand(seed);
      ctx.save(); ctx.translate(x, y);
      for (var i = 0; i < 6; i++) {
        var lx = -s * 0.4 + i * s * 0.16, ly = -s * (0.15 + rnd() * 0.3);
        ctx.fillStyle = leaf;
        ell(ctx, lx, ly, s * 0.16, s * 0.3); ctx.fill();
        ctx.fillStyle = ncol('#7ed492', night);
        ell(ctx, lx - s * 0.04, ly - s * 0.08, s * 0.08, s * 0.16); ctx.fill();
      }
      ctx.fillStyle = ncol('#8a5f38', night);
      poly(ctx, [[-s * 0.58, s * 0.08], [s * 0.58, s * 0.08], [s * 0.42, s * 0.62], [-s * 0.42, s * 0.62]]); ctx.fill();
      ctx.strokeStyle = ncol('#5f4126', night); ctx.lineWidth = Math.max(1.6, s * 0.06);
      ctx.beginPath(); ctx.moveTo(-s * 0.5, s * 0.34); ctx.lineTo(s * 0.5, s * 0.34); ctx.stroke();
      ctx.restore();
    },
    signpost: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var board = ncol(variantColor(variant, '#2f7fc4', ['#2f7fc4', '#e8442e', '#3fae6a']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = ncol('#6e4f2c', night);
      ctx.fillRect(-s * 0.09, -s * 0.2, s * 0.18, s * 0.95);
      ctx.fillStyle = board;
      poly(ctx, [[-s * 0.55, -s * 0.62], [s * 0.55, -s * 0.62], [s * 0.8, -s * 0.42], [s * 0.55, -s * 0.22], [-s * 0.55, -s * 0.22]]); ctx.fill();
      poly(ctx, [[-s * 0.55, -s * 0.14], [s * 0.3, -s * 0.14], [s * 0.55, 0.04], [s * 0.3, s * 0.22], [-s * 0.55, s * 0.22]]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.6, s * 0.06);
      ctx.beginPath(); ctx.moveTo(-s * 0.35, -s * 0.42); ctx.lineTo(s * 0.35, -s * 0.42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.35, s * 0.04); ctx.lineTo(s * 0.1, s * 0.04); ctx.stroke();
      ctx.restore();
    },
    wheel: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var wood = ncol(variantColor(variant, '#8a5f38', ['#8a5f38', '#6e4f2c', '#a67c4e']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = wood; ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.4, s * 0.11);
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * 6.2832;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.3);
        ctx.lineTo(Math.cos(a) * s * 0.82, Math.sin(a) * s * 0.82);
        ctx.stroke();
        ctx.fillStyle = wood;
        ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.82, Math.sin(a) * s * 0.82, s * 0.09, 0, 6.2832); ctx.fill();
      }
      ctx.lineWidth = Math.max(2.4, s * 0.13);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = ncol('#5f4126', night);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    starfish: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#f28c4a', ['#f28c4a', '#e85a7a', '#f2c230']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = body;
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + (i / 10) * 6.2832;
        var rad = i % 2 ? s * 0.38 : s * 0.85;
        var px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.14, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    rope: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var cord = ncol(variantColor(variant, '#c8a86a', ['#c8a86a', '#a8874f', '#8fae8a']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = cord; ctx.lineCap = 'round';
      [0.62, 0.44, 0.26].forEach(function (rrad, idx) {
        ctx.lineWidth = Math.max(2.4, s * (0.16 - idx * 0.02));
        ctx.beginPath(); ctx.arc(0, 0, s * rrad, 0, 6.2832); ctx.stroke();
      });
      ctx.lineWidth = Math.max(2.4, s * 0.13);
      ctx.beginPath(); ctx.moveTo(s * 0.55, s * 0.3);
      ctx.quadraticCurveTo(s * 0.95, s * 0.55, s * 0.8, s * 0.8); ctx.stroke();
      ctx.restore();
    },
    fishcrate: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var box = ncol(variantColor(variant, '#4a7fc4', ['#4a7fc4', '#e8442e', '#2f9e6e']), night);
      var rnd = seedRand(seed);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = box;
      poly(ctx, [[-s * 0.65, -s * 0.1], [s * 0.65, -s * 0.1], [s * 0.52, s * 0.55], [-s * 0.52, s * 0.55]]); ctx.fill();
      ctx.fillStyle = ncol('#b8d4e8', night);
      for (var i = 0; i < 3; i++) {
        var fx = -s * 0.3 + i * s * 0.3;
        poly(ctx, [[fx - s * 0.14, -s * 0.08], [fx, -s * 0.5 - rnd() * s * 0.1], [fx + s * 0.14, -s * 0.08]]); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = Math.max(1.6, s * 0.06);
      ctx.beginPath(); ctx.moveTo(-s * 0.58, s * 0.22); ctx.lineTo(s * 0.58, s * 0.22); ctx.stroke();
      ctx.restore();
    },
    palm: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var leaf = ncol(variantColor(variant, '#3fae6a', ['#3fae6a', '#2f8a5a', '#5fc45a']), night);
      var pot = ncol('#c96a4a', night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = ncol('#7a5f36', night); ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, s * 0.25);
      ctx.quadraticCurveTo(s * 0.12, -s * 0.2, 0, -s * 0.45); ctx.stroke();
      ctx.fillStyle = leaf;
      for (var i = 0; i < 6; i++) {
        var a = -2.6 + i * 0.55;
        var ex = Math.cos(a) * s * 0.7, ey = -s * 0.45 + Math.sin(a) * s * 0.4 + s * 0.25;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.45);
        ctx.quadraticCurveTo(Math.cos(a) * s * 0.4, -s * 0.45 + Math.sin(a) * s * 0.3, ex, ey);
        ctx.quadraticCurveTo(Math.cos(a) * s * 0.35, -s * 0.45 + Math.sin(a) * s * 0.3 + s * 0.14, 0, -s * 0.4);
        ctx.fill();
      }
      ctx.fillStyle = pot;
      poly(ctx, [[-s * 0.38, s * 0.3], [s * 0.38, s * 0.3], [s * 0.28, s * 0.72], [-s * 0.28, s * 0.72]]); ctx.fill();
      ctx.fillStyle = ncol('#a84f35', night);
      ctx.fillRect(-s * 0.42, s * 0.24, s * 0.84, s * 0.12);
      ctx.restore();
    },
    ball: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var c1 = ncol(variantColor(variant, '#e8442e', ['#e8442e', '#2f7fc4', '#f2c230']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = ncol('#f6f2e8', night);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, 6.2832); ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.arc(0, 0, s * 0.55, -0.6, 0.9); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 2.4, 3.9); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ncol('#2f7fc4', night);
      ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 1.5, 2.0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.22, s * 0.13, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    shell: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#f2c9a8', ['#f2c9a8', '#f2a8c9', '#c9d8f2']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.55);
      ctx.quadraticCurveTo(-s * 0.85, s * 0.1, -s * 0.6, -s * 0.45);
      ctx.quadraticCurveTo(0, -s * 0.85, s * 0.6, -s * 0.45);
      ctx.quadraticCurveTo(s * 0.85, s * 0.1, 0, s * 0.55);
      ctx.fill();
      ctx.strokeStyle = ncol('#b87f5f', night); ctx.lineWidth = Math.max(1.4, s * 0.05);
      [-0.45, -0.22, 0, 0.22, 0.45].forEach(function (fx) {
        ctx.beginPath(); ctx.moveTo(0, s * 0.5);
        ctx.quadraticCurveTo(s * fx * 0.7, 0, s * fx * 1.3, -s * 0.42); ctx.stroke();
      });
      ctx.restore();
    },
    anchorsign: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var board = ncol(variantColor(variant, '#2f5f7f', ['#2f5f7f', '#7f4a2f', '#3a3a44']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = board;
      rr(ctx, -s * 0.62, -s * 0.55, s * 1.24, s * 1.1, s * 0.12); ctx.fill();
      ctx.strokeStyle = ncol('#f6f2e8', night); ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -s * 0.35); ctx.lineTo(0, s * 0.38); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.25, -s * 0.12); ctx.lineTo(s * 0.25, -s * 0.12); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, s * 0.18, s * 0.3, 0.15 * Math.PI, 0.85 * Math.PI, false); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, s * 0.3); ctx.lineTo(-s * 0.42, s * 0.12); ctx.lineTo(-s * 0.18, s * 0.16);
      ctx.moveTo(s * 0.3, s * 0.3); ctx.lineTo(s * 0.42, s * 0.12); ctx.lineTo(s * 0.18, s * 0.16);
      ctx.stroke();
      ctx.fillStyle = ncol('#ffd23a', night);
      ctx.beginPath(); ctx.arc(0, -s * 0.42, s * 0.09, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    // ---- scenes.js types added in the integration pass ----
    boat: function (ctx, x, y, s, seed, variant) {
      // small motorboat: hull + cabin + windshield (distinct from the
      // oared rowboat and the sailboat)
      var night = isNightVariant(variant);
      var hull = ncol(variantColor(variant, '#c0392b', ['#c0392b', '#2e6f9e', '#e67e22', '#16a085', '#7d4a2d']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = Math.max(1.6, s * 0.06); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.95, s * 0.62); ctx.lineTo(-s * 0.45, s * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.35, s * 0.72); ctx.lineTo(s * 0.1, s * 0.72); ctx.stroke();
      ctx.fillStyle = ncol('#f6f2e8', night);
      rr(ctx, -s * 0.38, -s * 0.52, s * 0.66, s * 0.5, s * 0.08); ctx.fill();
      ctx.fillStyle = hull;
      rr(ctx, -s * 0.44, -s * 0.62, s * 0.78, s * 0.14, s * 0.05); ctx.fill();
      ctx.fillStyle = night ? '#ffd98a' : ncol('#33566e', night);
      poly(ctx, [[s * 0.08, -s * 0.44], [s * 0.34, -s * 0.44], [s * 0.42, -s * 0.2], [s * 0.08, -s * 0.2]]); ctx.fill();
      ctx.fillStyle = night ? '#ffce7a' : ncol('#4a7d9e', night);
      ctx.fillRect(-s * 0.3, -s * 0.44, s * 0.26, s * 0.24);
      ctx.fillStyle = hull;
      poly(ctx, [[-s * 0.9, -s * 0.02], [s * 0.95, -s * 0.02], [s * 0.62, s * 0.48], [-s * 0.62, s * 0.48]]); ctx.fill();
      ctx.fillStyle = ncol('#f6f2e8', night);
      ctx.fillRect(-s * 0.9, s * 0.02, s * 1.85, s * 0.11);
      ctx.fillStyle = ncol('#ffd23a', night);
      ctx.beginPath(); ctx.arc(-s * 0.4, -s * 0.7, s * 0.09, 0, 6.2832); ctx.fill();
      if (night) {
        ctx.fillStyle = 'rgba(255,210,110,0.3)';
        ctx.beginPath(); ctx.arc(-s * 0.4, -s * 0.7, s * 0.3, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    },
    basket: function (ctx, x, y, s, seed, variant) {
      // woven basket heaped with round produce; the heap palette is
      // seeded per object so neighbouring baskets differ
      var night = isNightVariant(variant);
      var weave = ncol(variantColor(variant, '#c98a4b', ['#c98a4b', '#a9743f', '#dda15e', '#606c38']), night);
      var rnd = seedRand(seed);
      var sets = [
        ['#f28c28', '#e86a2a', '#f2a83a'],
        ['#3fae6a', '#5fc45a', '#2f8a4a'],
        ['#d1495b', '#e63946', '#ef476f']
      ];
      var fruit = sets[Math.floor(rnd() * sets.length) % sets.length];
      ctx.save(); ctx.translate(x, y);
      var spots = [[-0.34, -0.3], [-0.12, -0.44], [0.12, -0.44], [0.34, -0.3], [0, -0.3], [-0.22, -0.18], [0.22, -0.18]];
      for (var i = 0; i < spots.length; i++) {
        ctx.fillStyle = ncol(fruit[i % fruit.length], night);
        ctx.beginPath(); ctx.arc(s * spots[i][0], s * spots[i][1], s * 0.17, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(s * spots[i][0] - s * 0.05, s * spots[i][1] - s * 0.06, s * 0.05, 0, 6.2832); ctx.fill();
      }
      ctx.fillStyle = weave;
      poly(ctx, [[-s * 0.62, -s * 0.12], [s * 0.62, -s * 0.12], [s * 0.46, s * 0.62], [-s * 0.46, s * 0.62]]); ctx.fill();
      ctx.strokeStyle = ncol('#6e4f2c', night); ctx.lineWidth = Math.max(1.6, s * 0.06);
      [0.08, 0.28, 0.48].forEach(function (fy) {
        ctx.beginPath(); ctx.moveTo(-s * (0.62 - fy * 0.25), s * fy); ctx.lineTo(s * (0.62 - fy * 0.25), s * fy); ctx.stroke();
      });
      [-0.36, -0.12, 0.12, 0.36].forEach(function (fx) {
        ctx.beginPath(); ctx.moveTo(s * fx, -s * 0.12); ctx.lineTo(s * fx * 0.75, s * 0.62); ctx.stroke();
      });
      ctx.fillStyle = ncol('#8a5f38', night);
      ell(ctx, 0, -s * 0.12, s * 0.62, s * 0.12); ctx.fill();
      ctx.restore();
    },
    cloud: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#ffffff', ['#ffffff', '#e9ecef', '#ffd9c0', '#c3d4e8']), night);
      var rnd = seedRand(seed);
      var stretch = 0.9 + rnd() * 0.35;
      ctx.save(); ctx.translate(x, y); ctx.scale(stretch, 1);
      ctx.fillStyle = body;
      ell(ctx, -s * 0.42, s * 0.08, s * 0.42, s * 0.3); ctx.fill();
      ell(ctx, 0, -s * 0.14, s * 0.52, s * 0.42); ctx.fill();
      ell(ctx, s * 0.44, s * 0.06, s * 0.4, s * 0.28); ctx.fill();
      ctx.fillRect(-s * 0.8, s * 0.02, s * 1.6, s * 0.3);
      ctx.fillStyle = night ? 'rgba(120,140,190,0.35)' : 'rgba(150,170,200,0.28)';
      ell(ctx, 0, s * 0.3, s * 0.75, s * 0.14); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ell(ctx, -s * 0.18, -s * 0.3, s * 0.3, s * 0.16); ctx.fill();
      ctx.restore();
    },
    house: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var wall = ncol(variantColor(variant, '#b08968', ['#b08968', '#7f5539', '#9c6644', '#5d6d7a']), night);
      var roof = ncol('#8a3b2e', night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = wall;
      ctx.fillRect(-s * 0.55, -s * 0.12, s * 1.1, s * 0.78);
      ctx.fillStyle = roof;
      poly(ctx, [[-s * 0.72, -s * 0.1], [0, -s * 0.72], [s * 0.72, -s * 0.1]]); ctx.fill();
      ctx.fillStyle = ncol('#6e4f2c', night);
      ctx.fillRect(s * 0.32, -s * 0.62, s * 0.16, s * 0.34);
      ctx.fillStyle = ncol('#5a4632', night);
      rr(ctx, -s * 0.14, s * 0.18, s * 0.28, s * 0.48, s * 0.05); ctx.fill();
      ctx.fillStyle = night ? '#ffd98a' : ncol('#bfe0f2', night);
      ctx.fillRect(-s * 0.44, s * 0.08, s * 0.24, s * 0.26);
      ctx.fillRect(s * 0.2, s * 0.08, s * 0.24, s * 0.26);
      ctx.strokeStyle = ncol('#4a3520', night); ctx.lineWidth = Math.max(1.4, s * 0.05);
      ctx.strokeRect(-s * 0.44, s * 0.08, s * 0.24, s * 0.26);
      ctx.strokeRect(s * 0.2, s * 0.08, s * 0.24, s * 0.26);
      if (night) {
        ctx.fillStyle = 'rgba(255,205,110,0.25)';
        ctx.beginPath(); ctx.arc(-s * 0.32, s * 0.2, s * 0.3, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(s * 0.32, s * 0.2, s * 0.3, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    },
    lamp: function (ctx, x, y, s, seed, variant) {
      // street lamp on a post (distinct silhouette from the paper lantern)
      var night = isNightVariant(variant);
      var metal = ncol('#37424e', night);
      var glass = night ? '#ffd98a' : ncol(variantColor(variant, '#ffe6a3', ['#ffd166', '#f4a261', '#e9c46a', '#ffe6a3']), night);
      ctx.save(); ctx.translate(x, y);
      if (night) {
        var glow = ctx.createRadialGradient(0, -s * 0.42, s * 0.08, 0, -s * 0.42, s * 1.05);
        glow.addColorStop(0, 'rgba(255,205,110,0.8)'); glow.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -s * 0.42, s * 1.05, 0, 6.2832); ctx.fill();
      }
      ctx.fillStyle = metal;
      poly(ctx, [[-s * 0.2, s * 0.78], [s * 0.2, s * 0.78], [s * 0.09, s * 0.55], [-s * 0.09, s * 0.55]]); ctx.fill();
      ctx.fillRect(-s * 0.05, -s * 0.18, s * 0.1, s * 0.75);
      ctx.fillStyle = glass;
      poly(ctx, [[-s * 0.24, -s * 0.62], [s * 0.24, -s * 0.62], [s * 0.17, -s * 0.18], [-s * 0.17, -s * 0.18]]); ctx.fill();
      ctx.fillStyle = metal;
      poly(ctx, [[-s * 0.32, -s * 0.62], [0, -s * 0.88], [s * 0.32, -s * 0.62]]); ctx.fill();
      ctx.fillRect(-s * 0.2, -s * 0.18, s * 0.4, s * 0.08);
      ctx.beginPath(); ctx.arc(0, -s * 0.92, s * 0.07, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    star: function (ctx, x, y, s, seed, variant) {
      // 4-point sparkle (distinct from the chunky starfish)
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#ffe66d', ['#ffe66d', '#fff3b0', '#ffd166', '#ffffff']), night);
      ctx.save(); ctx.translate(x, y);
      var glow = ctx.createRadialGradient(0, 0, s * 0.05, 0, 0, s * 0.95);
      glow.addColorStop(0, night ? 'rgba(255,240,170,0.5)' : 'rgba(255,240,170,0.22)');
      glow.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 0.95, 0, 6.2832); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.88);
      ctx.quadraticCurveTo(s * 0.14, -s * 0.14, s * 0.88, 0);
      ctx.quadraticCurveTo(s * 0.14, s * 0.14, 0, s * 0.88);
      ctx.quadraticCurveTo(-s * 0.14, s * 0.14, -s * 0.88, 0);
      ctx.quadraticCurveTo(-s * 0.14, -s * 0.14, 0, -s * 0.88);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.13, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    moon: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#e9e4d8', ['#e9e4d8', '#dfe9ff', '#f2e3b3']), night);
      ctx.save(); ctx.translate(x, y);
      var glow = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s * 1.25);
      glow.addColorStop(0, 'rgba(220,232,255,0.35)'); glow.addColorStop(1, 'rgba(220,232,255,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 1.25, 0, 6.2832); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(s * 0.22, -s * 0.82);
      ctx.quadraticCurveTo(-s * 1.0, 0, s * 0.22, s * 0.82);
      ctx.quadraticCurveTo(s * 0.52, 0, s * 0.22, -s * 0.82);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(160,165,180,0.4)';
      ctx.beginPath(); ctx.arc(-s * 0.42, -s * 0.3, s * 0.11, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(-s * 0.55, s * 0.18, s * 0.08, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(-s * 0.28, s * 0.42, s * 0.06, 0, 6.2832); ctx.fill();
      ctx.restore();
    },
    fish: function (ctx, x, y, s, seed, variant) {
      var night = isNightVariant(variant);
      var body = ncol(variantColor(variant, '#f77f00', ['#f77f00', '#90be6d', '#43aa8b', '#f9c74f']), night);
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = body;
      poly(ctx, [[-s * 0.55, 0], [-s * 0.98, -s * 0.42], [-s * 0.92, 0], [-s * 0.98, s * 0.42]]); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, 0);
      ctx.quadraticCurveTo(-s * 0.1, -s * 0.48, s * 0.55, -s * 0.3);
      ctx.quadraticCurveTo(s * 0.85, -s * 0.12, s * 0.85, 0);
      ctx.quadraticCurveTo(s * 0.85, s * 0.12, s * 0.55, s * 0.3);
      ctx.quadraticCurveTo(-s * 0.1, s * 0.48, -s * 0.62, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      poly(ctx, [[-s * 0.05, -s * 0.4], [s * 0.25, -s * 0.62], [s * 0.45, -s * 0.32]]); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(1.4, s * 0.05);
      ctx.beginPath(); ctx.arc(s * 0.42, 0, s * 0.24, -1.1, 1.1); ctx.stroke();
      ctx.fillStyle = ncol('#22242a', night);
      ctx.beginPath(); ctx.arc(s * 0.58, -s * 0.08, Math.max(1.6, s * 0.07), 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.moveTo(-s * 0.25, -s * 0.3); ctx.quadraticCurveTo(-s * 0.1, 0, -s * 0.25, s * 0.3); ctx.stroke();
      ctx.restore();
    }
  };

  // Canonical scene types: exactly the 24 scenes.js emits (diffgen uses
  // TT.OBJECT_TYPES as its fallback pool, so this list must not drift).
  var OBJECT_TYPES = ['boat', 'sailboat', 'crate', 'barrel', 'buoy', 'gull', 'flag', 'net',
    'stall', 'lantern', 'lighthouse', 'umbrella', 'bucket', 'basket', 'signpost', 'wheel',
    'cloud', 'anchor', 'rope', 'fish', 'house', 'lamp', 'star', 'moon'];

  var ALIASES = {
    fishingnet: 'net', net: 'net',
    marketstall: 'stall', stall: 'stall',
    shipwheel: 'wheel', wheel: 'wheel',
    starfishdecoration: 'starfish', starfishdecor: 'starfish',
    ropecoil: 'rope', rope: 'rope',
    fishcrate: 'fishcrate',
    palmpot: 'palm', plantpot: 'palm', palmplant: 'palm', palm: 'palm', plant: 'palm',
    beachball: 'ball', ball: 'ball',
    anchorsign: 'anchorsign', anchor: 'anchorsign',
    basketoranges: 'oranges', basketoforanges: 'oranges', oranges: 'oranges',
    basketgreens: 'greens', basketofgreens: 'greens', greens: 'greens',
    paperlantern: 'lantern', lantern: 'lantern',
    sailboat: 'sailboat', rowboat: 'rowboat', crate: 'crate', barrel: 'barrel',
    buoy: 'buoy', gull: 'gull', seagull: 'gull', flag: 'flag',
    lighthouse: 'lighthouse', umbrella: 'umbrella', bucket: 'bucket',
    signpost: 'signpost', shell: 'shell',
    // scenes.js vocabulary (integration pass): every emitted type has a
    // real painter now; near-synonyms fold onto the closest silhouette.
    boat: 'boat', motorboat: 'boat', fishingboat: 'boat',
    basket: 'basket', basketofapples: 'basket', apples: 'basket', produce: 'basket',
    cloud: 'cloud', moon: 'moon', crescent: 'moon', crescentmoon: 'moon',
    house: 'house', cottage: 'house', harborhouse: 'house',
    lamp: 'lamp', streetlamp: 'lamp', lamppost: 'lamp', lamplight: 'lamp',
    star: 'star', sparkle: 'star', nightstar: 'star',
    fish: 'fish', fishes: 'fish', fishsilhouette: 'fish'
  };
  function canon(type) {
    if (typeof type !== 'string') return null;
    var k = type.toLowerCase().replace(/[^a-z0-9]/g, '');
    return ALIASES[k] || (PAINTERS[k] && k) || null;
  }

  // Plates/screens pass scenes.js object.scale: a multiplier around 1
  // (0.65-2.9 with heroes). Painters are authored in pixels (~52px at
  // scale 1), so small values are multiplied up; values above 8 are
  // already pixels and pass through untouched (legacy callers).
  var SCALE_BASE_PX = 52;
  function paintObject(ctx, type, x, y, scale, seed, variant) {
    if (!ctx) return false;
    var key = canon(type);
    if (!key || !PAINTERS[key]) return false;
    var s;
    if (typeof scale === 'number' && scale > 8) s = scale;
    else if (typeof scale === 'number' && scale > 0) s = scale * SCALE_BASE_PX;
    else s = SCALE_BASE_PX;
    var sd = (typeof seed === 'number') ? seed : 0;
    PAINTERS[key](ctx, x, y, s, sd, withNight(variant));
    return true;
  }

  TT.paintBackground = paintBackground;
  TT.drawBackground = paintBackground;
  TT.paintObject = paintObject;
  TT.drawObject = paintObject;
  TT.OBJECT_TYPES = OBJECT_TYPES;
  TT.PAINTER_TYPES = Object.keys(PAINTERS);
  TT.PAINTERS = PAINTERS;
  TT.ART_PAINTERS = PAINTERS;
  TT.ZONE_BG = ZONE_BG;
})();
