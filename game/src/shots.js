// Screenshot staging: ?shot=kind&seed=n poses the app mid-game for
// capture (live hunt, atlas, reward card, settlement) by driving the
// real rules functions, so every pose satisfies the game's arithmetic.
(function (g) {
  'use strict';
  var TT = g.TT = g.TT || {};

  function clampScene(seed) {
    var n = parseInt(seed, 10);
    return isFinite(n) ? Math.max(1, Math.min(24, n)) : 11;
  }
  function startScene(app, id) {
    if (app && typeof app.startScene === 'function') { app.startScene(id); return app.state; }
    if (!app) return null;
    app.state = TT.newSceneState(id); app.screen = 'play'; app.atlasIndex = id - 1;
    return app.state;
  }
  // Click the first `count` unfound flaws on the left plate, settling
  // the tide-plate after each find like real play.
  function clickSome(st, count) {
    var done = 0;
    if (!st || !st.scene) return 0;
    for (var i = 0; i < st.scene.diffs.length && done < count; i++) {
      var d = st.scene.diffs[i];
      if (st.found[d.id]) continue;
      if (TT.clickAt(st, 'L', d.lx, d.ly, 0).result === 'find') done++;
      TT.settlePlate(st);
    }
    return done;
  }
  // Play a scene out (clean / lens spent / lens banked) and record it.
  function playAndRecord(app, id, mode) {
    var st = startScene(app, id);
    if (!st) return null;
    if (mode === 'bank') TT.bankLens(st); else if (mode === 'lens') TT.useLens(st);
    clickSome(st, 8);
    TT.recordClear(app.campaign, st);
    return st;
  }

  TT.stageShot = function (app, kind, seed) {
    if (!app) return;
    var id = clampScene(seed), st = null, i, d;
    if (kind === 'atlas') {
      app.campaign = TT.defaultCampaign();
      var doneIds = [1, 2, 3, 5, 6, 9, 10, 14];
      for (i = 0; i < doneIds.length; i++) {
        playAndRecord(app, doneIds[i], i % 3 === 0 ? 'bank' : (i % 3 === 1 ? 'lens' : 'clean'));
      }
      startScene(app, id);
      app.screen = 'atlas'; app.atlasIndex = id - 1;
      return;
    }
    if (kind === 'settlement') {
      app.campaign = TT.defaultCampaign();
      for (i = 1; i <= 18; i++) {
        playAndRecord(app, i, i % 4 === 0 ? 'bank' : (i % 4 === 2 ? 'lens' : 'clean'));
      }
      startScene(app, id);
      app.screen = 'settlement';
      return;
    }
    if (kind === 'reward') {
      st = startScene(app, id);
      if (st) { TT.bankLens(st); clickSome(st, 8); TT.recordClear(app.campaign, st); }
      app.screen = 'reward'; app.rewardAt = 0;
      return;
    }
    // 'play' (default for unknown kinds): HARD TIMER hunt under way,
    // four flaws found, 1:13 left on the countdown.
    app.hardTimer = true;
    st = startScene(app, id);
    if (st) {
      st.hardTimer = true; st.timerMsLeft = 73000; app.sceneElapsed = 47000;
      clickSome(st, 4);
      var lastId = st.foundOrder[st.foundOrder.length - 1];
      for (i = 0; i < st.scene.diffs.length; i++) if (st.scene.diffs[i].id === lastId) d = st.scene.diffs[i];
      if (d) {
        app.flash = { diff: d, until: (app.time || 0) + 450 };
        (app.bursts = app.bursts || []).push({ side: 'L', x: d.lx, y: d.ly, t0: app.time || 0, color: '#ffb02e' });
      }
    }
    app.screen = 'play';
  };
})(typeof window !== 'undefined' ? window : globalThis);
