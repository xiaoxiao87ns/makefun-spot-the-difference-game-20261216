// Twin Tide difference generation: 8 flaws per scene from 7 typed mutations.
// Per scene the plan is fixed: two colour changes plus one each of missing,
// added, moved, rotated, scaled and flipped (8 x 24 = 192 across the game).
// Mutation targets are picked from the large, well-spaced objects first so
// every flaw reads at thumbnail size; centres stay at least 100 plate units
// apart on the left print, and the hit radius stays clickable from either
// plate even while the right plate is slid.

var TT = globalThis.TT || (globalThis.TT = {});

TT.MUTATION_KINDS = ['color', 'missing', 'added', 'moved', 'rotated', 'scaled', 'flipped'];
TT.DIFFS_PER_SCENE = 8;

// -------------------------------------------------------------- rng fallback
// scenes.js exports TT.rngFor; reuse it when present, otherwise fall back to
// the rng.js factory shapes and finally to a local mulberry32.
function dgMulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dgWrapNext(next) {
  return {
    next: next,
    range: function (lo, hi) { return lo + next() * (hi - lo); },
    int: function (lo, hi) { return Math.floor(lo + next() * ((hi - lo) + 1)); },
    pick: function (arr) { return arr[Math.floor(next() * arr.length)]; }
  };
}

function dgAdaptRng(raw) {
  if (!raw) return null;
  if (typeof raw === 'function') return dgWrapNext(raw);
  if (typeof raw === 'object') {
    if (typeof raw.next === 'function') return dgWrapNext(function () { return raw.next(); });
    if (typeof raw.random === 'function') return dgWrapNext(function () { return raw.random(); });
    if (typeof raw.float === 'function') return dgWrapNext(function () { return raw.float(); });
    if (typeof raw.range === 'function') {
      var base = dgWrapNext(function () { return raw.range(0, 1); });
      return {
        next: base.next,
        range: function (lo, hi) { return raw.range(lo, hi); },
        int: (typeof raw.int === 'function')
          ? function (lo, hi) { return raw.int(lo, hi); } : base.int,
        pick: (typeof raw.pick === 'function')
          ? function (arr) { return raw.pick(arr); } : base.pick
      };
    }
  }
  return null;
}

function dgRngFor(seed) {
  var s = (seed >>> 0) || 1;
  if (typeof TT.rngFor === 'function') {
    try {
      var shared = TT.rngFor(s);
      if (shared && typeof shared.next === 'function') return shared;
    } catch (err) { /* fall through to local shapes */ }
  }
  var factories = [];
  if (typeof TT.makeRng === 'function') factories.push(TT.makeRng);
  if (typeof TT.createRng === 'function') factories.push(TT.createRng);
  if (typeof TT.makeRandom === 'function') factories.push(TT.makeRandom);
  if (typeof TT.createRandom === 'function') factories.push(TT.createRandom);
  if (typeof TT.mulberry32 === 'function') factories.push(TT.mulberry32);
  if (typeof TT.RNG === 'function') factories.push(TT.RNG);
  for (var i = 0; i < factories.length; i++) {
    try {
      var adapted = dgAdaptRng(factories[i](s));
      if (adapted) return adapted;
    } catch (err) { /* try the next factory shape */ }
  }
  return dgWrapNext(dgMulberry32(s));
}

// ------------------------------------------------------------------- helpers
var FALLBACK_NOUNS = {
  boat: 'boat', sailboat: 'sailboat', crate: 'crate', barrel: 'barrel',
  buoy: 'buoy', gull: 'gull', flag: 'flag', net: 'net', stall: 'market stall',
  lantern: 'lantern', lighthouse: 'lighthouse', umbrella: 'umbrella',
  bucket: 'bucket', basket: 'basket', signpost: 'signpost', wheel: 'wheel',
  cloud: 'cloud', anchor: 'anchor', rope: 'rope coil', fish: 'fish',
  house: 'house', lamp: 'lamp', star: 'star', moon: 'moon'
};
var FALLBACK_COLORS = ['#e63946', '#2a9d8f', '#f4a261', '#4361ee', '#9b5de5', '#e9c46a', '#ef476f', '#06d6a0'];

function nounFor(type) {
  if (TT.TYPE_INFO && TT.TYPE_INFO[type] && TT.TYPE_INFO[type].noun) return TT.TYPE_INFO[type].noun;
  return FALLBACK_NOUNS[type] || String(type);
}

function colorsFor(type) {
  if (TT.TYPE_INFO && TT.TYPE_INFO[type] && TT.TYPE_INFO[type].colors) return TT.TYPE_INFO[type].colors;
  return FALLBACK_COLORS;
}

function isRotatable(obj) {
  if (TT.TYPE_INFO && TT.TYPE_INFO[obj.type]) return !!TT.TYPE_INFO[obj.type].rotatable;
  return ['gull', 'flag', 'sailboat', 'boat', 'signpost', 'wheel', 'umbrella', 'lantern', 'cloud', 'fish', 'bucket', 'basket', 'star', 'moon'].indexOf(obj.type) >= 0;
}

function isFlippable(obj) {
  if (TT.TYPE_INFO && TT.TYPE_INFO[obj.type]) return !!TT.TYPE_INFO[obj.type].flippable;
  return ['sailboat', 'flag', 'gull', 'signpost', 'umbrella', 'boat', 'lantern', 'fish', 'cloud', 'stall', 'lighthouse', 'house', 'lamp', 'moon'].indexOf(obj.type) >= 0;
}

// Hit radius: generous enough for a finger tap, capped at 66 so a click a
// full plate-slide away from the centre still honestly misses.
TT.radiusFor = function (scale) {
  var r = Math.round(58 + (Number(scale) || 1) * 4);
  if (r < 60) r = 60;
  if (r > 66) r = 66;
  return r;
};

function descFor(kind, type) {
  var noun = nounFor(type);
  if (kind === 'color') return noun + ' recolored';
  if (kind === 'missing') return noun + ' missing';
  if (kind === 'added') return 'extra ' + noun;
  if (kind === 'moved') return noun + ' shifted';
  if (kind === 'rotated') return noun + ' turned';
  if (kind === 'scaled') return noun + ' resized';
  if (kind === 'flipped') return noun + ' mirrored';
  return noun;
}

function dist2(ax, ay, bx, by) {
  var dx = ax - bx;
  var dy = ay - by;
  return dx * dx + dy * dy;
}

// ------------------------------------------------------------ target picking
function pickTargets(rng, objects) {
  var pool = objects.filter(function (o) {
    return o && o.x >= 68 && o.x <= 932 && o.y >= 66 && o.y <= 694;
  });
  // Prefer the hero and the large subjects, with seeded jitter so repeated
  // scenes do not always flaw the same objects.
  var scored = pool.map(function (o) {
    return {
      obj: o,
      score: (o.hero ? 130 : 0) + (Number(o.scale) || 1) * 45 + rng.next() * 35
    };
  });
  scored.sort(function (a, b) { return b.score - a.score; });
  var ranked = scored.map(function (p) { return p.obj; });

  var used = {};
  var picked = [];
  function farEnough(obj, minDist) {
    for (var i = 0; i < picked.length; i++) {
      if (dist2(obj.x, obj.y, picked[i].x, picked[i].y) < minDist * minDist) return false;
    }
    return true;
  }
  function tryPick(eligible, dists) {
    for (var d = 0; d < dists.length; d++) {
      for (var i = 0; i < ranked.length; i++) {
        var cand = ranked[i];
        if (used[cand.id]) continue;
        if (!eligible(cand)) continue;
        if (farEnough(cand, dists[d])) return cand;
      }
    }
    return null;
  }
  function pickFor(eligible) {
    var found = tryPick(eligible, [118, 108, 102, 100.5]);
    if (found) { used[found.id] = true; picked.push(found); return found; }
    // Last resort: the unused object farthest from everything picked.
    var best = null;
    var bestMin = -1;
    for (var i = 0; i < ranked.length; i++) {
      var cand = ranked[i];
      if (used[cand.id] || !eligible(cand)) continue;
      var minD = Infinity;
      for (var j = 0; j < picked.length; j++) {
        var dd = dist2(cand.x, cand.y, picked[j].x, picked[j].y);
        if (dd < minD) minD = dd;
      }
      if (minD > bestMin) { bestMin = minD; best = cand; }
    }
    if (best) { used[best.id] = true; picked.push(best); }
    return best;
  }

  var plan = [
    { kind: 'color', eligible: function () { return true; } },
    { kind: 'missing', eligible: function (o) { return (Number(o.scale) || 1) >= 0.9; } },
    { kind: 'moved', eligible: function () { return true; } },
    { kind: 'rotated', eligible: isRotatable },
    { kind: 'scaled', eligible: function () { return true; } },
    { kind: 'flipped', eligible: isFlippable },
    { kind: 'color', eligible: function () { return true; } }
  ];
  var chosen = [];
  plan.forEach(function (step) {
    var obj = pickFor(step.eligible);
    if (obj) chosen.push({ kind: step.kind, obj: obj });
  });
  return chosen;
}

function findAddedSpot(rng, objects, pickedObjs) {
  var best = null;
  var bestMin = -1;
  for (var t = 0; t < 400; t++) {
    var x = Math.round(rng.range(85, 915));
    var y = Math.round(rng.range(85, 685));
    var ok = true;
    var minPicked = Infinity;
    for (var i = 0; i < pickedObjs.length; i++) {
      var dd = dist2(x, y, pickedObjs[i].x, pickedObjs[i].y);
      if (dd < minPicked) minPicked = dd;
      if (dd < 115 * 115) { ok = false; break; }
    }
    if (!ok) {
      if (minPicked > bestMin) { bestMin = minPicked; best = { x: x, y: y }; }
      continue;
    }
    var minObj = Infinity;
    for (var j = 0; j < objects.length; j++) {
      var od = dist2(x, y, objects[j].x, objects[j].y);
      if (od < minObj) minObj = od;
    }
    if (minObj >= 55 * 55) return { x: x, y: y };
    if (minPicked > bestMin) { bestMin = minPicked; best = { x: x, y: y }; }
  }
  return best || { x: 500, y: 380 };
}

function findMovedTarget(rng, obj, avoidObjs) {
  var best = null;
  var bestMin = -1;
  for (var t = 0; t < 24; t++) {
    var ang = rng.next() * Math.PI * 2;
    var len = rng.range(65, 105);
    var nx = Math.round(obj.x + Math.cos(ang) * len);
    var ny = Math.round(obj.y + Math.sin(ang) * len);
    if (nx < 62 || nx > 938 || ny < 62 || ny > 698) continue;
    var minD = Infinity;
    for (var i = 0; i < avoidObjs.length; i++) {
      var dd = dist2(nx, ny, avoidObjs[i].x, avoidObjs[i].y);
      if (dd < minD) minD = dd;
    }
    if (minD >= 102 * 102) return { x: nx, y: ny };
    if (minD > bestMin) { bestMin = minD; best = { x: nx, y: ny }; }
  }
  if (best) return best;
  var cx = obj.x < 500 ? obj.x + 70 : obj.x - 70;
  var cy = obj.y < 380 ? obj.y + 70 : obj.y - 70;
  return {
    x: Math.max(62, Math.min(938, cx)),
    y: Math.max(62, Math.min(698, cy))
  };
}

// ----------------------------------------------------------------- makeDiffs
TT.makeDiffs = function (scene) {
  var objects = [];
  if (scene && scene.objects && scene.objects.length) objects = scene.objects;
  else if (scene && scene.left && scene.left.length) objects = scene.left;
  else if (scene && typeof TT.buildObjects === 'function') {
    objects = TT.buildObjects(scene && (scene.id || scene.sceneId) ? (scene.id || scene.sceneId) : scene);
  }
  if (!objects || !objects.length) return [];

  var seed = (scene && typeof scene.seed === 'number' ? scene.seed : 1) >>> 0;
  var zoneIdx = (scene && typeof scene.zoneIdx === 'number') ? scene.zoneIdx : 0;
  var rng = dgRngFor((seed ^ 0xD1FF5E) >>> 0);

  var chosen = pickTargets(rng, objects);
  var pickedObjs = chosen.map(function (c) { return c.obj; });

  // The added flaw: a new subject on a quiet patch of the left print.
  var addedSpot = findAddedSpot(rng, objects, pickedObjs);
  var addedPool = (TT.ZONE_TYPE_POOLS && TT.ZONE_TYPE_POOLS[zoneIdx]) || TT.OBJECT_TYPES || Object.keys(FALLBACK_NOUNS);
  var addedType = addedPool[rng.int(0, addedPool.length - 1)];

  var entries = [];
  chosen.forEach(function (c) {
    var o = c.obj;
    var entry = {
      kind: c.kind,
      type: o.type,
      objectId: o.id,
      lx: o.x,
      ly: o.y,
      rx: o.x,
      ry: o.y,
      scale: Number(o.scale) || 1,
      extraObject: null
    };
    if (c.kind === 'color') {
      var options = colorsFor(o.type).filter(function (col) { return col !== o.color; });
      if (!options.length) options = FALLBACK_COLORS.filter(function (col) { return col !== o.color; });
      entry.toColor = options[rng.int(0, options.length - 1)];
    } else if (c.kind === 'moved') {
      var avoid = pickedObjs.filter(function (p) { return p.id !== o.id; });
      avoid.push({ x: addedSpot.x, y: addedSpot.y });
      var target = findMovedTarget(rng, o, avoid);
      entry.rx = target.x;
      entry.ry = target.y;
    } else if (c.kind === 'rotated') {
      var dir = rng.next() < 0.5 ? -1 : 1;
      var baseRot = typeof o.rot === 'number' ? o.rot : (typeof o.rotation === 'number' ? o.rotation : 0);
      entry.toRot = Math.round((baseRot + dir * (35 + rng.next() * 35)) * 10) / 10;
    } else if (c.kind === 'scaled') {
      var factor = rng.next() < 0.5
        ? (0.55 + rng.next() * 0.15)
        : (1.45 + rng.next() * 0.35);
      entry.toScale = Math.round((Number(o.scale) || 1) * factor * 100) / 100;
    }
    entries.push(entry);
  });

  entries.push({
    kind: 'added',
    type: addedType,
    objectId: null,
    lx: addedSpot.x,
    ly: addedSpot.y,
    rx: addedSpot.x,
    ry: addedSpot.y,
    scale: rng.range(0.95, 1.5),
    extraObject: null
  });

  // Seeded shuffle so the flaw order varies by scene, then stable ids.
  for (var i = entries.length - 1; i > 0; i--) {
    var j = Math.floor(rng.next() * (i + 1));
    var tmp = entries[i]; entries[i] = entries[j]; entries[j] = tmp;
  }

  var diffs = entries.map(function (entry, idx) {
    var desc = descFor(entry.kind, entry.type);
    var diff = {
      id: idx,
      kind: entry.kind,
      type: entry.type,
      desc: desc,
      label: desc,
      text: desc,
      lx: entry.lx,
      ly: entry.ly,
      rx: entry.rx,
      ry: entry.ry,
      r: TT.radiusFor(entry.scale),
      objectId: entry.objectId
    };
    if (entry.kind === 'color') { diff.toColor = entry.toColor; diff.color = entry.toColor; }
    if (entry.kind === 'moved') { diff.toX = entry.rx; diff.toY = entry.ry; }
    if (entry.kind === 'rotated') { diff.toRot = entry.toRot; diff.rotation = entry.toRot; }
    if (entry.kind === 'scaled') { diff.toScale = entry.toScale; }
    if (entry.kind === 'added') {
      var extraColor = rng.pick(colorsFor(entry.type));
      diff.extraObject = {
        id: 'extra-' + idx,
        type: entry.type,
        x: entry.lx,
        y: entry.ly,
        scale: Math.round(entry.scale * 100) / 100,
        seed: rng.int(1, 999999999),
        variant: rng.int(0, 2),
        rot: 0,
        rotation: 0,
        flip: false,
        mirrored: false,
        color: extraColor,
        tint: extraColor,
        hero: false
      };
    }
    return diff;
  });
  return diffs;
};
TT.buildDiffs = TT.makeDiffs;
TT.generateDiffs = TT.makeDiffs;
TT.makeDifferences = TT.makeDiffs;

// ----------------------------------------------------------- apply mutations
TT.applyMutations = function (left, diffs) {
  var byObject = {};
  var extras = [];
  (diffs || []).forEach(function (d) {
    if (d.kind === 'added') {
      if (d.extraObject) extras.push(d.extraObject);
    } else if (d.objectId) {
      byObject[d.objectId] = d;
    }
  });
  var right = [];
  (left || []).forEach(function (o) {
    var d = byObject[o.id];
    if (!d) { right.push(o); return; }
    if (d.kind === 'missing') return;
    var copy = {};
    Object.keys(o).forEach(function (k) { copy[k] = o[k]; });
    if (d.kind === 'color') {
      copy.color = d.toColor || d.color;
      copy.tint = copy.color;
    } else if (d.kind === 'moved') {
      copy.x = d.rx;
      copy.y = d.ry;
    } else if (d.kind === 'rotated') {
      copy.rot = d.toRot;
      copy.rotation = d.toRot;
    } else if (d.kind === 'scaled') {
      copy.scale = d.toScale;
    } else if (d.kind === 'flipped') {
      copy.flip = true;
      copy.mirrored = true;
    }
    right.push(copy);
  });
  extras.forEach(function (e) { right.push(e); });
  return right;
};
TT.applyDiffs = TT.applyMutations;
TT.buildRightPlate = TT.applyMutations;

// Fallback scene assembly, only if scenes.js did not define buildScene.
if (typeof TT.buildScene !== 'function' && typeof TT.buildObjects === 'function' && typeof TT.sceneMeta === 'function') {
  TT.buildScene = function (id) {
    var meta = TT.sceneMeta(id);
    var left = TT.buildObjects(meta.id);
    var stub = {};
    Object.keys(meta).forEach(function (k) { stub[k] = meta[k]; });
    stub.objects = left;
    stub.left = left;
    var diffs = TT.makeDiffs(stub);
    var right = TT.applyMutations(left, diffs);
    var scene = {};
    Object.keys(meta).forEach(function (k) { scene[k] = meta[k]; });
    scene.left = left;
    scene.right = right;
    scene.objects = left;
    scene.diffs = diffs;
    return scene;
  };
}
