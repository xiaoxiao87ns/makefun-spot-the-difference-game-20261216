// Twin Tide controller: fixed 1280x720 logical canvas, screen flow, the
// frame loop, pointer hover tracking, flash/burst state, the shot-staging
// hook, and direct delegation to the render/input modules.
//
// Delegation contract (verified against the modules):
//   TT.drawPlates(ctx, app, st, now)   render-plates.js
//   TT.drawHUD(ctx, app, st, now)      render-hud.js
//   TT.drawTitle/drawAtlas/drawReward/drawSettlement/drawPause
//                                      (ctx, app, st, now) render-screens.js
//   TT.attachInput(app)                input.js (alias TT.setupInput)
// input.js drives play through app methods it expects to find on the app
// object: useLens, bankLens, toggleHardTimer, togglePause, nextScene,
// startScene, onPlateClick(side, {x, y}), plus app.screenButtons which the
// screen renderers register via TT._screenButtons / app.buttons.
(function () {
  var root = typeof window !== 'undefined' ? window : globalThis;
  var TT = root.TT || (root.TT = {});
  if (typeof document === 'undefined' || !document.getElementById) return;
  var canvas = document.getElementById('game') || (document.querySelector ? document.querySelector('canvas') : null);
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  var statusEl = document.getElementById('status');

  // The plates/HUD/screens all lay out in a fixed 1280x720 logical space.
  // The backing store is that space times devicePixelRatio; the CSS size
  // fits the window preserving aspect. app.W/app.H never change.
  var LW = 1280;
  var LH = 720;

  function setStatus(txt) {
    if (statusEl) { try { statusEl.textContent = txt; } catch (e) { /* ignore */ } }
  }
  function normScreen(s) { return String(s || 'title').toLowerCase(); }
  function isPlayScreen(s) {
    s = normScreen(s);
    return s === 'play' || s === 'game' || s === 'scene' || s === 'hunt' || s === 'playing';
  }
  function num(v, d) { var n = Number(v); return isNaN(n) ? d : n; }

  var app = {
    canvas: canvas,
    ctx: ctx,
    screen: 'title',
    view: 'title',
    paused: false,
    time: 0,
    lastTime: 0,
    sceneElapsed: 0,
    campaign: null,
    hardTimer: false,
    atlasIndex: 0,
    atlasSel: 0,
    state: null,
    sceneState: null,
    st: null,
    current: null,
    sceneId: 0,
    flash: { diff: null, until: 0 },
    bursts: [],
    hover: null,
    pointer: null,
    mouse: null,
    hoverSide: null,
    hoverPlate: null,
    hoverX: null,
    hoverY: null,
    hoverSceneX: null,
    hoverSceneY: null,
    mouseX: 0,
    mouseY: 0,
    pointerX: 0,
    pointerY: 0,
    loupeX: null,
    loupeY: null,
    loupePose: null,
    plateAnim: null,
    rewardAt: 0,
    muted: false,
    dpr: 1,
    W: LW,
    H: LH,
    width: LW,
    height: LH,
    screenButtons: [],
    buttons: []
  };

  function loadInitialCampaign() {
    try {
      if (typeof TT.loadCampaign === 'function') return TT.loadCampaign();
    } catch (e) { /* fall through */ }
    try {
      if (typeof TT.defaultCampaign === 'function') return TT.defaultCampaign();
    } catch (e) { /* fall through */ }
    return { scenes: {} };
  }
  app.campaign = loadInitialCampaign();

  function setScreen(s) {
    app.screen = s;
    app.view = s;
  }
  function showTitle() { setScreen('title'); app.paused = false; }
  function showAtlas() { setScreen('atlas'); app.paused = false; }
  function showSettlement() { setScreen('settlement'); app.paused = false; }
  function showPlay() { setScreen('play'); app.paused = false; }
  function togglePause() {
    if (isPlayScreen(app.screen || app.view)) app.paused = !app.paused;
  }
  app.setScreen = setScreen;
  app.showTitle = showTitle;
  app.showAtlas = showAtlas;
  app.showSettlement = showSettlement;
  app.showPlay = showPlay;
  app.togglePause = togglePause;
  app.pause = function () { app.paused = true; };
  app.resume = function () { app.paused = false; };

  function startScene(id) {
    var sid = Math.floor(num(id, 1)) || 1;
    if (sid < 1) sid = 1;
    if (sid > 24) sid = 24;
    var st = null;
    try {
      st = TT.newSceneState(sid, app.hardTimer);
    } catch (e) {
      try { st = TT.newSceneState(sid); } catch (e2) { st = null; }
    }
    app.state = st;
    app.sceneState = st;
    app.st = st;
    app.current = st;
    app.sceneId = sid;
    if (st && typeof st.hardTimer === 'boolean') app.hardTimer = st.hardTimer;
    app.sceneElapsed = 0;
    if (st) st.elapsedMs = 0;
    app.paused = false;
    app.flash = { diff: null, until: 0 };
    app.bursts = [];
    app.plateAnim = null;
    app.loupePose = null;
    app.rewardAt = 0;
    setScreen('play');
    setStatus('Scene ' + sid);
    return st;
  }
  app.startScene = startScene;
  app.loadScene = startScene;
  app.beginScene = startScene;
  app.playScene = startScene;
  app.openScene = startScene;

  function recordAndReward(st) {
    if (st) {
      try {
        if (typeof TT.recordClear === 'function' && app.campaign) TT.recordClear(app.campaign, st);
      } catch (e) { /* ignore */ }
      try {
        if (typeof TT.saveCampaign === 'function') TT.saveCampaign(app.campaign, root.localStorage);
      } catch (e) { /* ignore */ }
    }
    app.paused = false;
    setScreen('reward');
    app.rewardAt = app.time;
    setStatus(st && st.timedOut ? 'Time up.' : 'Scene cleared.');
  }
  app.recordAndReward = recordAndReward;

  function nextScene() {
    var scr = normScreen(app.screen);
    if (scr === 'reward') {
      if ((app.sceneId || 0) < 24) startScene((app.sceneId || 0) + 1);
      else showSettlement();
      return;
    }
    if (isPlayScreen(scr)) {
      startScene(((app.sceneId || 0) % 24) + 1);
    }
  }
  app.nextScene = nextScene;

  // --- play actions input.js dispatches to ---------------------------------
  function handleFindSideEffects(res, side, px, py, shownBefore, st) {
    if (res.result === 'find') {
      app.flash = { diff: res.diff || null, until: app.time + 700, side: side, x: px, y: py };
      app.bursts.push({ side: side, x: px, y: py, t0: app.time, color: '#ffd75e' });
      try { if (typeof TT.sfx === 'function') TT.sfx('find', st ? st.streak : 0); } catch (e) { /* ignore */ }
      if (st && typeof shownBefore === 'number' && st.plate !== shownBefore) {
        app.plateAnim = { from: shownBefore, to: st.plate, t0: app.time, dur: 350 };
      }
      if (st && st.cleared) recordAndReward(st);
      else if (st) setStatus('Found. Remaining ' + (typeof TT.remain === 'function' ? TT.remain(st) : st.remain));
    } else if (res.result === 'wrong') {
      app.flash = { diff: null, until: app.time + 350, side: side, x: px, y: py };
      app.bursts.push({ side: side, x: px, y: py, t0: app.time, color: '#ff5a4e' });
      try { if (typeof TT.sfx === 'function') TT.sfx('wrong'); } catch (e) { /* ignore */ }
      if (st && typeof shownBefore === 'number' && st.plate !== shownBefore) {
        app.plateAnim = { from: shownBefore, to: st.plate, t0: app.time, dur: 350 };
      }
      setStatus('Wrong click.');
    }
  }

  // input.js converts the pointer to plate-local scene coords (right plate
  // includes the shown plate offset) and hands them over as {x, y}.
  app.onPlateClick = function (side, pt) {
    var st = app.state;
    if (!st || st.cleared || app.paused || !pt) return;
    if (!isPlayScreen(app.screen)) return;
    var shownBefore = st.plateShown;
    var res = null;
    try { res = TT.clickAt(st, side, pt.x, pt.y, app.time); } catch (e) { res = null; }
    if (res) handleFindSideEffects(res, side, pt.x, pt.y, shownBefore, st);
  };

  app.useLens = function () {
    var st = app.state;
    if (!st || app.paused || !isPlayScreen(app.screen)) return;
    var res = null;
    try { res = TT.useLens(st); } catch (e) { res = null; }
    if (!res) return;
    app.flash = { diff: res.diff || null, until: app.time + 700 };
    app.bursts.push({ side: 'L', x: res.diff ? res.diff.lx : null, y: res.diff ? res.diff.ly : null, t0: app.time, color: '#b18cff' });
    try { if (typeof TT.sfx === 'function') TT.sfx('lens'); } catch (e) { /* ignore */ }
    if (st.cleared) recordAndReward(st);
    else setStatus('Loupe spent. Remaining ' + (typeof TT.remain === 'function' ? TT.remain(st) : st.remain));
  };

  app.bankLens = function () {
    var st = app.state;
    if (!st || app.paused || !isPlayScreen(app.screen)) return;
    var ok = false;
    try { ok = TT.bankLens(st); } catch (e) { ok = false; }
    if (ok) {
      try { if (typeof TT.sfx === 'function') TT.sfx('bank'); } catch (e) { /* ignore */ }
      setStatus('Lens sealed unread.');
    }
  };

  app.toggleHardTimer = function () {
    var st = app.state;
    if (st && isPlayScreen(app.screen) && !app.paused) {
      var ok = false;
      try { ok = TT.toggleHardTimer(st); } catch (e) { ok = false; }
      if (ok) {
        app.hardTimer = !!st.hardTimer;
        setStatus(st.hardTimer ? 'Hard timer on.' : 'Par clock.');
      }
      return app.hardTimer;
    }
    app.hardTimer = !app.hardTimer;
    return app.hardTimer;
  };

  // --- plate view rects (hover hit-test) ------------------------------------
  function viewRects() {
    var left = null;
    var right = null;
    var sceneW = 1000;
    var sceneH = 760;
    try {
      if (typeof TT.plateView === 'function') {
        left = TT.plateView('L');
        right = TT.plateView('R');
      }
    } catch (e) { /* fall through */ }
    if (!left || !right) {
      var layout = TT.PLATE_LAYOUT;
      if (layout) {
        var vy = layout.viewY != null ? layout.viewY : 140;
        var vh = layout.viewH != null ? layout.viewH : 380;
        if (layout.left) left = { x: layout.left.x, y: vy, w: layout.left.w, h: vh };
        if (layout.right) right = { x: layout.right.x, y: vy, w: layout.right.w, h: vh };
        sceneW = layout.sceneW || sceneW;
        sceneH = layout.sceneH || sceneH;
      }
    }
    if (!left) left = { x: 24, y: 140, w: 563, h: 380 };
    if (!right) right = { x: 693, y: 140, w: 563, h: 380 };
    return { left: left, right: right, sceneW: sceneW, sceneH: sceneH };
  }

  // Canonical hover: {x, y} are CANVAS coords (render-hud button hover and
  // render-plates loupe both expect canvas coords there); plateX/plateY are
  // plate-local scene coords (right plate includes the shown offset);
  // sceneX/sceneY are true scene coords.
  function updateHover(clientX, clientY) {
    var rect = null;
    try { rect = canvas.getBoundingClientRect(); } catch (e) { rect = null; }
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return app.hover;
    var lx = (num(clientX, 0) - rect.left) * (LW / rect.width);
    var ly = (num(clientY, 0) - rect.top) * (LH / rect.height);
    app.mouseX = lx;
    app.mouseY = ly;
    app.pointerX = lx;
    app.pointerY = ly;
    var views = viewRects();
    var st = app.state;
    var off = (st && typeof st.plateShown === 'number') ? st.plateShown : 0;
    var side = null;
    var plateX = null;
    var plateY = null;
    var sceneX = null;
    var sceneY = null;
    function inside(r) {
      return lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h;
    }
    if (inside(views.left)) {
      side = 'L';
      plateX = (lx - views.left.x) / views.left.w * views.sceneW;
      plateY = (ly - views.left.y) / views.left.h * views.sceneH;
      sceneX = plateX;
      sceneY = plateY;
    } else if (inside(views.right)) {
      side = 'R';
      plateX = (lx - views.right.x) / views.right.w * views.sceneW;
      plateY = (ly - views.right.y) / views.right.h * views.sceneH;
      sceneX = plateX - off;
      sceneY = plateY;
    }
    app.hoverSide = side;
    app.hoverPlate = side === 'L' ? 'left' : (side === 'R' ? 'right' : null);
    app.hoverX = plateX;
    app.hoverY = plateY;
    app.hoverSceneX = sceneX;
    app.hoverSceneY = sceneY;
    var hov = {
      x: lx,
      y: ly,
      canvasX: lx,
      canvasY: ly,
      side: side,
      plate: side,
      plateX: plateX,
      plateY: plateY,
      sceneX: sceneX,
      sceneY: sceneY,
      screenX: lx,
      screenY: ly,
      mouseX: lx,
      mouseY: ly
    };
    app.hover = hov;
    app.pointer = hov;
    app.mouse = hov;
    app.loupeX = side ? lx : null;
    app.loupeY = side ? ly : null;
    return hov;
  }
  app.updateHover = updateHover;

  function stepPlateAnim() {
    var st = app.state;
    if (!st) return;
    var anim = app.plateAnim || st.plateAnim || null;
    if (!anim) return;
    var from = num(anim.from !== undefined ? anim.from : (anim.start !== undefined ? anim.start : anim.fromX), st.plateShown || 0);
    var to = num(anim.to !== undefined ? anim.to : (anim.end !== undefined ? anim.end : (anim.toX !== undefined ? anim.toX : st.plate)), st.plate);
    var t0 = num(anim.t0 !== undefined ? anim.t0 : (anim.startTime !== undefined ? anim.startTime : anim.t), app.time);
    var dur = num(anim.dur !== undefined ? anim.dur : anim.duration, 350);
    if (!(dur > 0)) dur = 350;
    var p = (app.time - t0) / dur;
    if (p < 0) p = 0;
    if (p > 1) p = 1;
    var e = 1 - (1 - p) * (1 - p);
    st.plateShown = from + (to - from) * e;
    if (p >= 1) {
      st.plateShown = to;
      app.plateAnim = null;
      try { st.plateAnim = null; } catch (e2) { /* ignore */ }
    }
  }

  // --- plate viewport repaint (main.js-side workaround) ---------------------
  // render-plates.js drawPlates paints each scene, then drawFrame fills the
  // WHOLE frame rect (including the viewport) with the dark frame color, so
  // the painted scene is covered and only strips/rail/markers remain. The
  // proper fix belongs in render-plates.js (fill the frame before painting,
  // or fill only the border); until then, repaint each viewport here after
  // drawPlates has laid down frames/strips/rails, then redraw the found/
  // missed markers and the loupe on top. Uses only exported helpers:
  // TT.plateView, TT.sceneToCanvas, TT.paintBackground, TT.paintObject,
  // TT.drawLoupe.
  function repaintOneViewport(c, st, side) {
    var scene = st && st.scene;
    if (!scene) return;
    var views = viewRects();
    var v = side === 'R' ? views.right : views.left;
    var off = side === 'R' ? (st.plateShown || 0) : 0;
    c.save();
    c.beginPath();
    c.rect(v.x, v.y, v.w, v.h);
    c.clip();
    c.translate(v.x, v.y);
    c.scale(v.w / views.sceneW, v.h / views.sceneH);
    if (off) c.translate(off, 0);
    if (typeof TT.paintBackground === 'function') {
      try { TT.paintBackground(c, scene, views.sceneW, views.sceneH); }
      catch (e) { c.fillStyle = '#274b5e'; c.fillRect(-80, 0, views.sceneW + 160, views.sceneH); }
    } else {
      c.fillStyle = '#274b5e';
      c.fillRect(-80, 0, views.sceneW + 160, views.sceneH);
    }
    if (typeof TT.paintObject === 'function') {
      var objs = side === 'R' ? (scene.right || []) : (scene.left || []);
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        var sc = o.scale != null ? o.scale : (o.s != null ? o.s : 1);
        var seed = o.seed != null ? o.seed : (o.id != null ? o.id : i);
        var variant = o.variant != null ? o.variant : (o.v != null ? o.v : 0);
        try { TT.paintObject(c, o.type, o.x, o.y, sc, seed, variant); } catch (e) { /* skip bad object */ }
      }
    }
    c.restore();
    c.save();
    c.strokeStyle = side === 'R' ? 'rgba(255,176,66,0.55)' : 'rgba(64,224,255,0.55)';
    c.lineWidth = 2;
    c.strokeRect(v.x + 1, v.y + 1, v.w - 2, v.h - 2);
    c.restore();
  }

  function redrawMarkersAndLoupe(c, st) {
    var scene = st && st.scene;
    if (!scene || !scene.diffs || typeof TT.sceneToCanvas !== 'function') return;
    var byId = {};
    scene.diffs.forEach(function (d) { byId[d.id] = d; });
    var order;
    if (Array.isArray(st.findOrder) && st.findOrder.length) {
      order = st.findOrder.slice();
    } else {
      var found = st.found || {};
      order = scene.diffs.filter(function (d) { return found[d.id]; }).map(function (d) { return d.id; });
    }
    function ring(cx, cy, r, label) {
      c.save();
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,205,64,0.16)';
      c.fill();
      c.strokeStyle = '#ffcd40';
      c.lineWidth = 4;
      c.shadowColor = 'rgba(255,180,0,0.8)';
      c.shadowBlur = 10;
      c.stroke();
      c.shadowBlur = 0;
      c.beginPath();
      c.arc(cx, cy - r, 13, 0, Math.PI * 2);
      c.fillStyle = '#ffcd40';
      c.fill();
      c.strokeStyle = '#5a3d00';
      c.lineWidth = 2;
      c.stroke();
      c.font = '800 15px system-ui, sans-serif';
      c.fillStyle = '#3a2700';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(label), cx, cy - r + 1);
      c.restore();
    }
    function missX(cx, cy, r) {
      c.save();
      var s = r * 0.55;
      c.strokeStyle = '#ff3b30';
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.shadowColor = 'rgba(255,40,30,0.7)';
      c.shadowBlur = 8;
      c.beginPath();
      c.moveTo(cx - s, cy - s);
      c.lineTo(cx + s, cy + s);
      c.moveTo(cx + s, cy - s);
      c.lineTo(cx - s, cy + s);
      c.stroke();
      c.restore();
    }
    order.forEach(function (id, idx) {
      var d = byId[id];
      if (!d) return;
      var r = (d.r || 60) * 0.5 + 10;
      var lp = TT.sceneToCanvas('L', d.lx, d.ly, st.plateShown || 0);
      var rp = TT.sceneToCanvas('R', d.rx, d.ry, st.plateShown || 0);
      ring(lp.x, lp.y, r, idx + 1);
      ring(rp.x, rp.y, r, idx + 1);
    });
    var missed = Array.isArray(st.missed) ? st.missed : [];
    missed.forEach(function (id) {
      var d = byId[id];
      if (!d) return;
      var r = (d.r || 60) * 0.5 + 10;
      var lp = TT.sceneToCanvas('L', d.lx, d.ly, st.plateShown || 0);
      var rp = TT.sceneToCanvas('R', d.rx, d.ry, st.plateShown || 0);
      missX(lp.x, lp.y, r);
      missX(rp.x, rp.y, r);
    });
    if (typeof TT.drawLoupe === 'function') {
      var pose = app.loupePose;
      if (pose && pose.show && pose.x != null && pose.y != null) {
        TT.drawLoupe(c, pose.x, pose.y);
      } else if (app.hover && app.hover.x != null && app.hover.y != null && !app.loupePose) {
        TT.drawLoupe(c, app.hover.x, app.hover.y);
      }
    }
  }

  // --- drawing: direct delegation with the modules' real signatures --------
  function draw() {
    var st = app.state;
    var now = app.time;
    app.view = app.screen;
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, LW, LH);
    var scr = normScreen(app.screen || 'title');
    if (isPlayScreen(scr)) {
      if (typeof TT.drawPlates === 'function') TT.drawPlates(ctx, app, st, now);
      // render-plates now paints frames before scene art and applies
      // color/rot/flip mutations itself; no main-side repaint needed.
      if (typeof TT.drawHUD === 'function') TT.drawHUD(ctx, app, st, now);
      if (app.paused && typeof TT.drawPause === 'function') TT.drawPause(ctx, app, st, now);
    } else if (scr === 'atlas' || scr === 'select' || scr === 'scenes' || scr === 'map' || scr === 'scene-select') {
      app.atlasSel = app.atlasIndex || 0;
      if (typeof TT.drawAtlas === 'function') TT.drawAtlas(ctx, app, st, now);
    } else if (scr === 'reward' || scr === 'card' || scr === 'result' || scr === 'reward-card') {
      if (typeof TT.drawReward === 'function') TT.drawReward(ctx, app, st, now);
    } else if (scr === 'settlement' || scr === 'audit' || scr === 'summary' || scr === 'final') {
      if (typeof TT.drawSettlement === 'function') TT.drawSettlement(ctx, app, st, now);
    } else if (typeof TT.drawTitle === 'function') {
      TT.drawTitle(ctx, app, st, now);
    } else {
      ctx.fillStyle = '#f5e6c8';
      ctx.font = '28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(TT.TITLE_LINE || 'Twin Tide', LW / 2, LH / 2);
    }
    // Screen renderers register clickable buttons on TT._screenButtons /
    // app.buttons; input.js reads app.screenButtons. Keep them in sync.
    var btns = TT._screenButtons || app.buttons || app.screenButtons || [];
    app.screenButtons = btns;
    app.buttons = btns;
  }

  // --- fallback input (only if input.js failed to install) ------------------
  function fallbackDown(ev) {
    if (!ev) return;
    updateHover(ev.clientX, ev.clientY);
    var scr = normScreen(app.screen);
    if (scr === 'title' || scr === 'help' || scr === 'menu' || scr === 'home') { showAtlas(); return; }
    if (scr === 'atlas' || scr === 'select' || scr === 'scenes') { startScene((app.atlasIndex || 0) + 1); return; }
    if (!isPlayScreen(scr) || app.paused) return;
    var hov = app.hover;
    if (!hov || !hov.side || hov.plateX === null || hov.plateX === undefined) return;
    app.onPlateClick(hov.side, { x: hov.plateX, y: hov.plateY });
  }

  function fallbackKey(ev) {
    if (!ev || !ev.key) return;
    var k = ev.key;
    var scr = normScreen(app.screen);
    if (k === 'Tab') {
      if (ev.preventDefault) ev.preventDefault();
      nextScene();
      return;
    }
    if (k === 'Escape' || k === 'p' || k === 'P') { togglePause(); return; }
    if (scr === 'atlas' || scr === 'select' || scr === 'scenes') {
      if (k === 'ArrowRight') { app.atlasIndex = Math.min(23, (app.atlasIndex || 0) + 1); return; }
      if (k === 'ArrowLeft') { app.atlasIndex = Math.max(0, (app.atlasIndex || 0) - 1); return; }
      if (k === 'ArrowDown') { app.atlasIndex = Math.min(23, (app.atlasIndex || 0) + 4); return; }
      if (k === 'ArrowUp') { app.atlasIndex = Math.max(0, (app.atlasIndex || 0) - 4); return; }
      if (k === 'Enter') { startScene((app.atlasIndex || 0) + 1); return; }
    }
    if (k === 'm' || k === 'M') {
      try {
        if (typeof TT.toggleMute === 'function') app.muted = TT.toggleMute();
        else app.muted = !app.muted;
      } catch (e) { /* ignore */ }
      return;
    }
    if (k === 'f' || k === 'F') {
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (document.documentElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
      } catch (e) { /* ignore */ }
      return;
    }
    if (k === 't' || k === 'T') { app.toggleHardTimer(); return; }
    if (!isPlayScreen(scr)) return;
    if (k === 'l' || k === 'L') { app.useLens(); return; }
    if (k === 'b' || k === 'B') { app.bankLens(); return; }
  }

  // --- canvas sizing: fixed logical 1280x720, DPR-scaled backing store -----
  function resize() {
    var dpr = 1;
    try { dpr = Math.min(2, window.devicePixelRatio || 1); } catch (e) { dpr = 1; }
    app.dpr = dpr;
    app.W = LW;
    app.H = LH;
    app.width = LW;
    app.height = LH;
    try { canvas.width = Math.round(LW * dpr); } catch (e) { /* ignore */ }
    try { canvas.height = Math.round(LH * dpr); } catch (e) { /* ignore */ }
    try {
      var iw = (typeof window !== 'undefined' && window.innerWidth) || LW;
      var ih = (typeof window !== 'undefined' && window.innerHeight) || LH;
      var s = Math.min(iw / LW, ih / LH);
      if (!(s > 0)) s = 1;
      canvas.style.width = Math.floor(LW * s) + 'px';
      canvas.style.height = Math.floor(LH * s) + 'px';
    } catch (e) { /* ignore */ }
  }
  app.resize = resize;

  function frame(ts) {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
    app.time = (typeof ts === 'number') ? ts : (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    var dt = 0;
    if (app.lastTime) dt = Math.max(0, Math.min(100, app.time - app.lastTime));
    app.lastTime = app.time;
    if (isPlayScreen(app.screen) && !app.paused) {
      app.sceneElapsed += dt;
      var st = app.state;
      if (st) {
        st.elapsedMs = app.sceneElapsed;
        if (typeof st.hardTimer === 'boolean') app.hardTimer = st.hardTimer;
        if (st.hardTimer && !st.cleared && typeof TT.tickTimer === 'function') {
          var expired = false;
          try { expired = TT.tickTimer(st, dt); } catch (e) { expired = false; }
          if (expired) recordAndReward(st);
        }
      }
    }
    stepPlateAnim();
    try { ctx.setTransform(app.dpr || 1, 0, 0, app.dpr || 1, 0, 0); } catch (e) { /* ignore */ }
    draw();
  }
  app.frame = frame;

  // --- input installation ----------------------------------------------------
  var installed = false;
  var installer = null;
  if (typeof TT.attachInput === 'function') installer = TT.attachInput;
  else if (typeof TT.setupInput === 'function') installer = TT.setupInput;
  if (installer) {
    try {
      installer(app);
      installed = true;
    } catch (e) { installed = false; }
  }

  // Rich hover (canvas coords + plate fields) runs after input.js's plain
  // {x, y} hover and supersedes it with the full object.
  canvas.addEventListener('pointermove', function (ev) {
    updateHover(ev.clientX, ev.clientY);
  });
  canvas.addEventListener('pointerleave', function () {
    app.hover = null;
    app.pointer = null;
    app.mouse = null;
    app.hoverSide = null;
    app.hoverPlate = null;
  });

  if (installed) {
    // input.js's button dispatch covers start/atlas/next/pause/loupe/seal/
    // timer/mute and numeric ids, but not the scene-N atlas tiles or the
    // settlement/title/resume ids render-screens.js registers. Handle only
    // those missed ids here (registered after input.js, so it runs second;
    // ids input.js handled are ignored to avoid double-firing).
    canvas.addEventListener('pointerdown', function (ev) {
      var scr = normScreen(app.screen);
      if (isPlayScreen(scr) && !app.paused) return;
      var hov = updateHover(ev.clientX, ev.clientY);
      if (!hov) return;
      var btns = app.screenButtons || [];
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        if (!(hov.x >= b.x && hov.x <= b.x + b.w && hov.y >= b.y && hov.y <= b.y + b.h)) continue;
        if (typeof b.sceneId === 'number') { startScene(b.sceneId); return; }
        if (b.id === 'settlement') { showSettlement(); return; }
        if (b.id === 'title') { showTitle(); return; }
        if (b.id === 'resume') { app.paused = false; return; }
        return;
      }
    });
  } else if (typeof window !== 'undefined' && window.addEventListener) {
    canvas.addEventListener('pointerdown', fallbackDown);
    window.addEventListener('keydown', fallbackKey);
  }

  // --- boot: size the canvas, install input, THEN stage any ?shot= pose ----
  resize();
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', resize);

  root.app = app;
  TT.app = app;

  try {
    var params = new URLSearchParams(window.location.search);
    var kind = params.get('shot');
    if (kind && typeof TT.stageShot === 'function') {
      var seedRaw = params.get('seed');
      var seed = (seedRaw === null || seedRaw === undefined) ? undefined : (isNaN(Number(seedRaw)) ? seedRaw : Number(seedRaw));
      TT.stageShot(app, kind, seed);
      // shots.js assigns app.screen directly; keep the aliases in sync so
      // the first frame (and input.js) see the staged screen/state.
      app.view = app.screen;
      app.sceneState = app.state;
      app.st = app.state;
      app.current = app.state;
      if (app.state && typeof app.state.sceneId === 'number') app.sceneId = app.state.sceneId;
    }
  } catch (e) { /* ignore */ }

  setStatus(TT.TITLE_LINE || 'Twin Tide');
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);
})();
