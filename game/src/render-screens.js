(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  var W = 1280, H = 720;
  var ZONE_FALLBACK = ['Harbor Dawn', 'Market Row', 'Lantern Festival', 'Boatyard', 'Lighthouse Point', 'Night Pier'];
  var VARIANT_FALLBACK = ['First Light', 'Busy Water', 'High Season', 'Last Ferry'];

  // ---- helpers ------------------------------------------------------------------
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function text(ctx, str, x, y, font, color, align) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function sign(n) {
    n = Math.round(n || 0);
    return (n >= 0 ? '+' : '') + n;
  }

  function zoneName(zi) {
    var z = TT.ZONES && TT.ZONES[zi];
    if (z) return z.name || z.title || z.label || ZONE_FALLBACK[zi] || '';
    return ZONE_FALLBACK[zi] || '';
  }

  function metaFor(id) {
    var m = null;
    try { if (typeof TT.sceneMeta === 'function') m = TT.sceneMeta(id); } catch (e) { m = null; }
    m = m || {};
    var zi = typeof m.zoneIdx === 'number' ? m.zoneIdx : Math.floor((id - 1) / 4);
    var vi = typeof m.variantIdx === 'number' ? m.variantIdx : ((id - 1) % 4);
    // sceneMeta().name is already "Zone: epithet" - never prefix the zone
    // again. The epithet field alone is the variant label.
    var epithet = m.epithet || m.variant || m.sub || m.tagline || '';
    var zone = m.zoneName || m.zone || zoneName(zi);
    if (!epithet && m.name) {
      var colon = String(m.name).indexOf(': ');
      epithet = colon >= 0 ? String(m.name).slice(colon + 2) : String(m.name);
    }
    if (!epithet) epithet = VARIANT_FALLBACK[vi] || ('Variant ' + (vi + 1));
    return { zoneIdx: zi, variantIdx: vi, zone: zone, name: epithet, epithet: epithet };
  }

  // Shrink a label with an ellipsis until it fits maxW in the given font,
  // so card lines can never collide with neighbours at any title length.
  function fitText(ctx, str, maxW, font) {
    var s = String(str == null ? '' : str);
    if (!(maxW > 0)) return '';
    ctx.save();
    ctx.font = font;
    if (ctx.measureText(s).width <= maxW) { ctx.restore(); return s; }
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    ctx.restore();
    return s + '…';
  }

  function lineParts(st) {
    if (typeof TT.lineParts === 'function') return TT.lineParts(st);
    var L = (st && st.line) || {};
    return {
      base: L.base != null ? L.base : 0,
      streakBonus: L.streakBonus != null ? L.streakBonus : (L.streak != null ? L.streak : 0),
      wrongCost: L.wrongCost != null ? L.wrongCost : 0,
      bankBonus: L.bankBonus != null ? L.bankBonus : 0
    };
  }

  function starsText(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += (i < n ? '*' : '-');
    return s;
  }

  function drawStars(ctx, cx, y, n, r) {
    r = r || 16;
    for (var i = 0; i < 3; i++) {
      var x = cx + (i - 1) * (r * 2.4);
      ctx.save();
      ctx.beginPath();
      for (var k = 0; k < 10; k++) {
        var ang = -Math.PI / 2 + (k * Math.PI) / 5;
        var rad = k % 2 === 0 ? r : r * 0.45;
        var px = x + Math.cos(ang) * rad;
        var py = y + Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = i < n ? '#ffcd40' : 'rgba(255,255,255,0.15)';
      ctx.fill();
      ctx.strokeStyle = i < n ? '#8a6500' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  function panel(ctx, x, y, w, h, fill) {
    ctx.save();
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = fill || 'rgba(13,17,25,0.92)';
    ctx.fill();
    ctx.strokeStyle = '#3d4c63';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function button(ctx, rect, label, opts) {
    opts = opts || {};
    ctx.save();
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.fillStyle = opts.disabled ? '#141a24' : (opts.primary ? '#7a4a08' : '#1a2230');
    ctx.fill();
    ctx.strokeStyle = opts.disabled ? '#2a3444' : (opts.primary ? '#ffb042' : '#3d4c63');
    ctx.lineWidth = opts.primary ? 2.5 : 1.5;
    ctx.stroke();
    text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2,
      '800 ' + (opts.fontSize || 16) + 'px system-ui, sans-serif',
      opts.disabled ? '#5c6b80' : '#ffffff', 'center');
    ctx.restore();
  }

  function registerButtons(app, list) {
    TT._screenButtons = list;
    if (app) app.buttons = list;
    return list;
  }

  function fmtClock(ms) {
    if (typeof TT.fmtClock === 'function') return TT.fmtClock(ms);
    var v = Math.max(0, Math.floor(ms || 0));
    return Math.floor(v / 60000) + ':' + ('0' + Math.floor((v % 60000) / 1000)).slice(-2);
  }

  // ---- dimmed scene behind reward ---------------------------------------------------
  var thumbCache = {};
  function paintDimScene(ctx, st) {
    var scene = st && st.scene;
    if (!scene) return;
    ctx.save();
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, W, H);
    var w = 900, h = 684;
    var x = (W - w) / 2, y = 18;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x, y);
    ctx.scale(w / 1000, h / 760);
    if (typeof TT.paintBackground === 'function') {
      try { TT.paintBackground(ctx, scene, 1000, 760); } catch (e) { /* optional */ }
    } else {
      ctx.fillStyle = '#274b5e';
      ctx.fillRect(0, 0, 1000, 760);
    }
    if (typeof TT.paintObject === 'function') {
      var objs = scene.left || [];
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        // painters take a pixel size; scene scale is a ~0.65-2.9 multiplier
        try { TT.paintObject(ctx, o.type, o.x, o.y, (o.scale != null ? o.scale : 1) * 45, o.seed != null ? o.seed : i, o.variant || 0); } catch (e) { /* skip */ }
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(5,8,12,0.62)';
    ctx.fillRect(0, 0, W, H);
  }

  function paintThumb(ctx, id, x, y, w, h) {
    ctx.save();
    rr(ctx, x, y, w, h, 6);
    ctx.clip();
    ctx.fillStyle = '#274b5e';
    ctx.fillRect(x, y, w, h);
    var sc = null;
    if (!thumbCache[id]) {
      try { if (typeof TT.buildScene === 'function') thumbCache[id] = TT.buildScene(id); } catch (e) { thumbCache[id] = null; }
    }
    sc = thumbCache[id];
    // Scene space is 1000x760 (scenes.js / PLATE_LAYOUT). Scale uniformly
    // (contain, centred) into the thumb rect so the whole mini scene -
    // sky, skyline, water, quay and objects - stays recognisable instead
    // of being squashed into a thin strip.
    var SW = 1000, SH = 760;
    var s = Math.min(w / SW, h / SH);
    ctx.translate(x + (w - SW * s) / 2, y + (h - SH * s) / 2);
    ctx.scale(s, s);
    if (sc && typeof TT.paintBackground === 'function') {
      try { TT.paintBackground(ctx, sc, SW, SH); } catch (e) { ctx.fillStyle = '#274b5e'; ctx.fillRect(0, 0, SW, SH); }
    } else {
      ctx.fillStyle = '#274b5e';
      ctx.fillRect(0, 0, SW, SH);
    }
    if (sc && typeof TT.paintObject === 'function') {
      var objs = sc.left || [];
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        // painters take a pixel size; scene scale is a ~0.65-2.9 multiplier
        try { TT.paintObject(ctx, o.type, o.x, o.y, (o.scale != null ? o.scale : 1) * 45, o.seed != null ? o.seed : i, o.variant || 0); } catch (e) { /* skip */ }
      }
    }
    ctx.restore();
    ctx.save();
    rr(ctx, x, y, w, h, 6);
    ctx.strokeStyle = '#3d4c63';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // ---- TITLE / HELP ----------------------------------------------------------------------
  function drawTitle(ctx, app, st, now) {
    ctx.save();
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, W, H);
    // decorative twin plates hint behind the title
    ctx.fillStyle = 'rgba(64,224,255,0.07)';
    ctx.fillRect(60, 90, 500, 380);
    ctx.fillStyle = 'rgba(255,176,66,0.07)';
    ctx.fillRect(720, 90, 500, 380);
    ctx.restore();

    text(ctx, 'TWIN TIDE', W / 2, 120, '800 64px system-ui, sans-serif', '#ffd9a0', 'center');
    text(ctx, 'HARBOR PRINT AUTHENTICATION DESK', W / 2, 166, '700 16px system-ui, sans-serif', '#7fb7c9', 'center');
    text(ctx, '24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes',
      W / 2, 196, '600 15px system-ui, sans-serif', '#cfe8ef', 'center');

    var lines = [
      'Two harbor prints sit side by side. Click the 8 flaws where they differ -',
      'one click on either plate marks it on both, with a numbered gold ring.',
      '',
      'The right print rides a sliding tide plate: it nudges after every find',
      'and jolts on a wrong click, so every find forces a fresh scan.',
      '',
      'UV LOUPE [L] reveals one flaw at HALF score. SEAL UNREAD [B] banks the',
      'lens: the last flaw unaided pays x3, but wrong clicks then cost x80.',
      '',
      'TIMER [T] switches PAR 1:30 and HARD 2:00 (before the first click).',
      'Every point prints as one arithmetic line: finds x100 + streak - wrong x40.'
    ];
    for (var i = 0; i < lines.length; i++) {
      text(ctx, lines[i], W / 2, 248 + i * 24, '500 15px system-ui, sans-serif', '#aebfd2', 'center');
    }

    var btns = [
      { id: 'start', x: W / 2 - 330, y: 540, w: 200, h: 52 },
      { id: 'atlas', x: W / 2 - 110, y: 540, w: 200, h: 52 },
      { id: 'settlement', x: W / 2 + 110, y: 540, w: 220, h: 52 }
    ];
    button(ctx, btns[0], 'START HUNT', { primary: true });
    button(ctx, btns[1], 'ATLAS');
    button(ctx, btns[2], 'SETTLEMENT AUDIT');
    registerButtons(app, btns);

    text(ctx, 'Keys: L loupe · B seal · T timer · Tab next · Arrows + Enter in atlas · Esc/P pause · M mute · F fullscreen',
      W / 2, 640, '600 13px system-ui, sans-serif', '#7d90a6', 'center');
    text(ctx, 'Arrows + Enter play a scene from the atlas. Best run per scene feeds the settlement audit.',
      W / 2, 664, '500 12px system-ui, sans-serif', '#5f7189', 'center');
  }

  // ---- ATLAS --------------------------------------------------------------------------------
  function drawAtlas(ctx, app, st, now) {
    var camp = (app && app.campaign) || (st && st.campaign) || { scenes: {} };
    var scenes = camp.scenes || {};
    var cleared = 0, pts = 0, banked = 0;
    for (var id0 = 1; id0 <= 24; id0++) {
      var rec0 = scenes[id0];
      if (rec0) { cleared++; pts += rec0.score || 0; if (rec0.lensBanked) banked++; }
    }

    ctx.save();
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    text(ctx, 'AUTHENTICATION ATLAS', 24, 28, '800 26px system-ui, sans-serif', '#ffd9a0', 'left');
    text(ctx, cleared + ' / 24 cleared - ' + pts + ' pts - ' + banked + ' lens banked',
      24, 56, '700 15px ui-monospace, monospace', '#cfe8ef', 'left');

    var titleBtn = { id: 'title', x: W - 164, y: 12, w: 140, h: 40 };
    titleBtn.action = function () { if (app) { app.screen = 'title'; app.view = 'title'; app.paused = false; } };
    button(ctx, titleBtn, 'TITLE [Esc]');

    var cols = 4, rows = 6;
    var gx = 24, gy = 78;
    var gw = W - 48, gh = 560;
    var cw = (gw - (cols - 1) * 12) / cols;
    var ch = (gh - (rows - 1) * 10) / rows;
    var btns = [titleBtn];
    // main.js/input.js/shots.js all drive app.atlasIndex; atlasSel was stale.
    var sel = app && typeof app.atlasIndex === 'number' ? app.atlasIndex
      : (app && typeof app.atlasSel === 'number' ? app.atlasSel : 0);

    for (var id = 1; id <= 24; id++) {
      var idx = id - 1;
      var col = idx % cols, row = Math.floor(idx / cols);
      var x = gx + col * (cw + 12);
      var y = gy + row * (ch + 10);
      var m = metaFor(id);
      var rec = scenes[id];
      var isSel = idx === sel;

      ctx.save();
      rr(ctx, x, y, cw, ch, 8);
      ctx.fillStyle = rec ? '#16202e' : '#111722';
      ctx.fill();
      ctx.strokeStyle = isSel ? '#ffb042' : (rec ? '#46617f' : '#2a3444');
      ctx.lineWidth = isSel ? 3 : 1.5;
      ctx.stroke();
      ctx.restore();

      // Side thumbnail + stacked text lines. Title (id + zone once), then
      // epithet, then stars+score on their own line: nothing can overlap
      // at any title length because every line is fitted to the text column.
      var thumbW = 104, thumbH = ch - 12;
      paintThumb(ctx, id, x + 6, y + 6, thumbW, thumbH);
      var tx = x + 6 + thumbW + 10;
      var tw = x + cw - 10 - tx;
      var banked = !!(rec && rec.lensBanked);
      var titleFont = '800 13px system-ui, sans-serif';
      var titleStr = fitText(ctx, 'S' + id + ' · ' + m.zone, tw - (banked ? 84 : 0), titleFont);
      text(ctx, titleStr, tx, y + 24, titleFont, '#e8f2f7', 'left');
      if (m.epithet) {
        text(ctx, fitText(ctx, m.epithet, tw, '500 11px system-ui, sans-serif'), tx, y + 42,
          '500 11px system-ui, sans-serif', '#7d90a6', 'left');
      }
      if (rec) {
        drawStars(ctx, tx + 26, y + 63, rec.stars || 0, 8);
        text(ctx, (rec.score || 0) + ' pts', tx + 54, y + 63,
          '700 12px ui-monospace, monospace', '#9fb4c9', 'left');
        if (banked) {
          ctx.save();
          rr(ctx, x + cw - 86, y + 8, 78, 18, 9);
          ctx.fillStyle = '#7a4a08';
          ctx.fill();
          text(ctx, 'BANKED', x + cw - 47, y + 17.5, '800 10px system-ui, sans-serif', '#ffd9a0', 'center');
          ctx.restore();
        }
      } else {
        text(ctx, 'not played', tx, y + 63, '600 11px system-ui, sans-serif', '#5f7189', 'left');
      }
      btns.push({ id: String(id), scene: id, sceneId: id, x: x, y: y, w: cw, h: ch });
    }
    registerButtons(app, btns);

    text(ctx, 'FLAW TYPES: recolored · vanished · added · shifted · turned · resized · mirrored — 192 alterations across 24 prints',
      24, 664, '600 12px system-ui, sans-serif', '#9fb4c9', 'left');
    text(ctx, 'Arrows + Enter play a scene', W - 24, 664, '600 12px system-ui, sans-serif', '#7d90a6', 'right');
    text(ctx, 'Best run per scene is kept. Star thresholds: 620 for 2 stars, 900 for 3 stars.',
      24, 690, '500 11px system-ui, sans-serif', '#5f7189', 'left');
  }

  // ---- REWARD --------------------------------------------------------------------------------
  var KIND_WORD = {
    color: 'recolored', missing: 'vanished', added: 'added', moved: 'shifted',
    rotated: 'turned', scaled: 'resized', flipped: 'mirrored'
  };

  function flawDesc(d) {
    if (!d) return '';
    if (d.desc) return d.desc;
    if (d.label) return d.label;
    if (d.text) return d.text;
    var type = d.type || 'object';
    var pretty = String(type).replace(/[-_]/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    var word = KIND_WORD[d.kind] || d.kind || 'changed';
    return pretty + ' ' + word;
  }

  function drawReward(ctx, app, st, now) {
    // main.js calls screens as (ctx, app, W, H): the state rides on app.
    if (!st || typeof st !== 'object') st = app && app.state;
    if (!st) return;
    paintDimScene(ctx, st);
    var p = lineParts(st);
    var scene = st.scene || {};
    var diffs = scene.diffs || [];
    var found = st.found || {};
    var missedIds = Array.isArray(st.missed) ? st.missed : [];
    var timedOut = !!st.timedOut;
    var zoneIdx = typeof scene.zoneIdx === 'number' ? scene.zoneIdx : Math.floor(((st.sceneId || scene.id || 1) - 1) / 4);
    var vi = typeof scene.variantIdx === 'number' ? scene.variantIdx : (((st.sceneId || scene.id || 1) - 1) % 4);
    // scene.name already reads "Zone: epithet"; use the epithet field so
    // the zone is never printed twice.
    var variant = scene.epithet || scene.variant || scene.variantName || '';
    if (!variant && scene.name) {
      var colon = String(scene.name).indexOf(': ');
      variant = colon >= 0 ? String(scene.name).slice(colon + 2) : String(scene.name);
    }
    if (!variant) variant = VARIANT_FALLBACK[vi] || '';
    var zoneLine = zoneName(zoneIdx) + (variant ? ' · ' + variant : '');
    var score = typeof st.score === 'number' ? st.score : 0;

    var px = 240, py = 46, pw = W - 480, ph = H - 92;
    panel(ctx, px, py, pw, ph);

    var cy = py + 34;
    if (timedOut) {
      text(ctx, 'TIME UP', W / 2, cy, '800 34px system-ui, sans-serif', '#ff5a4e', 'center');
    } else {
      text(ctx, 'SCENE CLEAR', W / 2, cy, '800 34px system-ui, sans-serif', '#ffd9a0', 'center');
    }
    cy += 30;
    text(ctx, zoneLine, W / 2, cy, '700 16px system-ui, sans-serif', '#7fb7c9', 'center');
    cy += 34;
    drawStars(ctx, W / 2, cy, st.stars || 0, 20);
    cy += 42;
    text(ctx, String(score), W / 2, cy, '800 54px ui-monospace, monospace', '#ffffff', 'center');
    cy += 38;

    var foundCount = diffs.filter(function (d) { return found[d.id]; }).length;
    var wrong = typeof st.wrong === 'number' ? st.wrong : 0;
    var bestStreak = st.bestStreak != null ? st.bestStreak : (typeof st.streak === 'number' ? st.streak : 0);
    if (typeof st.maxStreak === 'number') bestStreak = st.maxStreak;
    var plateEnd = st.plateShown != null ? st.plateShown : (st.plate != null ? st.plate : 0);

    if (st.lensBanked) {
      ctx.save();
      rr(ctx, W / 2 - 230, cy - 16, 460, 32, 8);
      ctx.fillStyle = '#7a4a08';
      ctx.fill();
      ctx.strokeStyle = '#ffb042';
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, 'LENS BANKED UNAIDED - TRIPLE PAID', W / 2, cy + 0.5,
        '800 16px system-ui, sans-serif', '#ffe3b0', 'center');
      ctx.restore();
      cy += 36;
    }

    var breakdown = [
      'base ' + p.base + ' (finds x100' + (st.lensSpent ? ', lens find at half' : '') + ')',
      'streak bonus +' + p.streakBonus + ' - wrong clicks =' + (p.wrongCost > 0 ? '-' + p.wrongCost : '0')
    ];
    if (p.bankBonus) breakdown.push('lens bank bonus +' + p.bankBonus + ' (last flaw tripled)');
    if (st.lensBanked) breakdown.push('LENS BANKED: last flaw unaided tripled +' + (p.bankBonus || 200));
    if (st.lensSpent) breakdown.push('lens spent: one flaw revealed at +50');
    for (var i = 0; i < breakdown.length; i++) {
      text(ctx, breakdown[i], W / 2, cy, '600 15px ui-monospace, monospace', '#cfe8ef', 'center');
      cy += 24;
    }
    text(ctx, 'best streak x' + bestStreak + ' - wrong clicks ' + wrong + ' - plate ended at ' + sign(plateEnd),
      W / 2, cy, '600 14px system-ui, sans-serif', '#9fb4c9', 'center');
    cy += 30;

    // flaw list, two columns
    var byId = {};
    diffs.forEach(function (d) { byId[d.id] = d; });
    var listTitle, listItems;
    if (timedOut) {
      listTitle = 'CAUGHT ' + foundCount + ' · MISSED ' + missedIds.length;
      listItems = diffs.map(function (d) {
        var caught = !!found[d.id];
        return (caught ? 'CAUGHT  ' : 'MISSED  ') + flawDesc(d);
      });
    } else {
      listTitle = foundCount + ' ALTERATIONS EXPOSED';
      listItems = diffs.map(function (d) { return flawDesc(d); });
    }
    text(ctx, listTitle, W / 2, cy, '800 15px system-ui, sans-serif', '#ffd9a0', 'center');
    cy += 26;
    var half = Math.ceil(listItems.length / 2);
    for (var j = 0; j < listItems.length; j++) {
      var colX = j < half ? px + 60 : px + pw / 2 + 30;
      var rowY = cy + (j % half) * 24;
      var missedHere = timedOut && listItems[j].indexOf('MISSED') === 0;
      text(ctx, (j + 1) + '. ' + listItems[j], colX, rowY,
        '600 14px system-ui, sans-serif', missedHere ? '#ff8a80' : '#cfe8ef', 'left');
    }
    cy += half * 24 + 18;

    var hasNext = (st.sceneId || scene.id || 1) < 24;
    var btns = [];
    var nextBtn = { id: 'next', x: W / 2 - 230, y: cy, w: 220, h: 48 };
    var atlasBtn = { id: 'atlas', x: W / 2 + 10, y: cy, w: 220, h: 48 };
    button(ctx, nextBtn, hasNext ? 'NEXT SCENE [Tab]' : 'FINISH [Tab]', { primary: true, disabled: !hasNext && !timedOut });
    button(ctx, atlasBtn, 'ATLAS');
    btns.push(nextBtn, atlasBtn);
    registerButtons(app, btns);

    text(ctx, 'elapsed ' + fmtClock(st.elapsedMs != null ? st.elapsedMs : st.elapsed || 0) +
      (st.hardTimer ? ' · HARD TIMER' : ' · PAR clock'),
      W / 2, cy + 68, '600 12px system-ui, sans-serif', '#7d90a6', 'center');
  }

  // ---- SETTLEMENT AUDIT ----------------------------------------------------------------------
  function campaignTotalsOf(camp) {
    var t = null;
    try { if (typeof TT.campaignTotals === 'function') t = TT.campaignTotals(camp); } catch (e) { t = null; }
    if (t && typeof t.totalScore === 'number') return t;
    var scenes = (camp && camp.scenes) || {};
    var out = { cleared: 0, totalScore: 0, finds: 0, wrong: 0, stars: 0, lensBanks: 0, lensSpends: 0, bestStreak: 0, timeouts: 0 };
    for (var id = 1; id <= 24; id++) {
      var r = scenes[id];
      if (!r) continue;
      out.cleared++;
      out.totalScore += r.score || 0;
      out.finds += r.finds || 0;
      out.wrong += r.wrong || 0;
      out.stars += r.stars || 0;
      if (r.lensBanked) out.lensBanks++;
      if (r.lensSpent) out.lensSpends++;
      if ((r.bestStreak || 0) > out.bestStreak) out.bestStreak = r.bestStreak;
      if (r.timedOut) out.timeouts++;
    }
    return out;
  }

  function settlementOf(camp) {
    var s = null;
    try { if (typeof TT.settlement === 'function') s = TT.settlement(camp); } catch (e) { s = null; }
    if (s && s.totals) return s;
    var t = campaignTotalsOf(camp);
    var denom = t.finds + t.wrong;
    return {
      totals: t,
      accuracy: denom > 0 ? Math.round((t.finds / denom) * 100) : 0
    };
  }

  function drawSettlement(ctx, app, st, now) {
    var camp = (app && app.campaign) || (st && st.campaign) || { scenes: {} };
    var audit = settlementOf(camp);
    var t = audit.totals;
    var scenes = camp.scenes || {};

    ctx.save();
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    text(ctx, 'SETTLEMENT AUDIT', W / 2, 52, '800 36px system-ui, sans-serif', '#ffd9a0', 'center');
    text(ctx, '24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes',
      W / 2, 84, '600 13px system-ui, sans-serif', '#7fb7c9', 'center');

    var px = 90, py = 116, pw = 560, ph = 468;
    panel(ctx, px, py, pw, ph);
    var rows = [
      ['Scenes cleared', t.cleared + ' / 24'],
      ['Total score (best runs)', String(t.totalScore)],
      ['Differences found', t.finds + ' / 192'],
      ['Wrong clicks', String(t.wrong)],
      ['Accuracy', audit.accuracy + '%'],
      ['Best streak', 'x' + (t.bestStreak || 0)],
      ['Lens banked unaided', String(t.lensBanks || 0)],
      ['Lens spent', String(t.lensSpends || 0)],
      ['Stars earned', (t.stars || 0) + ' / 72']
    ];
    if (t.timeouts) rows.push(['Scenes timed out', String(t.timeouts)]);
    var ry = py + 40;
    for (var i = 0; i < rows.length; i++) {
      text(ctx, rows[i][0], px + 28, ry, '600 16px system-ui, sans-serif', '#9fb4c9', 'left');
      text(ctx, rows[i][1], px + pw - 28, ry, '800 18px ui-monospace, monospace', '#ffffff', 'right');
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 28, ry + 16);
      ctx.lineTo(px + pw - 28, ry + 16);
      ctx.stroke();
      ctx.restore();
      ry += 42;
    }
    text(ctx, 'Best run of every scene counts. Replays only raise your audit.',
      px + 28, py + ph - 22, '500 12px system-ui, sans-serif', '#5f7189', 'left');

    // right column: zone progress bars
    var zx = px + pw + 40, zw = W - zx - 90;
    panel(ctx, zx, py, zw, ph);
    text(ctx, 'ZONE PROGRESS', zx + 24, py + 36, '800 17px system-ui, sans-serif', '#ffd9a0', 'left');
    var zy = py + 78;
    for (var z = 0; z < 6; z++) {
      var zCleared = 0, zPts = 0, zStars = 0;
      for (var v = 0; v < 4; v++) {
        var rec = scenes[z * 4 + v + 1];
        if (rec) { zCleared++; zPts += rec.score || 0; zStars += rec.stars || 0; }
      }
      text(ctx, zoneName(z), zx + 24, zy, '700 15px system-ui, sans-serif', '#e8f2f7', 'left');
      text(ctx, zCleared + '/4 - ' + zPts + ' pts', zx + zw - 24, zy,
        '700 14px ui-monospace, monospace', '#cfe8ef', 'right');
      ctx.save();
      rr(ctx, zx + 24, zy + 12, zw - 48, 14, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      // Guard zero/tiny progress: a rounded rect narrower than its corner
      // radius folds into a stray star-shaped artifact at the bar's left
      // edge. Only round-fill once the fill is wide enough to round.
      var fillW = (zw - 48) * (zCleared / 4);
      ctx.fillStyle = '#ffb042';
      if (fillW >= 14) {
        rr(ctx, zx + 24, zy + 12, fillW, 14, 7);
        ctx.fill();
      } else if (fillW > 0) {
        ctx.fillRect(zx + 24, zy + 12, fillW, 14);
      }
      ctx.restore();
      text(ctx, zStars + ' / 12 stars', zx + 24, zy + 38, '500 11px system-ui, sans-serif', '#7d90a6', 'left');
      zy += 64;
    }

    var btns = [
      { id: 'title', x: W / 2 - 230, y: 628, w: 210, h: 46 },
      { id: 'atlas', x: W / 2 + 20, y: 628, w: 210, h: 46 }
    ];
    btns[0].action = function () { if (app) { app.screen = 'title'; app.view = 'title'; app.paused = false; } };
    button(ctx, btns[0], 'TITLE', { primary: true });
    button(ctx, btns[1], 'ATLAS');
    registerButtons(app, btns);
    // Summary sits in the clear gap between panel bottoms (py+ph = 584)
    // and the buttons (628): never on a border, never under a button.
    text(ctx, t.cleared + ' of 24 scenes cleared · ' + t.totalScore + ' pts · ' + (t.stars || 0) + ' of 72 stars',
      W / 2, py + ph + 24, '700 14px ui-monospace, monospace', '#cfe8ef', 'center');
  }

  // ---- PAUSE ----------------------------------------------------------------------------------
  function drawPause(ctx, app, st, now) {
    if (!st || typeof st !== 'object') st = app && app.state;
    ctx.save();
    ctx.fillStyle = 'rgba(5,8,12,0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    var px = W / 2 - 300, py = 210, pw = 600, ph = 280;
    panel(ctx, px, py, pw, ph);
    text(ctx, 'PAUSED', W / 2, py + 52, '800 38px system-ui, sans-serif', '#ffd9a0', 'center');
    var elapsed = st && st.elapsedMs != null ? st.elapsedMs : (st && st.elapsed != null ? st.elapsed : 0);
    var remain = st && typeof TT.remain === 'function' ? TT.remain(st) : '';
    text(ctx, 'elapsed ' + fmtClock(elapsed) + (remain !== '' ? ' · REMAIN ' + remain : ''),
      W / 2, py + 96, '600 15px ui-monospace, monospace', '#9fb4c9', 'center');
    text(ctx, 'Esc or P resumes · M mute · F fullscreen', W / 2, py + 134,
      '600 15px system-ui, sans-serif', '#cfe8ef', 'center');
    text(ctx, 'The clock holds still while paused. Take your time and re-scan both plates.',
      W / 2, py + 162, '500 13px system-ui, sans-serif', '#7d90a6', 'center');
    var btns = [
      { id: 'resume', x: W / 2 - 180, y: py + 192, w: 170, h: 48 },
      { id: 'atlas', x: W / 2 + 10, y: py + 192, w: 170, h: 48 }
    ];
    button(ctx, btns[0], 'RESUME', { primary: true });
    button(ctx, btns[1], 'ATLAS');
    registerButtons(app, btns);
  }

  // ---- exports -----------------------------------------------------------------------------------
  TT.drawTitle = drawTitle;
  TT.drawTitleScreen = drawTitle;
  TT.drawAtlas = drawAtlas;
  TT.drawReward = drawReward;
  TT.drawRewardCard = drawReward;
  TT.drawSettlement = drawSettlement;
  TT.drawSettlementAudit = drawSettlement;
  TT.drawPause = drawPause;
  TT.drawPauseOverlay = drawPause;
  TT.flawDesc = flawDesc;
})();
