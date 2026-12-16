// Twin Tide input: translates pointer and keyboard events on the 1280x720
// stage into app actions. The canvas is CSS-scaled to the window, so
// client coordinates are mapped through the element's bounding rect.
// During play, clicks route to the HUD buttons (lens / bank / timer /
// pause) or to a plate; on menu screens they hit the button rects the
// screen painter registered in app.screenButtons.
(function (g) {
  'use strict';
  var TT = g.TT = g.TT || {};

  function unlock() {
    if (typeof TT.unlockAudio === 'function') TT.unlockAudio();
  }

  function clickSfx() {
    if (typeof TT.sfx === 'function') TT.sfx('click');
  }

  function inRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function toggleFullscreen() {
    try {
      if (typeof document === 'undefined') return;
      if (document.fullscreenElement) {
        var p = document.exitFullscreen && document.exitFullscreen();
        if (p && p.catch) p.catch(function () {});
      } else {
        var el = document.documentElement;
        var q = el && el.requestFullscreen && el.requestFullscreen();
        if (q && q.catch) q.catch(function () {});
      }
    } catch (e) { /* fullscreen is decoration; never break play */ }
  }

  function nextSequential(app) {
    return app.state ? (app.state.sceneId % 24) + 1 : app.nextScene();
  }

  function screenButton(app, id) {
    if (id === 'play') app.startScene(app.nextScene());
    else if (id === 'atlas') app.screen = 'atlas';
    else if (id === 'settlement') app.screen = 'settlement';
    else if (id === 'title') app.screen = 'title';
    else if (id === 'next') app.startScene(nextSequential(app));
    else if (id === 'resume') app.screen = 'play';
    else if (id === 'restart') { if (app.state) app.startScene(app.state.sceneId); }
    else if (id.indexOf('scene-') === 0) {
      var n = parseInt(id.slice(6), 10);
      if (n >= 1 && n <= 24) app.startScene(n);
    }
  }

  TT.attachInput = function (app) {
    var canvas = app.canvas;
    if (!canvas || canvas.__ttWired) return;
    canvas.__ttWired = true;

    function toStage(e) {
      var r = canvas.getBoundingClientRect();
      var w = Math.max(1, r.width), h = Math.max(1, r.height);
      return {
        x: (e.clientX - r.left) * canvas.width / w,
        y: (e.clientY - r.top) * canvas.height / h
      };
    }

    function plateAt(px, py) {
      var lay = TT.playLayout();
      var sc = TT.plateToScene(lay, 'L', px, py);
      if (sc) return { side: 'L', sc: sc };
      sc = TT.plateToScene(lay, 'R', px, py);
      if (sc) return { side: 'R', sc: sc };
      return null;
    }

    canvas.addEventListener('pointerdown', function (e) {
      unlock();
      var p = toStage(e);
      if (app.screen === 'play') {
        var lay = TT.playLayout();
        if (inRect(p.x, p.y, lay.lensBtn)) { app.useLens(); return; }
        if (inRect(p.x, p.y, lay.bankBtn)) { app.bankLens(); return; }
        if (inRect(p.x, p.y, lay.timerBtn)) { app.toggleHardTimer(); return; }
        if (inRect(p.x, p.y, lay.pauseBtn)) { app.togglePause(); return; }
        var hit = plateAt(p.x, p.y);
        if (hit) app.onPlateClick(hit.side, hit.sc);
        return;
      }
      for (var i = app.screenButtons.length - 1; i >= 0; i--) {
        var b = app.screenButtons[i];
        if (inRect(p.x, p.y, b)) {
          screenButton(app, b.id);
          clickSfx();
          return;
        }
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (app.screen !== 'play') { app.hover = null; return; }
      var p = toStage(e);
      var hit = plateAt(p.x, p.y);
      app.hover = hit ? { side: hit.side, x: hit.sc.x, y: hit.sc.y } : null;
    });

    canvas.addEventListener('pointerleave', function () { app.hover = null; });

    var doc = (typeof window !== 'undefined' && window.addEventListener) ? window : canvas;
    doc.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      unlock();
      var k = e.key || '';
      var lk = k.length === 1 ? k.toLowerCase() : k;

      if (lk === 'Tab') {
        e.preventDefault();
        app.startScene(nextSequential(app));
        return;
      }
      if (app.screen === 'atlas' && k.indexOf('Arrow') === 0) {
        e.preventDefault();
        var d = (k === 'ArrowLeft') ? -1 : (k === 'ArrowRight') ? 1 :
          (k === 'ArrowUp') ? -4 : 4;
        app.atlasIndex = ((app.atlasIndex + d) % 24 + 24) % 24;
        return;
      }
      if (k === 'Enter') {
        if (app.screen === 'atlas') app.startScene(app.atlasIndex + 1);
        else if (app.screen === 'title') app.startScene(app.nextScene());
        else if (app.screen === 'reward') app.startScene(nextSequential(app));
        return;
      }
      if (k === 'Escape') {
        if (app.screen === 'play' || app.screen === 'pause') app.togglePause();
        else if (app.screen === 'atlas' || app.screen === 'settlement') app.screen = 'title';
        else if (app.screen === 'reward') app.screen = 'atlas';
        return;
      }
      if (lk === 'p') {
        if (app.screen === 'play' || app.screen === 'pause') app.togglePause();
      } else if (lk === 'l') {
        if (app.screen === 'play') app.useLens();
      } else if (lk === 'b') {
        if (app.screen === 'play') app.bankLens();
      } else if (lk === 't') {
        app.toggleHardTimer();
      } else if (lk === 'm') {
        if (typeof TT.toggleMute === 'function' && !TT.toggleMute()) clickSfx();
      } else if (lk === 'f') {
        toggleFullscreen();
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
