(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  // ---- clock formatting -------------------------------------------------------
  // mm:ss from milliseconds; negative clamps to 0:00. (1:13 for 73000.)
  function fmtClock(ms) {
    var v = Math.max(0, Math.floor(ms || 0));
    var m = Math.floor(v / 60000);
    var s = Math.floor((v % 60000) / 1000);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  TT.fmtClock = fmtClock;

  // ---- scoring arithmetic -------------------------------------------------------
  // st.line (from state.js) carries the breakdown; fall back to fields on st.
  function lineParts(st) {
    var L = (st && st.line) || {};
    var found = 0;
    if (st && st.scene && st.scene.diffs && st.found) {
      found = st.scene.diffs.filter(function (d) { return st.found[d.id]; }).length;
    } else if (st && typeof st.finds === 'number') {
      found = st.finds;
    }
    var wrongCost = L.wrongCost != null ? L.wrongCost
      : L.wrong != null ? L.wrong
      : (st && st.wrongCost != null ? st.wrongCost
      : (st && st.wrong ? st.wrong * (st.banked ? 80 : 40) : 0));
    var streakBonus = L.streakBonus != null ? L.streakBonus
      : L.streak != null ? L.streak
      : (st && st.streakBonus != null ? st.streakBonus : 0);
    var bankBonus = L.bankBonus != null ? L.bankBonus : 0;
    var base = L.base != null ? L.base : null;
    if (base == null) {
      // derive: score = base + streakBonus + bankBonus - wrongCost
      var score = st && typeof st.score === 'number' ? st.score : 0;
      base = score - streakBonus - bankBonus + wrongCost;
      if (base < 0 && found > 0) base = found * 100 - ((st && st.lensSpent) ? 50 : 0);
    }
    return {
      base: base,
      streakBonus: streakBonus,
      wrongCost: wrongCost,
      bankBonus: bankBonus,
      found: found
    };
  }
  TT.lineParts = lineParts;

  // The one printed arithmetic line. Numbers always come from st.line/st.
  function arithLine(st) {
    var p = lineParts(st);
    var score = st && typeof st.score === 'number' ? st.score : 0;
    var banked = !!(st && st.banked);
    var s = 'SCORE ' + score + ' = ' + p.base + ' base + ' + p.streakBonus + ' streak';
    if (p.bankBonus) s += ' + ' + p.bankBonus + ' bank';
    s += ' -' + p.wrongCost + ' wrong | finds x100 + streak - wrong x40' + (banked ? ' (x80 banked)' : '');
    return s;
  }
  TT.arithLine = arithLine;

  // ---- layout -------------------------------------------------------------------
  var W = 1280;
  var BTN_Y = 552;
  var BTN_H = 64;
  var BTN_W = 300;
  var BTN_GAP = 16;
  var BTN_X0 = 24;

  function buttonRects() {
    var total = BTN_W * 4 + BTN_GAP * 3;
    var x0 = (W - total) / 2;
    return [
      { id: 'loupe', x: x0, y: BTN_Y, w: BTN_W, h: BTN_H },
      { id: 'seal', x: x0 + (BTN_W + BTN_GAP), y: BTN_Y, w: BTN_W, h: BTN_H },
      { id: 'timer', x: x0 + (BTN_W + BTN_GAP) * 2, y: BTN_Y, w: BTN_W, h: BTN_H },
      { id: 'pause', x: x0 + (BTN_W + BTN_GAP) * 3, y: BTN_Y, w: BTN_W, h: BTN_H }
    ];
  }
  TT.hudButtonRects = buttonRects;
  TT.HUD_BUTTONS = buttonRects();

  // ---- drawing helpers ------------------------------------------------------------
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

  var ZONE_FALLBACK = ['Harbor Dawn', 'Market Row', 'Lantern Festival', 'Boatyard', 'Lighthouse Point', 'Night Pier'];

  function zoneName(st) {
    var scene = st && st.scene;
    var zi = null;
    if (scene && typeof scene.zoneIdx === 'number') zi = scene.zoneIdx;
    else if (st && typeof st.sceneId === 'number') zi = Math.floor((st.sceneId - 1) / 4);
    else if (st && st.scene && typeof st.scene.id === 'number') zi = Math.floor((st.scene.id - 1) / 4);
    if (zi == null || zi < 0) return '';
    var z = TT.ZONES && TT.ZONES[zi];
    if (z) return z.name || z.title || z.label || '';
    return ZONE_FALLBACK[zi] || '';
  }

  function variantName(st) {
    var scene = st && st.scene;
    if (scene) {
      if (scene.epithet) return scene.epithet;
      if (scene.variantName) return scene.variantName;
      if (scene.name) {
        var zn2 = zoneName(st);
        var nm = scene.name;
        if (zn2 && nm.indexOf(zn2) === 0) return nm.slice(zn2.length).replace(/^[\s:·-]+/, '');
        return nm;
      }
      if (typeof scene.variantIdx === 'number') return 'Variant ' + (scene.variantIdx + 1);
      if (typeof scene.variant === 'number') return 'Variant ' + (scene.variant + 1);
    }
    return '';
  }

  function sceneNumber(st) {
    if (st && typeof st.sceneId === 'number') return st.sceneId;
    if (st && st.scene && typeof st.scene.id === 'number') return st.scene.id;
    return 0;
  }

  // ---- top bar ---------------------------------------------------------------------
  function drawTopBar(ctx, st) {
    var W2 = 1280;
    // bar background
    ctx.save();
    ctx.fillStyle = '#0d1119';
    ctx.fillRect(0, 0, W2, 84);
    ctx.fillStyle = '#ffb042';
    ctx.fillRect(0, 82, W2, 2);
    ctx.restore();

    // left: brand + zone + scene
    text(ctx, 'TWIN TIDE', 24, 20, '800 22px system-ui, sans-serif', '#ffd9a0', 'left');
    text(ctx, 'HARBOR PRINT AUTHENTICATION DESK', 24, 42, '600 10px system-ui, sans-serif', '#7fb7c9', 'left');
    var zn = zoneName(st);
    var vn = variantName(st);
    var zoneLine = zn ? (vn ? zn + ' · ' + vn : zn) : vn;
    var n = sceneNumber(st);
    var sub = zoneLine;
    if (n) sub += (sub ? '   ' : '') + 'Scene ' + n + ' of 24';
    if (sub) text(ctx, sub, 24, 64, '600 12px system-ui, sans-serif', '#cfe8ef', 'left');

    // centre: huge REMAIN + 8 pips
    var remain = typeof TT.remain === 'function' ? TT.remain(st) : 8 - ((st && st.scene && st.found)
      ? st.scene.diffs.filter(function (d) { return st.found[d.id]; }).length : 0);
    var foundCount = 8 - remain;
    text(ctx, 'REMAIN ' + remain, W2 / 2, 30, '800 34px system-ui, sans-serif', '#ffffff', 'center');
    var pipR = 7, pipGap = 26;
    var pipTotal = 8 * pipGap - pipGap + pipR * 2;
    var pipX0 = W2 / 2 - pipTotal / 2 + pipR;
    for (var i = 0; i < 8; i++) {
      var px = pipX0 + i * pipGap;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, 62, pipR, 0, Math.PI * 2);
      if (i < foundCount) {
        ctx.fillStyle = '#ffcd40';
        ctx.fill();
        ctx.strokeStyle = '#8a6500';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      }
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // right: score, mode clock, streak/wrong/elapsed
    var score = st && typeof st.score === 'number' ? st.score : 0;
    text(ctx, String(score), W2 - 24, 22, '800 30px ui-monospace, monospace', '#ffd9a0', 'right');
    var elapsed = st && st.elapsedMs != null ? st.elapsedMs : (st && st.elapsed != null ? st.elapsed : 0);
    var modeLine, modeColor = '#cfe8ef';
    if (st && st.hardTimer) {
      var left = st.timerMsLeft != null ? st.timerMsLeft : 0;
      modeLine = 'HARD TIMER ' + fmtClock(left);
      if (left < 30000) modeColor = '#ff5a4e';
    } else {
      modeLine = 'PAR ' + fmtClock(elapsed) + ' / 1:30';
      if (elapsed > 90000) modeColor = '#ff5a4e';
    }
    text(ctx, modeLine, W2 - 24, 48, '800 15px ui-monospace, monospace', modeColor, 'right');
    var streak = st && typeof st.streak === 'number' ? st.streak : 0;
    var wrong = st && typeof st.wrong === 'number' ? st.wrong : 0;
    var wrongCost = lineParts(st).wrongCost;
    var small = 'STREAK x' + streak + '  WRONG x' + wrong + ' (-' + wrongCost + ')  ELAPSED ' + fmtClock(elapsed);
    text(ctx, small, W2 - 24, 68, '600 11px ui-monospace, monospace', '#8fa3b8', 'right');
  }

  // ---- arithmetic line + plate note --------------------------------------------------
  function drawArith(ctx, st) {
    var plateShown = st ? (st.plateShown || 0) : 0;
    text(ctx, 'PLATE ' + sign(plateShown) + ' - slides every find', 24, 532,
      '600 12px system-ui, sans-serif', '#ffb042', 'left');
    text(ctx, arithLine(st), 640, 532, '700 15px ui-monospace, monospace', '#e8f2f7', 'center');
  }

  // ---- buttons -----------------------------------------------------------------------
  function drawButton(ctx, rect, opts) {
    var x = rect.x, y = rect.y, w = rect.w, h = rect.h;
    ctx.save();
    rr(ctx, x, y, w, h, 10);
    ctx.fillStyle = opts.disabled ? '#141a24' : (opts.active ? '#2c1c08' : '#1a2230');
    ctx.fill();
    ctx.strokeStyle = opts.disabled ? '#2a3444' : (opts.active ? '#ffb042' : '#3d4c63');
    ctx.lineWidth = opts.active ? 2.5 : 1.5;
    ctx.stroke();
    var titleColor = opts.disabled ? '#5c6b80' : '#ffffff';
    var lx = x + 16;
    if (opts.glyph && typeof TT.drawLoupeGlyph === 'function') {
      try { TT.drawLoupeGlyph(ctx, x + 28, y + h / 2 - 4, 12); } catch (e) { /* glyph optional */ }
      lx = x + 50;
    }
    text(ctx, opts.title, lx, y + 22, '800 16px system-ui, sans-serif', titleColor, 'left');
    text(ctx, opts.sub, lx, y + 44, '600 11px system-ui, sans-serif', opts.disabled ? '#4c5a6e' : '#9fb4c9', 'left');
    ctx.restore();
  }

  function drawButtons(ctx, st, app) {
    var rects = buttonRects();
    TT.HUD_BUTTONS = rects;
    var hover = app && app.hover;
    function hot(r) {
      return !!(hover && hover.x >= r.x && hover.x <= r.x + r.w && hover.y >= r.y && hover.y <= r.y + r.h);
    }

    // UV LOUPE [L]
    var loupeSpent = !!(st && st.lensSpent);
    var sealed = !!(st && st.banked);
    drawButton(ctx, rects[0], {
      title: loupeSpent ? 'LOUPE SPENT' : (sealed ? 'SEALED UNREAD' : 'UV LOUPE [L]'),
      sub: loupeSpent ? 'already spent this scene' : (sealed ? 'banked - last flaw pays x3' : 'reveal 1 flaw at HALF score'),
      glyph: true,
      disabled: loupeSpent || sealed,
      active: hot(rects[0]) && !loupeSpent && !sealed
    });

    // SEAL UNREAD [B]
    drawButton(ctx, rects[1], {
      title: sealed ? 'SEALED UNREAD' : 'SEAL UNREAD [B]',
      sub: sealed ? 'banked - wrong clicks x80' : 'seal it: last pays x3, wrong x80, plate slides more',
      disabled: sealed || loupeSpent,
      active: sealed || hot(rects[1])
    });

    // TIMER [T]
    var hard = !!(st && st.hardTimer);
    drawButton(ctx, rects[2], {
      title: 'TIMER [T]',
      sub: hard ? 'ON: 2:00 hard' : 'PAR 1:30 clock',
      active: hard || hot(rects[2])
    });

    // PAUSE [Esc]
    drawButton(ctx, rects[3], {
      title: 'PAUSE [Esc]',
      sub: 'P pause - M mute - F full',
      active: hot(rects[3])
    });
  }

  // ---- footer --------------------------------------------------------------------------
  function drawFooter(ctx) {
    ctx.save();
    ctx.fillStyle = '#0d1119';
    ctx.fillRect(0, 678, 1280, 42);
    ctx.fillStyle = '#ffb042';
    ctx.fillRect(0, 678, 1280, 2);
    ctx.restore();
    text(ctx, '24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes',
      24, 700, '600 13px system-ui, sans-serif', '#cfe8ef', 'left');
    text(ctx, 'Click a flaw on either plate · L loupe · B seal · T timer · Tab next · Esc pause',
      1280 - 24, 700, '600 12px system-ui, sans-serif', '#7d90a6', 'right');
  }

  // ---- main entry -------------------------------------------------------------------------
  function drawHUD(ctx, app, st, now) {
    if (!st) return;
    drawTopBar(ctx, st);
    drawArith(ctx, st);
    drawButtons(ctx, st, app);
    drawFooter(ctx);
  }
  TT.drawHUD = drawHUD;
  TT.renderHUD = drawHUD;
  TT.drawHud = drawHUD;
})();
