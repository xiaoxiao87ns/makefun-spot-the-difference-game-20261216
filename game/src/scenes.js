// Twin Tide scene data: 6 harbor zones x 4 variants = 24 seeded scenes.
// Owns the counting title, zone palettes, the 24 illustrated object types,
// per-variant placement bands and the deterministic object placement.
// diffgen.js turns a scene's object list into the 8 flaws; state.js scores.

var TT = globalThis.TT || (globalThis.TT = {});

// ---------------------------------------------------------------- rng glue
// rng.js (mulberry32) is loaded first, but its exact surface is wrapped here
// so the placement code only ever talks to {next, range, int, pick}.
// If no usable factory is found, a local mulberry32 keeps builds reproducible.

function ttMulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ttWrapNext(next) {
  return {
    next: next,
    range: function (lo, hi) { return lo + next() * (hi - lo); },
    int: function (lo, hi) { return Math.floor(lo + next() * ((hi - lo) + 1)); },
    pick: function (arr) { return arr[Math.floor(next() * arr.length)]; }
  };
}

function ttAdaptRng(raw) {
  if (!raw) return null;
  if (typeof raw === 'function') return ttWrapNext(raw);
  if (typeof raw === 'object') {
    if (typeof raw.next === 'function') return ttWrapNext(function () { return raw.next(); });
    if (typeof raw.random === 'function') return ttWrapNext(function () { return raw.random(); });
    if (typeof raw.float === 'function') return ttWrapNext(function () { return raw.float(); });
    if (typeof raw.range === 'function') {
      var base = ttWrapNext(function () { return raw.range(0, 1); });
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

function ttRngFor(seed) {
  var s = (seed >>> 0) || 1;
  var factories = [];
  if (typeof TT.makeRng === 'function') factories.push(TT.makeRng);
  if (typeof TT.createRng === 'function') factories.push(TT.createRng);
  if (typeof TT.makeRandom === 'function') factories.push(TT.makeRandom);
  if (typeof TT.createRandom === 'function') factories.push(TT.createRandom);
  if (typeof TT.mulberry32 === 'function') factories.push(TT.mulberry32);
  if (typeof TT.RNG === 'function') factories.push(TT.RNG);
  for (var i = 0; i < factories.length; i++) {
    try {
      var adapted = ttAdaptRng(factories[i](s));
      if (adapted) return adapted;
    } catch (err) { /* try the next factory shape */ }
  }
  return ttWrapNext(ttMulberry32(s));
}
TT.rngFor = ttRngFor;

// ------------------------------------------------------------------- counts
TT.SCENE_COUNT = 24;
TT.DIFFS_PER_SCENE = 8;
TT.TITLE_COUNTS = { scenes: 24, perScene: 8, total: 192, zones: 6, modes: 2 };
TT.COUNTS_LINE = '24 scenes · 8 flaws a scene · 192 hidden differences · 6 harbor zones · 2 hunt modes';
TT.TITLE_LINE = 'Twin Tide: authenticate the twin harbor prints — spend the UV loupe or seal it unread · ' + TT.COUNTS_LINE;

// -------------------------------------------------------------------- zones
TT.ZONES = [
  { name: 'Harbor Dawn', paletteKey: 'harborDawn', epithets: ['first light', 'golden calm', 'morning bustle', 'pearl haze'] },
  { name: 'Market Row', paletteKey: 'marketRow', epithets: ['opening stalls', 'midday rush', 'afternoon shade', 'evening lanes'] },
  { name: 'Lantern Festival', paletteKey: 'lanternFestival', epithets: ['dusk strings', 'paper glow', 'river parade', 'midnight row'] },
  { name: 'Boatyard', paletteKey: 'boatyard', epithets: ['fresh paint', 'sail loft', 'haul-out day', 'timber yard'] },
  { name: 'Lighthouse Point', paletteKey: 'lighthousePoint', epithets: ['clear watch', 'sea mist', 'storm light', 'star watch'] },
  { name: 'Night Pier', paletteKey: 'nightPier', epithets: ['blue hour', 'lamplit boards', 'quiet tide', 'last ferry'] }
];
TT.ZONES.forEach(function (zone, idx) {
  zone.idx = idx;
  zone.zoneIdx = idx;
  zone.variants = zone.epithets;
});

// ----------------------------------------------------------------- palettes
TT.PALETTES = {
  harborDawn:      { skyTop: '#7fb2d9', skyBottom: '#f6d9a8', sun: '#ffb84d', water: '#3f7f9e', waterDeep: '#2c5f7c', farShore: '#6b7f8e', pier: '#8a6b4f', accent: '#e4572e', glow: '#ffd98a' },
  marketRow:       { skyTop: '#8fc7e8', skyBottom: '#fdf0d0', sun: '#ffcf5c', water: '#4d8fb0', waterDeep: '#356b8a', farShore: '#7d8b99', pier: '#9a7a56', accent: '#d1495b', glow: '#ffe6a3' },
  lanternFestival: { skyTop: '#3b3f6b', skyBottom: '#e88ca0', sun: '#ff9e64', water: '#35507a', waterDeep: '#243a5e', farShore: '#4a4468', pier: '#6e5546', accent: '#ff5d47', glow: '#ffc46b' },
  boatyard:        { skyTop: '#9fc3dd', skyBottom: '#e8ddc0', sun: '#ffb84d', water: '#54869e', waterDeep: '#3a6478', farShore: '#75828a', pier: '#8f7452', accent: '#c96f2e', glow: '#ffd98a' },
  lighthousePoint: { skyTop: '#5f7fa6', skyBottom: '#cfd8dc', sun: '#f2e3b3', water: '#2f5d7a', waterDeep: '#1f435c', farShore: '#5d6d7a', pier: '#6d5b4a', accent: '#e63946', glow: '#fff3b0' },
  nightPier:       { skyTop: '#141c3a', skyBottom: '#33506e', sun: '#dfe9ff', water: '#1d3557', waterDeep: '#14273f', farShore: '#2a3352', pier: '#54443a', accent: '#ffb703', glow: '#ffd166' }
};

// ------------------------------------------------------------- object types
// yBand is the vertical centre band (plate coords, 1000 x 760) the type
// naturally lives in: sky props high, boats on the water, dock props low.
TT.TYPE_INFO = {
  boat:       { y: [360, 575], noun: 'boat',       base: 1.15, rotatable: true,  flippable: true,  colors: ['#c0392b', '#2e6f9e', '#e67e22', '#16a085', '#7d4a2d'] },
  sailboat:   { y: [340, 560], noun: 'sailboat',   base: 1.2,  rotatable: true,  flippable: true,  colors: ['#ecf0f1', '#e63946', '#2a9d8f', '#f4a261'] },
  crate:      { y: [450, 695], noun: 'crate',      base: 1.0,  rotatable: true,  flippable: false, colors: ['#a9743f', '#8a5a33', '#bd8a52', '#6e4b2a'] },
  barrel:     { y: [450, 695], noun: 'barrel',     base: 1.0,  rotatable: false, flippable: false, colors: ['#7d4a2d', '#96582f', '#5d7a5a', '#37474f'] },
  buoy:       { y: [380, 600], noun: 'buoy',       base: 0.95, rotatable: true,  flippable: false, colors: ['#e63946', '#f77f00', '#e9c46a', '#ef476f'] },
  gull:       { y: [70, 230],  noun: 'gull',       base: 0.9,  rotatable: true,  flippable: true,  colors: ['#f8f9fa', '#ced4da', '#e9c46a', '#495057'] },
  flag:       { y: [150, 390], noun: 'flag',       base: 1.0,  rotatable: true,  flippable: true,  colors: ['#e63946', '#4361ee', '#2a9d8f', '#ffb703', '#ef476f'] },
  net:        { y: [400, 660], noun: 'net',        base: 1.05, rotatable: false, flippable: false, colors: ['#8a7f5c', '#6b705c', '#a3a380', '#5b6a49'] },
  stall:      { y: [380, 670], noun: 'market stall', base: 1.45, rotatable: false, flippable: true, colors: ['#d1495b', '#2a9d8f', '#e9a03b', '#5b8e7d', '#bc4749'] },
  lantern:    { y: [170, 470], noun: 'lantern',    base: 1.0,  rotatable: true,  flippable: true,  colors: ['#ff5d47', '#ffb703', '#ef476f', '#ffd166', '#f4845f'] },
  lighthouse: { y: [180, 530], noun: 'lighthouse', base: 1.6,  rotatable: false, flippable: true,  colors: ['#e63946', '#f1fa8c', '#457b9d', '#e9c46a'] },
  umbrella:   { y: [400, 670], noun: 'umbrella',   base: 1.15, rotatable: true,  flippable: true,  colors: ['#4361ee', '#ef476f', '#2a9d8f', '#f77f00', '#e63946'] },
  bucket:     { y: [470, 700], noun: 'bucket',     base: 0.9,  rotatable: true,  flippable: false, colors: ['#457b9d', '#e63946', '#6a994e', '#bc6c25'] },
  basket:     { y: [460, 695], noun: 'basket',     base: 1.0,  rotatable: true,  flippable: false, colors: ['#c98a4b', '#a9743f', '#dda15e', '#606c38'] },
  signpost:   { y: [380, 670], noun: 'signpost',   base: 1.1,  rotatable: true,  flippable: true,  colors: ['#7d4a2d', '#5d4037', '#4361ee', '#2a9d8f'] },
  wheel:      { y: [440, 690], noun: 'wheel',      base: 1.0,  rotatable: true,  flippable: false, colors: ['#5d4037', '#7d4a2d', '#37474f', '#8a5a33'] },
  cloud:      { y: [60, 190],  noun: 'cloud',      base: 1.3,  rotatable: true,  flippable: true,  colors: ['#ffffff', '#e9ecef', '#ffd9c0', '#c3d4e8'] },
  anchor:     { y: [460, 695], noun: 'anchor',     base: 1.0,  rotatable: true,  flippable: false, colors: ['#37474f', '#546e7a', '#263238', '#6d4c41'] },
  rope:       { y: [470, 700], noun: 'rope coil',  base: 0.95, rotatable: false, flippable: false, colors: ['#c9a86a', '#a98a56', '#8a7f5c'] },
  fish:       { y: [380, 600], noun: 'fish',       base: 0.95, rotatable: true,  flippable: true,  colors: ['#f77f00', '#90be6d', '#43aa8b', '#f9c74f'] },
  house:      { y: [210, 380], noun: 'house',      base: 1.25, rotatable: false, flippable: true,  colors: ['#b08968', '#7f5539', '#9c6644', '#5d6d7a'] },
  lamp:       { y: [300, 640], noun: 'lamp',       base: 1.1,  rotatable: false, flippable: true,  colors: ['#ffd166', '#f4a261', '#e9c46a', '#ffe6a3'] },
  star:       { y: [60, 200],  noun: 'star',       base: 0.85, rotatable: true,  flippable: false, colors: ['#ffe66d', '#fff3b0', '#ffd166', '#ffffff'] },
  moon:       { y: [70, 220],  noun: 'moon',       base: 1.15, rotatable: true,  flippable: true,  colors: ['#e9e4d8', '#dfe9ff', '#f2e3b3'] }
};
TT.OBJECT_TYPES = Object.keys(TT.TYPE_INFO);

// Weighted pools per zone: repeated entries bias the seeded picks so each
// zone reads as itself while every scene still mixes in harbour staples.
TT.ZONE_TYPE_POOLS = [
  ['boat', 'boat', 'sailboat', 'sailboat', 'gull', 'gull', 'buoy', 'flag', 'crate', 'barrel', 'lantern', 'cloud', 'rope', 'anchor', 'fish', 'net'],
  ['stall', 'stall', 'stall', 'umbrella', 'umbrella', 'basket', 'basket', 'crate', 'barrel', 'bucket', 'lantern', 'flag', 'signpost', 'wheel', 'net', 'house'],
  ['lantern', 'lantern', 'lantern', 'flag', 'boat', 'sailboat', 'buoy', 'umbrella', 'stall', 'basket', 'cloud', 'fish', 'wheel', 'signpost', 'star'],
  ['sailboat', 'sailboat', 'boat', 'crate', 'crate', 'barrel', 'wheel', 'wheel', 'rope', 'anchor', 'net', 'signpost', 'bucket', 'flag', 'lighthouse'],
  ['lighthouse', 'lighthouse', 'boat', 'buoy', 'gull', 'gull', 'flag', 'cloud', 'net', 'anchor', 'rope', 'fish', 'wheel', 'crate', 'star'],
  ['lantern', 'lantern', 'lamp', 'lamp', 'boat', 'buoy', 'crate', 'barrel', 'bucket', 'basket', 'signpost', 'wheel', 'star', 'moon', 'umbrella', 'net']
];

// --------------------------------------------------------- variant staging
// Each variant (0..3) owns a placement band shift, a scale band, a sun or
// moon anchor and one large hero subject, so the 24 scenes are staged
// individually rather than recoloured copies of six templates.
var VARIANT_PROFILES = [
  { yShift: -24, sMin: 0.85, sMax: 1.5 },
  { yShift: 10, sMin: 0.9, sMax: 1.65 },
  { yShift: -38, sMin: 0.8, sMax: 1.42 },
  { yShift: 26, sMin: 0.95, sMax: 1.8 }
];
var ZONE_SCALE_MUL = [1.0, 0.95, 1.05, 1.1, 0.92, 1.02];
var SUN_POS = [
  [{ x: 180, y: 210 }, { x: 320, y: 168 }, { x: 520, y: 148 }, { x: 700, y: 138 }],
  [{ x: 250, y: 118 }, { x: 480, y: 92 }, { x: 650, y: 112 }, { x: 780, y: 172 }],
  [{ x: 750, y: 232 }, { x: 820, y: 262 }, { x: 880, y: 292 }, { x: 150, y: 122 }],
  [{ x: 200, y: 142 }, { x: 420, y: 112 }, { x: 600, y: 132 }, { x: 760, y: 162 }],
  [{ x: 300, y: 112 }, { x: 520, y: 152 }, { x: 700, y: 122 }, { x: 180, y: 92 }],
  [{ x: 760, y: 112 }, { x: 620, y: 92 }, { x: 420, y: 122 }, { x: 240, y: 102 }]
];
var HERO_TYPES = [
  ['sailboat', 'boat', 'sailboat', 'sailboat'],
  ['stall', 'stall', 'umbrella', 'lantern'],
  ['lantern', 'lantern', 'boat', 'lantern'],
  ['sailboat', 'boat', 'lighthouse', 'crate'],
  ['lighthouse', 'lighthouse', 'lighthouse', 'lighthouse'],
  ['lantern', 'lamp', 'boat', 'moon']
];
var OBJECTS_PER_SCENE = 38;
var SCENE_SEED_BASE = 20261216;
var SCENE_SEED_STEP = 7919;

function clampNum(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

// -------------------------------------------------------------------- metas
function makeSceneMeta(id) {
  var zoneIdx = Math.floor((id - 1) / 4);
  var variantIdx = (id - 1) % 4;
  var zone = TT.ZONES[zoneIdx];
  var seed = (SCENE_SEED_BASE + id * SCENE_SEED_STEP) >>> 0;
  var skyRng = ttRngFor((seed ^ 0x51E5EED) >>> 0);
  var skylineSeed = Math.floor(skyRng.next() * 1000000000);
  var litBase = [6, 14, 26, 12, 10, 30][zoneIdx];
  var litCount = litBase + skyRng.int(0, 10);
  var litWindows = [];
  for (var i = 0; i < litCount; i++) {
    litWindows.push({
      x: Math.round(skyRng.range(30, 970)),
      y: Math.round(skyRng.range(120, 330)),
      w: Math.round(skyRng.range(5, 11)),
      h: Math.round(skyRng.range(7, 14))
    });
  }
  var sun = SUN_POS[zoneIdx][variantIdx];
  return {
    id: id,
    sceneId: id,
    zoneIdx: zoneIdx,
    zone: zone.name,
    zoneName: zone.name,
    variantIdx: variantIdx,
    variant: zone.epithets[variantIdx],
    epithet: zone.epithets[variantIdx],
    name: zone.name + ': ' + zone.epithets[variantIdx],
    seed: seed,
    palette: zone.paletteKey,
    paletteKey: zone.paletteKey,
    paletteData: TT.PALETTES[zone.paletteKey],
    sunPos: { x: sun.x, y: sun.y },
    sun: { x: sun.x, y: sun.y },
    moonPos: { x: sun.x, y: sun.y },
    skylineSeed: skylineSeed,
    litWindows: litWindows,
    litWindowCount: litCount,
    heroType: HERO_TYPES[zoneIdx][variantIdx]
  };
}

var SCENE_METAS = [];
for (var metaId = 1; metaId <= 24; metaId++) SCENE_METAS.push(makeSceneMeta(metaId));
TT.SCENES = SCENE_METAS;

TT.sceneMeta = function (id) {
  var n = Math.round(Number(id)) || 1;
  if (n < 1) n = 1;
  if (n > 24) n = 24;
  return SCENE_METAS[n - 1];
};
TT.getSceneMeta = TT.sceneMeta;

// --------------------------------------------------------------- placement
function resolveMetaForObjects(input) {
  if (input && typeof input === 'object') {
    if (typeof input.zoneIdx === 'number' && typeof input.seed === 'number') return input;
    if (typeof input.id === 'number') return TT.sceneMeta(input.id);
    if (typeof input.sceneId === 'number') return TT.sceneMeta(input.sceneId);
    return TT.sceneMeta(1);
  }
  var n = Math.round(Number(input));
  if (n >= 1 && n <= 24) return TT.sceneMeta(n);
  // A raw seed outside the scene range: synthesise a deterministic meta.
  var seed = (n >>> 0) || 1;
  var zoneIdx = seed % 6;
  var variantIdx = Math.floor(seed / 6) % 4;
  var zone = TT.ZONES[zoneIdx];
  var sun = SUN_POS[zoneIdx][variantIdx];
  return {
    id: 0, sceneId: 0, zoneIdx: zoneIdx, zone: zone.name, zoneName: zone.name,
    variantIdx: variantIdx, variant: zone.epithets[variantIdx],
    epithet: zone.epithets[variantIdx], seed: seed,
    palette: zone.paletteKey, paletteKey: zone.paletteKey,
    paletteData: TT.PALETTES[zone.paletteKey],
    sunPos: { x: sun.x, y: sun.y }, sun: { x: sun.x, y: sun.y },
    moonPos: { x: sun.x, y: sun.y }, skylineSeed: seed % 1000000000,
    litWindows: [], litWindowCount: 0, heroType: HERO_TYPES[zoneIdx][variantIdx]
  };
}

function makeObject(rng, meta, idx, type, forced) {
  var info = TT.TYPE_INFO[type];
  var profile = VARIANT_PROFILES[meta.variantIdx];
  var y = forced && typeof forced.y === 'number'
    ? forced.y
    : clampNum(rng.range(info.y[0], info.y[1]) + profile.yShift + rng.range(-14, 14), 55, 705);
  var x = forced && typeof forced.x === 'number'
    ? forced.x
    : rng.range(50, 950);
  var scale;
  if (forced && typeof forced.scale === 'number') {
    scale = forced.scale;
  } else {
    scale = clampNum(rng.range(profile.sMin, profile.sMax) * info.base * ZONE_SCALE_MUL[meta.zoneIdx], 0.65, 2.1);
  }
  var color = rng.pick(info.colors);
  var rot = rng.range(-8, 8);
  if (info.y[1] <= 230) rot = rng.range(-16, 16);
  var flip = rng.next() < 0.18;
  return {
    id: 'o' + idx,
    type: type,
    x: Math.round(x),
    y: Math.round(y),
    scale: Math.round(scale * 100) / 100,
    seed: rng.int(1, 999999999),
    variant: rng.int(0, 2),
    rot: Math.round(rot * 10) / 10,
    rotation: Math.round(rot * 10) / 10,
    flip: flip,
    mirrored: flip,
    color: color,
    tint: color,
    hero: !!(forced && forced.hero)
  };
}

TT.buildObjects = function (input) {
  var meta = resolveMetaForObjects(input);
  var rng = ttRngFor((meta.seed ^ 0x0B1EC7) >>> 0);
  var pool = TT.ZONE_TYPE_POOLS[meta.zoneIdx];
  var objects = [];
  var heroType = meta.heroType || HERO_TYPES[meta.zoneIdx][meta.variantIdx];
  var heroInfo = TT.TYPE_INFO[heroType];
  var heroY = clampNum((heroInfo.y[0] + heroInfo.y[1]) / 2 + rng.range(-30, 30), 80, 680);
  objects.push(makeObject(rng, meta, 0, heroType, {
    x: rng.range(200, 800),
    y: heroY,
    scale: rng.range(2.3, 2.9),
    hero: true
  }));
  for (var i = 1; i < OBJECTS_PER_SCENE; i++) {
    var type = pool[rng.int(0, pool.length - 1)];
    objects.push(makeObject(rng, meta, i, type, null));
  }
  return objects;
};

// -------------------------------------------------------------------- scene
TT.buildScene = function (id) {
  var meta = TT.sceneMeta(id);
  var left = TT.buildObjects(meta.id);
  var stub = {};
  Object.keys(meta).forEach(function (k) { stub[k] = meta[k]; });
  stub.objects = left;
  stub.left = left;
  var diffs = [];
  var right = left.slice();
  if (typeof TT.makeDiffs === 'function') diffs = TT.makeDiffs(stub);
  if (typeof TT.applyMutations === 'function') right = TT.applyMutations(left, diffs);
  var scene = {};
  Object.keys(meta).forEach(function (k) { scene[k] = meta[k]; });
  scene.left = left;
  scene.right = right;
  scene.objects = left;
  scene.diffs = diffs;
  return scene;
};
TT.getScene = TT.buildScene;
TT.sceneById = TT.buildScene;
TT.buildScenes = function () {
  var out = [];
  for (var id = 1; id <= 24; id++) out.push(TT.buildScene(id));
  return out;
};
