// Twin Tide difference generation: from the authored left print, build
// the right print by applying exactly 8 typed mutations - 2 recolors and
// 1 each of missing, added, moved, rotated, scaled, flipped. Every diff
// centre is the mutated object's own centre on each plate (moved diffs
// carry separate left/right centres), centres stay at least 100 units
// apart, and a mutation is only applied to objects whose TYPE_INFO makes
// it visible (spin for rotation, asym for a mirror flip).
(function (g) {
  'use strict';
  var TT = g.TT = g.TT || {};

  TT.MUTATION_KINDS = ['color', 'missing', 'added', 'moved', 'rotated', 'scaled', 'flipped'];
  TT.DIFF_RADIUS = 64;

  var MIN_SPACING = 100;
  var KIND_LABEL = {
    color: ' recolored',
    missing: ' vanished',
    moved: ' shifted',
    rotated: ' turned',
    scaled: ' resized',
    flipped: ' mirrored'
  };

  function clone(obj) {
    var out = {};
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
    }
    return out;
  }

  function dist(x1, y1, x2, y2) {
    var dx = x1 - x2, dy = y1 - y2;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function minDistToCentres(x, y, centres) {
    var best = Infinity;
    for (var i = 0; i < centres.length; i++) {
      var d = dist(x, y, centres[i].x, centres[i].y);
      if (d < best) best = d;
    }
    return best;
  }

  function shuffle(rng, arr) {
    if (typeof TT.shuffle === 'function') {
      var r = TT.shuffle(rng, arr);
      return r || arr;
    }
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function hexDist(a, b) {
    var na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
    var dr = ((na >> 16) & 255) - ((nb >> 16) & 255);
    var dg = ((na >> 8) & 255) - ((nb >> 8) & 255);
    var db = (na & 255) - (nb & 255);
    return dr * dr + dg * dg + db * db;
  }

  // Recolor target: the palette color furthest from the current one, so
  // the change always reads at thumbnail size.
  function otherColor(rng, type, current) {
    var palette = TT.TYPE_INFO[type].colors;
    var best = palette[0], bestD = -1;
    for (var i = 0; i < palette.length; i++) {
      if (palette[i] === current) continue;
      var d = hexDist(palette[i], current) + rng() * 400;
      if (d > bestD) { bestD = d; best = palette[i]; }
    }
    return best;
  }

  // Pick an unused object satisfying `ok`, at least MIN_SPACING from every
  // already-chosen centre, preferring the candidate farthest from them.
  function pickObject(rng, left, used, centres, ok) {
    var bestIdx = -1, bestScore = -1;
    for (var i = 0; i < left.length; i++) {
      if (used[i] || !ok(left[i])) continue;
      var md = minDistToCentres(left[i].x, left[i].y, centres);
      if (md < MIN_SPACING) continue;
      var score = md + rng() * 30;
      if (score > bestScore) { bestScore = score; bestIdx = i; }
    }
    return bestIdx;
  }

  function selectObjects(rng, left) {
    var plan = [
      { kind: 'rotated', ok: function (o) { return TT.TYPE_INFO[o.type].spin; } },
      { kind: 'flipped', ok: function (o) { return TT.TYPE_INFO[o.type].asym; } },
      { kind: 'color', ok: function () { return true; } },
      { kind: 'color', ok: function () { return true; } },
      { kind: 'missing', ok: function () { return true; } },
      { kind: 'moved', ok: function () { return true; } },
      { kind: 'scaled', ok: function () { return true; } }
    ];
    for (var attempt = 0; attempt < 40; attempt++) {
      var used = {}, centres = [], picks = {}, okAll = true;
      for (var p = 0; p < plan.length; p++) {
        var idx = pickObject(rng, left, used, centres, plan[p].ok);
        if (idx < 0) { okAll = false; break; }
        used[idx] = true;
        centres.push({ x: left[idx].x, y: left[idx].y });
        picks[plan[p].kind + ':' + p] = idx;
      }
      if (okAll) {
        var out = [];
        for (var q = 0; q < plan.length; q++) {
          out.push({ kind: plan[q].kind, idx: picks[plan[q].kind + ':' + q] });
        }
        return out;
      }
    }
    return null;
  }

  function findAddedSpot(rng, left, centres) {
    var types = Object.keys(TT.TYPE_INFO);
    var best = null, bestScore = -1;
    for (var t = 0; t < 220; t++) {
      var x = 70 + rng() * 860;
      var y = 70 + rng() * 630;
      var mdC = minDistToCentres(x, y, centres);
      if (mdC < MIN_SPACING) continue;
      var mdO = Infinity;
      for (var i = 0; i < left.length; i++) {
        var d = dist(x, y, left[i].x, left[i].y);
        if (d < mdO) mdO = d;
      }
      var score = mdC + mdO * 0.3 + rng() * 20;
      if (score > bestScore) {
        bestScore = score;
        best = { x: Math.round(x), y: Math.round(y), type: types[Math.floor(rng() * types.length)] };
      }
    }
    return best;
  }

  TT.buildScene = function (sceneId) {
    var meta = TT.sceneMeta(sceneId);
    var zone = TT.ZONES[meta.zoneIdx];
    var left = TT.buildObjects(sceneId);
    var rng = TT.makeRng((meta.seed ^ 2654435761) >>> 0);

    var entries = selectObjects(rng, left);
    var centres = entries.map(function (e) { return { x: left[e.idx].x, y: left[e.idx].y }; });
    var addedSpot = findAddedSpot(rng, left, centres);
    entries.push({ kind: 'added', spot: addedSpot });
    shuffle(rng, entries);

    var right = left.map(clone);
    var removedIds = {};
    var diffs = [];

    entries.forEach(function (entry, pos) {
      var id = pos + 1;
      var lx, ly, rx, ry, type, label;
      if (entry.kind === 'added') {
        var info = TT.TYPE_INFO[addedSpot.type];
        var extra = {
          id: 'extra-' + id,
          type: addedSpot.type,
          x: addedSpot.x,
          y: addedSpot.y,
          s: Math.round((0.85 + rng() * 0.35) * 100) / 100,
          rot: 0,
          flip: false,
          color: info.colors[Math.floor(rng() * info.colors.length)],
          accent: info.accents[Math.floor(rng() * info.accents.length)]
        };
        right.push(extra);
        lx = rx = extra.x;
        ly = ry = extra.y;
        type = extra.type;
        label = 'extra ' + info.label;
      } else {
        var src = left[entry.idx];
        var dst = right[entry.idx];
        lx = rx = src.x;
        ly = ry = src.y;
        type = src.type;
        label = TT.TYPE_INFO[type].label + KIND_LABEL[entry.kind];
        if (entry.kind === 'color') {
          dst.color = otherColor(rng, type, src.color);
        } else if (entry.kind === 'missing') {
          removedIds[src.id] = true;
        } else if (entry.kind === 'moved') {
          var ang = rng() * Math.PI * 2;
          var mag = 40 + rng() * 20;
          rx = Math.max(46, Math.min(954, Math.round(src.x + Math.cos(ang) * mag)));
          ry = Math.max(46, Math.min(722, Math.round(src.y + Math.sin(ang) * mag)));
          if (dist(lx, ly, rx, ry) < 28) {
            rx = Math.max(46, Math.min(954, lx + (lx < 500 ? 44 : -44)));
            ry = ly;
          }
          dst.x = rx;
          dst.y = ry;
        } else if (entry.kind === 'rotated') {
          var delta = (rng() < 0.5 ? -1 : 1) * (30 + Math.round(rng() * 30));
          if (Math.abs(Math.abs(delta) - 45) < 7) delta += delta > 0 ? 18 : -18;
          dst.rot = src.rot + delta;
        } else if (entry.kind === 'scaled') {
          var factor = src.s > 1.2 ? 0.58 + rng() * 0.08
            : (rng() < 0.5 ? 0.58 + rng() * 0.08 : 1.42 + rng() * 0.18);
          dst.s = Math.round(src.s * factor * 100) / 100;
        } else if (entry.kind === 'flipped') {
          dst.flip = !src.flip;
        }
      }
      diffs.push({
        id: id, kind: entry.kind, type: type, label: label,
        lx: lx, ly: ly, rx: rx, ry: ry, r: TT.DIFF_RADIUS
      });
    });

    right = right.filter(function (o) { return !removedIds[o.id]; });
    return { meta: meta, zone: zone, left: left, right: right, diffs: diffs };
  };

  // Radius hit test in scene coordinates. The caller has already removed
  // the right plate's shown slide offset, so each side tests against its
  // own centres. Returns the nearest diff within its radius, or null.
  TT.diffAt = function (scene, side, x, y) {
    var best = null, bestD2 = Infinity;
    for (var i = 0; i < scene.diffs.length; i++) {
      var d = scene.diffs[i];
      var cx = side === 'R' ? d.rx : d.lx;
      var cy = side === 'R' ? d.ry : d.ly;
      var dx = x - cx, dy = y - cy;
      var d2 = dx * dx + dy * dy;
      if (d2 <= d.r * d.r && d2 < bestD2) { bestD2 = d2; best = d; }
    }
    return best;
  };
})(typeof window !== 'undefined' ? window : globalThis);
