(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  // Screenshot staging for ?shot=<kind>&seed=<n>. Each kind poses the
  // app in a representative mid-game state so the capture harness gets
  // a real frame: the atlas with a partly played campaign, the
  // settlement audit, a banked reward card, or live play in HARD
  // TIMER mode with the loupe posed over the next flaw.

  function clampScene(seed) {
    var id = parseInt(seed, 10);
    if (!isFinite(id)) id = 11;
    if (id < 1) id = 1;
    if (id > 24) id = 24;
    return id;
  }

  function freshState(app, id) {
    if (app && typeof app.startScene === 'function') {
      app.startScene(id);
      return app.state;
    }
    var st = TT.newSceneState(id);
    if (app) app.state = st;
    return st;
  }

  // Click the first `limit` unfound flaws on the left plate (0 = all),
  // settling the tide plate after each find. Returns the diffs found.
  function clickUnfound(st, limit) {
    var found = [];
    if (!st || !st.scene || !st.scene.diffs) return found;
    for (var i = 0; i < st.scene.diffs.length; i++) {
      var d = st.scene.diffs[i];
      if (st.found[d.id]) continue;
      var res = TT.clickAt(st, 'L', d.lx, d.ly, 0);
      TT.settlePlate(st);
      if (res && res.result === 'find') found.push(d);
      if (limit && found.length >= limit) break;
    }
    return found;
  }

  function firstUnfound(st) {
    if (!st || !st.scene || !st.scene.diffs) return null;
    for (var i = 0; i < st.scene.diffs.length; i++) {
      if (!st.found[st.scene.diffs[i].id]) return st.scene.diffs[i];
    }
    return null;
  }

  // Play a full clear in one loupe mode: 'bank' seals unread, 'lens'
  // spends the loupe on the first flaw, anything else is unaided.
  function playClear(st, mode) {
    if (mode === 'bank') TT.bankLens(st);
    else if (mode === 'lens') TT.useLens(st);
    clickUnfound(st, 0);
  }

  function toCanvas(side, sx, sy) {
    if (typeof TT.sceneToCanvas === 'function') return TT.sceneToCanvas(side, sx, sy, 0);
    var layout = TT.PLATE_LAYOUT;
    var v = layout && layout[side === 'R' ? 'right' : 'left'];
    if (!v) return { x: sx, y: sy };
    var sw = (layout && layout.sceneW) || 1000;
    var sh = (layout && layout.sceneH) || 760;
    var vy = layout && layout.viewY != null ? layout.viewY : v.y;
    var vh = layout && layout.viewH != null ? layout.viewH : v.h;
    return { x: v.x + (sx / sw) * v.w, y: vy + (sy / sh) * vh };
  }

  function stageShot(app, kind, seed) {
    if (!app) return;
    var id = clampScene(seed);

    if (kind === 'atlas') {
      app.campaign = TT.defaultCampaign();
      var atlasScenes = [1, 2, 3, 5, 6, 9, 10, 14];
      for (var i = 0; i < atlasScenes.length; i++) {
        var stA = freshState(app, atlasScenes[i]);
        var modeA = i % 3 === 0 ? 'bank' : (i % 3 === 1 ? 'lens' : 'clean');
        playClear(stA, modeA);
        TT.recordClear(app.campaign, stA);
      }
      app.screen = 'atlas';
      app.atlasIndex = id - 1;
      return;
    }

    if (kind === 'settlement') {
      app.campaign = TT.defaultCampaign();
      for (var s = 1; s <= 18; s++) {
        var stS = freshState(app, s);
        var idx = s - 1;
        var modeS = idx % 4 === 0 ? 'bank' : (idx % 4 === 2 ? 'lens' : 'clean');
        playClear(stS, modeS);
        TT.recordClear(app.campaign, stS);
      }
      app.screen = 'settlement';
      return;
    }

    if (kind === 'reward') {
      var stR = freshState(app, id);
      TT.bankLens(stR);
      clickUnfound(stR, 0);
      if (stR) stR.elapsedMs = 47000;
      app.sceneElapsed = 47000;
      app.screen = 'reward';
      app.rewardAt = 0;
      return;
    }

    // 'play' (default): HARD TIMER mid-hunt, four flaws found, the
    // last one still flashing, loupe posed over the next flaw.
    var stP = freshState(app, id);
    if (stP && !stP.hardTimer && typeof TT.toggleHardTimer === 'function') {
      TT.toggleHardTimer(stP);
    }
    if (stP) stP.timerMsLeft = 73000;
    app.sceneElapsed = 47000;
    var found = clickUnfound(stP, 4);
    var last = found[found.length - 1];
    if (last) {
      var tNow = app.time || 0;
      app.flash = { diff: last, until: tNow + 450 };
      if (!app.bursts) app.bursts = [];
      app.bursts.push({ side: 'L', x: last.lx, y: last.ly, t0: tNow, color: '#ffb02e' });
    }
    var next = firstUnfound(stP);
    if (next) {
      var cv = toCanvas('L', next.lx, next.ly);
      app.loupePose = { show: true, x: cv.x, y: cv.y };
    }
    app.screen = 'play';
  }

  TT.stageShot = stageShot;
})();
