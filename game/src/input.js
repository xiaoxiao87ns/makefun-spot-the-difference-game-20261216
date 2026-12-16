(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  // Mouse/keyboard translation into app actions. The canvas backing
  // store is 1280x720 while its CSS size may differ, so pointer events
  // are rescaled through the element rect. Plate clicks are converted
  // to plate-local scene coordinates: for the right (tide) plate the
  // local x already includes the shown plate offset, because
  // render-plates draws a scene point at (sx + plateShown) - the
  // inverse mapping therefore hands clickAt exactly the coordinate
  // its hit test expects. Hover is stored in canvas coordinates.

  function canvasPoint(canvas, e) {
    var r = canvas.getBoundingClientRect();
    if (!r || !r.width || !r.height) return { x: 0, y: 0 };
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height)
    };
  }

  function plateRect(side) {
    if (typeof TT.plateView === 'function') return TT.plateView(side);
    var layout = TT.PLATE_LAYOUT;
    var p = layout && layout[side === 'R' ? 'right' : 'left'];
    if (p) {
      return {
        x: p.x,
        y: layout.viewY != null ? layout.viewY : p.y,
        w: p.w,
        h: layout.viewH != null ? layout.viewH : p.h
      };
    }
    return side === 'R'
      ? { x: 693, y: 140, w: 563, h: 380 }
      : { x: 24, y: 140, w: 563, h: 380 };
  }

  function sceneSize() {
    var layout = TT.PLATE_LAYOUT;
    return {
      w: (layout && layout.sceneW) || 1000,
      h: (layout && layout.sceneH) || 760
    };
  }

  function inRect(px, py, r) {
    return !!r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function plateHit(px, py) {
    var size = sceneSize();
    var sides = ['L', 'R'];
    for (var i = 0; i < sides.length; i++) {
      var v = plateRect(sides[i]);
      if (inRect(px, py, v)) {
        return {
          side: sides[i],
          x: ((px - v.x) / v.w) * size.w,
          y: ((py - v.y) / v.h) * size.h
        };
      }
    }
    return null;
  }

  function hudButtons() {
    if (typeof TT.hudButtonRects === 'function') return TT.hudButtonRects();
    return TT.HUD_BUTTONS || [];
  }

  // Named actions shared by HUD buttons, screen buttons and keys.
  function dispatch(app, name, btn) {
    var key = String(name || '').toLowerCase();
    if (key === 'loupe' || key === 'lens') { if (app.useLens) app.useLens(); return true; }
    if (key === 'seal' || key === 'bank') { if (app.bankLens) app.bankLens(); return true; }
    if (key === 'timer' || key === 'mode' || key === 'hardtimer') {
      if (app.toggleHardTimer) app.toggleHardTimer();
      return true;
    }
    if (key === 'pause') { if (app.togglePause) app.togglePause(); return true; }
    if (key === 'next') { if (app.nextScene) app.nextScene(); return true; }
    if (key === 'atlas') { app.screen = 'atlas'; return true; }
    if (key === 'mute') { if (TT.toggleMute) TT.toggleMute(); return true; }
    if (key === 'start' || key === 'play') {
      if (app.startScene) app.startScene((app.atlasIndex || 0) + 1);
      return true;
    }
    if (/^\d+$/.test(key)) {
      if (app.startScene) app.startScene(parseInt(key, 10));
      return true;
    }
    if (btn && btn.scene && app.startScene) { app.startScene(btn.scene); return true; }
    return false;
  }

  function runButton(app, btn) {
    if (!btn) return false;
    if (typeof btn.action === 'function') { btn.action(); return true; }
    if (typeof btn.onClick === 'function') { btn.onClick(); return true; }
    if (typeof btn.run === 'function') { btn.run(); return true; }
    if (typeof btn.click === 'function') { btn.click(); return true; }
    var name = null;
    if (typeof btn.action === 'string') name = btn.action;
    else if (typeof btn.id === 'string') name = btn.id;
    else if (typeof btn.name === 'string') name = btn.name;
    if (name) return dispatch(app, name, btn);
    if (btn.scene && app.startScene) { app.startScene(btn.scene); return true; }
    return false;
  }

  function wrapAtlas(i) {
    var n = 24;
    return ((i % n) + n) % n;
  }

  function toggleFullscreen(canvas) {
    try {
      if (typeof document === 'undefined') return;
      if (document.fullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen();
      } else if (canvas && canvas.requestFullscreen) {
        canvas.requestFullscreen();
      } else if (document.documentElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      }
    } catch (err) {
      // Fullscreen is best-effort; a refusal must never break play.
    }
  }

  function attachInput(app) {
    var canvas = app && app.canvas;
    if (!canvas || typeof canvas.addEventListener !== 'function') return;

    canvas.addEventListener('pointermove', function (e) {
      var p = canvasPoint(canvas, e);
      app.hover = { x: p.x, y: p.y };
    });
    canvas.addEventListener('pointerleave', function () {
      app.hover = null;
    });
    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    canvas.addEventListener('pointerdown', function (e) {
      var p = canvasPoint(canvas, e);
      app.hover = { x: p.x, y: p.y };

      // 1) Screen buttons registered by the current screen renderer.
      var btns = app.screenButtons || [];
      for (var i = 0; i < btns.length; i++) {
        if (inRect(p.x, p.y, btns[i])) { runButton(app, btns[i]); return; }
      }
      if (app.screen !== 'play') return;

      // 2) HUD buttons: UV loupe / seal unread / timer / pause.
      var rects = hudButtons();
      for (var j = 0; j < rects.length; j++) {
        if (inRect(p.x, p.y, rects[j])) { dispatch(app, rects[j].id, rects[j]); return; }
      }

      // 3) The plates themselves.
      var hit = plateHit(p.x, p.y);
      if (hit && app.onPlateClick) app.onPlateClick(hit.side, { x: hit.x, y: hit.y });
    });

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var k = e.key || '';
        if (k === 'Tab') {
          e.preventDefault();
          if (app.nextScene) app.nextScene();
          return;
        }
        var lk = k.length === 1 ? k.toLowerCase() : k;
        if (lk === 'l') { if (app.useLens) app.useLens(); return; }
        if (lk === 'b') { if (app.bankLens) app.bankLens(); return; }
        if (lk === 't') { if (app.toggleHardTimer) app.toggleHardTimer(); return; }
        if (k === 'Escape' || lk === 'p') { if (app.togglePause) app.togglePause(); return; }
        if (lk === 'm') { if (TT.toggleMute) TT.toggleMute(); return; }
        if (lk === 'f') { toggleFullscreen(canvas); return; }

        if (app.screen === 'atlas') {
          var idx = app.atlasIndex || 0;
          if (k === 'ArrowLeft') { e.preventDefault(); app.atlasIndex = wrapAtlas(idx - 1); }
          else if (k === 'ArrowRight') { e.preventDefault(); app.atlasIndex = wrapAtlas(idx + 1); }
          else if (k === 'ArrowUp') { e.preventDefault(); app.atlasIndex = wrapAtlas(idx - 4); }
          else if (k === 'ArrowDown') { e.preventDefault(); app.atlasIndex = wrapAtlas(idx + 4); }
          else if (k === 'Enter') {
            e.preventDefault();
            if (app.startScene) app.startScene(app.atlasIndex + 1);
          }
          return;
        }
        if (k === 'Enter') {
          if (app.screen === 'reward' && app.nextScene) {
            e.preventDefault();
            app.nextScene();
          } else if (app.screen === 'title' && app.startScene) {
            e.preventDefault();
            app.startScene(1);
          }
        }
      });
    }
  }

  TT.attachInput = attachInput;
  TT.setupInput = attachInput;
})();
