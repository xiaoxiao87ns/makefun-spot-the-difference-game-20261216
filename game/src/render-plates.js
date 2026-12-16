(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  // ---- layout -------------------------------------------------------------
  // Canvas is 1280x720 internal. Two plates side by side, each ~44% of the
  // frame width, below the top HUD bar and above the arithmetic line,
  // the button row and the footer (those live in render-hud.js).
  var SCENE_W = 1000;
  var SCENE_H = 760;
  var PLATE_W = 563; // ~44% of 1280
  var LEFT_X = 24;
  var RIGHT_X = 693;
  var FRAME_Y = 100;
  var FRAME_H = 420;
  var STRIP_H = 24;
  var RAIL_H = 16;
  var VIEW_Y = FRAME_Y + STRIP_H + RAIL_H; // 140
  var VIEW_H = FRAME_Y + FRAME_H - VIEW_Y; // 380

  TT.PLATE_LAYOUT = {
    sceneW: SCENE_W,
    sceneH: SCENE_H,
    left: { x: LEFT_X, y: FRAME_Y, w: PLATE_W, h: FRAME_H },
    right: { x: RIGHT_X, y: FRAME_Y, w: PLATE_W, h: FRAME_H },
    viewY: VIEW_Y,
    viewH: VIEW_H
  };

  function plateView(side) {
    var x = side === 'R' ? RIGHT_X : LEFT_X;
    return { x: x, y: VIEW_Y, w: PLATE_W, h: VIEW_H };
  }

  // scene coords -> canvas coords for a plate (right plate includes offset)
  function sceneToCanvas(side, sx, sy, plateShown) {
    var v = plateView(side);
    var off = side === 'R' ? (plateShown || 0) : 0;
    return {
      x: v.x + ((sx + off) / SCENE_W) * v.w,
      y: v.y + (sy / SCENE_H) * v.h
    };
  }
  TT.sceneToCanvas = sceneToCanvas;
  TT.plateView = plateView;

  // ---- small helpers --------------------------------------------------------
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

  // ---- plate painting -------------------------------------------------------
  function paintPlate(ctx, st, side) {
    var scene = st && st.scene;
    if (!scene) return;
    var v = plateView(side);
    var off = side === 'R' ? (st.plateShown || 0) : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    ctx.translate(v.x, v.y);
    ctx.scale(v.w / SCENE_W, v.h / SCENE_H);
    if (off) ctx.translate(off, 0);

    if (typeof TT.paintBackground === 'function') {
      try { TT.paintBackground(ctx, scene, SCENE_W, SCENE_H); } catch (e) { /* art module optional in headless */ }
    } else {
      ctx.fillStyle = '#274b5e';
      ctx.fillRect(-80, 0, SCENE_W + 160, SCENE_H);
    }

    var objs = side === 'R' ? (scene.right || []) : (scene.left || []);
    if (typeof TT.paintObject === 'function') {
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (!o) continue;
        var sc = o.scale != null ? o.scale : (o.s != null ? o.s : 1);
        var seed = o.seed != null ? o.seed : (o.id != null ? o.id : i);
        // Colour: diffgen recolors by setting object color/tint on the
        // right plate (applyMutations), and scenes.js objects carry their
        // base colour there too. Pass it through as variant {color} so
        // render-art's variantColor() uses it. NOTE: variantColor checks
        // idx/index/colorIdx BEFORE color, so the object must NOT carry
        // an idx alongside color or the palette index would win and the
        // recolor would stay invisible. Applied on both plates alike so
        // unmutated objects still match exactly between plates.
        var col = (typeof o.color === 'string' && o.color) ? o.color
          : (typeof o.tint === 'string' && o.tint) ? o.tint : null;
        var variant;
        if (col) {
          variant = { color: col };
          if (o.variant && typeof o.variant === 'object' &&
              (o.variant.night || o.variant.isNight || o.variant.dark)) {
            variant.night = true;
          }
        } else if (o.variant != null) {
          variant = o.variant;
        } else if (o.v != null) {
          variant = o.v;
        } else if (typeof o.colorIdx === 'number') {
          variant = { colorIdx: o.colorIdx };
        } else {
          variant = 0;
        }
        // Rotation (degrees, scenes.js/diffgen rot+rotation) and
        // horizontal flip (flip/mirrored): diffgen sets these on the
        // right plate for rotated/flipped flaws, so they must be
        // honoured here or those flaws are invisible. Applied uniformly
        // on both plates around the object centre; left-plate baseline
        // values (small rot, occasional flip) then match the right
        // plate exactly for unmutated objects.
        var rotDeg = (typeof o.rot === 'number' && isFinite(o.rot)) ? o.rot
          : (typeof o.rotation === 'number' && isFinite(o.rotation)) ? o.rotation : 0;
        var flipped = !!(o.flip || o.mirrored);
        var needXform = flipped || rotDeg !== 0;
        if (needXform) {
          ctx.save();
          ctx.translate(o.x, o.y);
          if (flipped) ctx.scale(-1, 1);
          if (rotDeg) ctx.rotate(rotDeg * Math.PI / 180);
          ctx.translate(-o.x, -o.y);
        }
        try { TT.paintObject(ctx, o.type, o.x, o.y, sc, seed, variant); } catch (e) { /* skip bad object */ }
        if (needXform) ctx.restore();
      }
    }
    ctx.restore();

    // inner border over the scene viewport
    ctx.save();
    ctx.strokeStyle = side === 'R' ? 'rgba(255,176,66,0.55)' : 'rgba(64,224,255,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(v.x + 1, v.y + 1, v.w - 2, v.h - 2);
    ctx.restore();
  }

  // ---- frame strips + rail --------------------------------------------------
  function drawFrame(ctx, st, side) {
    var x = side === 'R' ? RIGHT_X : LEFT_X;
    var isR = side === 'R';
    var accent = isR ? '#ffb042' : '#40e0ff';
    var accentDim = isR ? '#8a5a1e' : '#1d6d80';

    // outer frame (fills the ENTIRE frame rect incl. viewport — drawPlates
    // therefore calls drawFrame BEFORE paintPlate, never after)
    ctx.save();
    rr(ctx, x - 3, FRAME_Y - 3, PLATE_W + 6, FRAME_H + 6, 8);
    ctx.fillStyle = '#10151d';
    ctx.fill();
    ctx.strokeStyle = accentDim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // top strip with plate label
    ctx.fillStyle = isR ? '#3a2410' : '#0c2b36';
    ctx.fillRect(x, FRAME_Y, PLATE_W, STRIP_H);
    ctx.fillStyle = accent;
    ctx.fillRect(x, FRAME_Y + STRIP_H - 3, PLATE_W, 3);
    var label = isR ? 'B · SUSPECT PRINT' : 'A · ORIGINAL PRINT';
    text(ctx, label, x + 12, FRAME_Y + STRIP_H / 2, '700 13px system-ui, sans-serif', accent, 'left');
    if (isR) {
      var off = st ? (st.plateShown || 0) : 0;
      text(ctx, 'PLATE ' + sign(off), x + PLATE_W - 12, FRAME_Y + STRIP_H / 2,
        '800 14px ui-monospace, monospace', '#ffd9a0', 'right');
    }
    ctx.restore();

    // rail with slider (right plate only): shows the live slide offset
    if (isR) {
      var ry = FRAME_Y + STRIP_H + 3;
      var rx = x + 12;
      var rw = PLATE_W - 24;
      var off2 = st ? (st.plateShown || 0) : 0;
      var min = -30, max = 50;
      var frac = (Math.max(min, Math.min(max, off2)) - min) / (max - min);
      ctx.save();
      ctx.fillStyle = '#0b0f16';
      rr(ctx, rx, ry, rw, 10, 5);
      ctx.fill();
      ctx.strokeStyle = '#8a5a1e';
      ctx.lineWidth = 1;
      ctx.stroke();
      // centre notch = zero offset
      var zeroX = rx + ((0 - min) / (max - min)) * rw;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(zeroX, ry + 1);
      ctx.lineTo(zeroX, ry + 9);
      ctx.stroke();
      // slider thumb
      var thumbX = rx + frac * rw;
      ctx.fillStyle = '#ffb042';
      rr(ctx, thumbX - 7, ry - 2, 14, 14, 4);
      ctx.fill();
      ctx.fillStyle = '#3a2410';
      ctx.fillRect(thumbX - 1, ry + 1, 2, 8);
      ctx.restore();
    } else {
      // left plate gets a quiet empty rail band so both viewports align
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 12, FRAME_Y + STRIP_H + 6, PLATE_W - 24, 4);
      ctx.restore();
    }
  }

  // ---- markers --------------------------------------------------------------
  function findOrder(st) {
    var scene = st && st.scene;
    if (!scene || !scene.diffs) return [];
    var found = st.found || {};
    var ids = [];
    if (Array.isArray(st.findOrder) && st.findOrder.length) {
      ids = st.findOrder.slice();
    } else {
      ids = scene.diffs.filter(function (d) { return found[d.id]; }).map(function (d) { return d.id; });
      ids.sort(function (a, b) {
        var fa = found[a], fb = found[b];
        var oa = fa && typeof fa === 'object' ? (fa.order != null ? fa.order : fa.seq != null ? fa.seq : 0) : 0;
        var ob = fb && typeof fb === 'object' ? (fb.order != null ? fb.order : fb.seq != null ? fb.seq : 0) : 0;
        return oa - ob;
      });
    }
    return ids;
  }

  function drawGoldRing(ctx, cx, cy, r, num) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,205,64,0.16)';
    ctx.fill();
    ctx.strokeStyle = '#ffcd40';
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(255,180,0,0.8)';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // number badge at top of the ring
    ctx.beginPath();
    ctx.arc(cx, cy - r, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#ffcd40';
    ctx.fill();
    ctx.strokeStyle = '#5a3d00';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, String(num), cx, cy - r + 1, '800 15px system-ui, sans-serif', '#3a2700', 'center');
    ctx.restore();
  }

  function drawMissX(ctx, cx, cy, r) {
    ctx.save();
    var s = r * 0.55;
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,40,30,0.7)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s);
    ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s);
    ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
    ctx.restore();
  }

  function drawMarkers(ctx, st) {
    var scene = st && st.scene;
    if (!scene || !scene.diffs) return;
    var byId = {};
    scene.diffs.forEach(function (d) { byId[d.id] = d; });
    var order = findOrder(st);
    var plateShown = st.plateShown || 0;

    // found: numbered gold rings on BOTH plates
    order.forEach(function (id, idx) {
      var d = byId[id];
      if (!d) return;
      var r = (d.r || 60) * 0.5 + 10;
      var lp = sceneToCanvas('L', d.lx, d.ly, plateShown);
      var rp = sceneToCanvas('R', d.rx, d.ry, plateShown);
      drawGoldRing(ctx, lp.x, lp.y, r, idx + 1);
      drawGoldRing(ctx, rp.x, rp.y, r, idx + 1);
    });

    // missed (timeout): red X on both plates
    var missed = Array.isArray(st.missed) ? st.missed : [];
    missed.forEach(function (id) {
      var d = byId[id];
      if (!d) return;
      var r = (d.r || 60) * 0.5 + 10;
      var lp = sceneToCanvas('L', d.lx, d.ly, plateShown);
      var rp = sceneToCanvas('R', d.rx, d.ry, plateShown);
      drawMissX(ctx, lp.x, lp.y, r);
      drawMissX(ctx, rp.x, rp.y, r);
    });
  }

  // ---- fog patches ------------------------------------------------------------
  function drawFogs(ctx, st, now) {
    var fogs = (st && st.fogs) || [];
    for (var i = 0; i < fogs.length; i++) {
      var f = fogs[i];
      if (!f) continue;
      if (f.until != null && now != null && now > f.until) continue;
      var side = f.side === 'R' ? 'R' : 'L';
      var fx = f.x != null ? f.x : 300 + (i * 173) % 400;
      var fy = f.y != null ? f.y : 300 + (i * 131) % 300;
      var fr = f.r != null ? f.r : 150;
      var p = sceneToCanvas(side, fx, fy, st.plateShown || 0);
      var remain = f.until != null && now != null ? Math.max(0, f.until - now) : 1;
      var alpha = Math.min(0.5, 0.18 + remain / 6000);
      ctx.save();
      // a few overlapping translucent blobs make a fog patch, not a disc
      var blobs = [[0, 0, 1], [-fr * 0.35, fr * 0.12, 0.7], [fr * 0.38, -fr * 0.1, 0.75], [fr * 0.1, fr * 0.3, 0.6]];
      for (var b = 0; b < blobs.length; b++) {
        var bx = p.x + blobs[b][0] * 0.5;
        var by = p.y + blobs[b][1] * 0.5;
        var br = fr * 0.5 * blobs[b][2];
        var g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        g.addColorStop(0, 'rgba(190,200,215,' + alpha + ')');
        g.addColorStop(1, 'rgba(190,200,215,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ---- burst particles ---------------------------------------------------------
  function drawBursts(ctx, app, now) {
    var bursts = (app && app.bursts) || [];
    for (var i = 0; i < bursts.length; i++) {
      var b = bursts[i];
      if (!b) continue;
      var t0 = b.t0 != null ? b.t0 : b.t != null ? b.t : 0;
      var age = now != null ? (now - t0) / 450 : 0;
      if (age < 0 || age > 1) continue;
      ctx.save();
      for (var k = 0; k < 14; k++) {
        var ang = (k / 14) * Math.PI * 2 + (b.seed || 0);
        var dist = (18 + (k % 5) * 14) * age + 10;
        var px = b.x + Math.cos(ang) * dist;
        var py = b.y + Math.sin(ang) * dist;
        var a = 1 - age;
        ctx.fillStyle = 'rgba(255,205,64,' + (a * 0.95).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(px, py, 4.5 * (1 - age * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, 8 + 34 * age, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,220,120,' + ((1 - age) * 0.9).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- UV loupe ------------------------------------------------------------------
  // Physical loupe: violet ring, glass highlight, handle. Drawn at pointer
  // hover during play and at app.loupePose when staged.
  function drawLoupe(ctx, x, y) {
    var R = 46;
    ctx.save();
    ctx.translate(x, y);
    // handle (down-right)
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#4a2a72';
    rr(ctx, -7, R - 6, 14, 58, 7);
    ctx.fill();
    ctx.fillStyle = '#6d3fb0';
    rr(ctx, -7, R - 6, 14, 16, 7);
    ctx.fill();
    ctx.restore();
    // glass
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,160,255,0.16)';
    ctx.fill();
    // glass highlight crescent
    ctx.beginPath();
    ctx.ellipse(-R * 0.34, -R * 0.4, R * 0.42, R * 0.2, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-R * 0.18, -R * 0.52, R * 0.2, R * 0.09, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
    // violet ring
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#9b5cff';
    ctx.lineWidth = 7;
    ctx.shadowColor = 'rgba(155,92,255,0.65)';
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, R - 6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
  TT.drawLoupe = drawLoupe;

  // small loupe glyph for buttons (render-hud reuses this)
  TT.drawLoupeGlyph = function (ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#9b5cff';
    ctx.fillRect(-r * 0.14, r * 0.8, r * 0.28, r * 1.1);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,160,255,0.25)';
    ctx.fill();
    ctx.strokeStyle = '#9b5cff';
    ctx.lineWidth = Math.max(2, r * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.4, r * 0.18, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.restore();
  };

  // ---- main entry ------------------------------------------------------------------
  function drawPlates(ctx, app, st, now) {
    if (!st) return;
    // Frames FIRST, then plate contents: drawFrame fills the whole frame
    // rect (including the viewport) with the dark frame colour, so it
    // must go down before paintPlate or it covers the painted scene.
    // The strip/rail live above the viewport and the outer stroke sits
    // outside it, so painting the scene afterwards leaves them intact.
    drawFrame(ctx, st, 'L');
    drawFrame(ctx, st, 'R');
    paintPlate(ctx, st, 'L');
    paintPlate(ctx, st, 'R');
    drawMarkers(ctx, st);
    drawFogs(ctx, st, now);
    drawBursts(ctx, app, now);

    // loupe: staged pose wins, otherwise follow pointer hover during play
    var pose = app && app.loupePose;
    if (pose && pose.show && pose.x != null && pose.y != null) {
      drawLoupe(ctx, pose.x, pose.y);
    } else if (app && app.hover && app.hover.x != null && app.hover.y != null && !app.loupePose) {
      var hv = app.hover;
      var inPlay = !(app.screen && app.screen !== 'play');
      if (inPlay) drawLoupe(ctx, hv.x, hv.y);
    }
  }
  TT.drawPlates = drawPlates;
  TT.renderPlates = drawPlates;
  TT.drawPlayfield = drawPlates;
})();
