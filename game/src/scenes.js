// Twin Tide scene data: the 1000x768 scene space, 20 illustrated object
// types, 6 harbor zones x 4 staged variants (24 scenes), and the seeded
// object placement. Each variant owns its placement band, scale band and
// density, plus one large hero subject, so the four scenes of a zone are
// staged individually rather than recoloured from one template.
//
// TYPE_INFO fields: label (shown on the reward card), asym (a mirror flip
// is visible, so 'flipped' mutations may use it), spin (a rotation reads
// clearly, so 'rotated' mutations may use it), colors (main-fill palette;
// every object also carries one accent color for its detail paint).
(function (g) {
  'use strict';
  var TT = g.TT = g.TT || {};

  TT.SCENE_W = 1000;
  TT.SCENE_H = 768;
  TT.SCENE_COUNT = 24;
  TT.DIFFS_PER_SCENE = 8;

  var ROMAN = ['I', 'II', 'III', 'IV'];

  function hashFallback(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function hashSeed(str) {
    if (typeof TT.hashSeed === 'function') return TT.hashSeed(str) >>> 0;
    return hashFallback(str);
  }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  function range(rng, a, b) { return a + rng() * (b - a); }

  TT.TYPE_INFO = {
    boat:      { label: 'boat',       asym: true,  spin: true,  colors: ['#c8432b', '#2e6fb7', '#e0a100', '#3f9e63'], accents: ['#f5ead6', '#ffb02e', '#35d3e8'] },
    sailboat:  { label: 'sailboat',   asym: true,  spin: true,  colors: ['#f5f0e6', '#e85d4a', '#35a7d3', '#f2c14e'], accents: ['#c8432b', '#2e6fb7', '#ffb02e'] },
    crate:     { label: 'crate',      asym: false, spin: true,  colors: ['#b07a3f', '#8a5a2b', '#c99a5b'],             accents: ['#5d3d1e', '#e8d9bd'] },
    barrel:    { label: 'barrel',     asym: false, spin: false, colors: ['#8a5a2b', '#6b4a2f', '#a9743f'],             accents: ['#3d2c17', '#d9b380'] },
    buoy:      { label: 'buoy',       asym: false, spin: false, colors: ['#e84a35', '#f07818', '#d3382c'],             accents: ['#f5ead6', '#2e6fb7'] },
    gull:      { label: 'gull',       asym: true,  spin: true,  colors: ['#dfe7ec', '#aebfc9', '#8fb4c7'],             accents: ['#f07818', '#e84a35'] },
    flag:      { label: 'flag',       asym: true,  spin: true,  colors: ['#e84a35', '#ffb02e', '#35a7d3', '#3f9e63'], accents: ['#f5ead6', '#1c1408'] },
    stall:     { label: 'market stall', asym: false, spin: false, colors: ['#c8432b', '#2e6fb7', '#3f9e63', '#e0a100'], accents: ['#f5ead6', '#ffb02e'] },
    basket:    { label: 'basket',     asym: false, spin: true,  colors: ['#c99a5b', '#a9743f', '#8a6a45'],             accents: ['#e84a35', '#f07818', '#7fb069'] },
    umbrella:  { label: 'umbrella',   asym: false, spin: true,  colors: ['#e84a35', '#35a7d3', '#f2c14e', '#7fb069'], accents: ['#f5ead6', '#ffb02e'] },
    sign:      { label: 'signpost',   asym: true,  spin: false, colors: ['#b07a3f', '#2e6fb7', '#3f9e63'],             accents: ['#5d3d1e', '#f5ead6'] },
    lantern:   { label: 'lantern',    asym: false, spin: true,  colors: ['#e84a35', '#f07818', '#e0a100', '#d3385a'], accents: ['#ffb02e', '#f5ead6'] },
    wheel:     { label: 'ship wheel', asym: false, spin: true,  colors: ['#8a5a2b', '#5d3d1e', '#a9743f'],             accents: ['#ffb02e', '#35d3e8'] },
    bucket:    { label: 'bucket',     asym: false, spin: true,  colors: ['#35a7d3', '#c8432b', '#7fb069', '#f2c14e'], accents: ['#f5ead6', '#ffb02e'] },
    lighthouse:{ label: 'lighthouse', asym: false, spin: false, colors: ['#c8432b', '#2e6fb7', '#e0a100'],             accents: ['#ffb02e', '#f5ead6'] },
    rock:      { label: 'rock',       asym: true,  spin: true,  colors: ['#8d99ae', '#6b7a8d', '#9aa5b1', '#a08b74'], accents: ['#ffb02e', '#35d3e8'] },
    starfish:  { label: 'starfish',   asym: true,  spin: true,  colors: ['#f07818', '#e84a35', '#f2a03d'],             accents: ['#f5ead6', '#c8432b'] },
    mast:      { label: 'mast',       asym: true,  spin: false, colors: ['#c8432b', '#2e6fb7', '#e0a100'],             accents: ['#8a5a2b', '#ffb02e'] },
    cloud:     { label: 'cloud',      asym: true,  spin: false, colors: ['#aebfc9', '#8fa5b5', '#c3cfd8'],             accents: ['#ffb02e', '#f5ead6'] },
    tree:      { label: 'harbor tree', asym: false, spin: false, colors: ['#3f9e63', '#2e7d4f', '#7fb069'],            accents: ['#e84a35', '#f2c14e'] }
  };

  // Zone backdrops: sky pair, far-shore silhouette, ground + its top line.
  // Zones 2 and 5 are the night zones (moon and stars in render-art.js).
  TT.ZONES = [
    { name: 'Harbor Dawn', sky: ['#ffd9a0', '#f7b267'], far: '#7a5a48', ground: '#c9a876', groundLine: '#8a6a45',
      hero: 'sailboat', pool: ['sailboat', 'boat', 'gull', 'buoy', 'crate', 'barrel', 'flag', 'cloud', 'rock', 'starfish', 'bucket', 'mast'],
      variants: ['first light', 'golden calm', 'morning bustle', 'pearl haze'] },
    { name: 'Market Row', sky: ['#9fd8ef', '#dff4ff'], far: '#6b7a8d', ground: '#b8a888', groundLine: '#7a6a4f',
      hero: 'stall', pool: ['stall', 'basket', 'crate', 'barrel', 'umbrella', 'sign', 'lantern', 'bucket', 'flag', 'wheel', 'tree', 'gull'],
      variants: ['opening stalls', 'midday rush', 'afternoon shade', 'evening lanes'] },
    { name: 'Lantern Festival', sky: ['#1b2a4a', '#3a4a6b'], far: '#141c2e', ground: '#3a3f52', groundLine: '#59637f',
      hero: 'lantern', pool: ['lantern', 'stall', 'flag', 'umbrella', 'basket', 'sign', 'wheel', 'bucket', 'buoy', 'gull', 'cloud', 'starfish'],
      variants: ['dusk strings', 'paper glow', 'river parade', 'midnight row'] },
    { name: 'Boatyard', sky: ['#bfe3f2', '#eaf7ff'], far: '#5d707e', ground: '#9c8a70', groundLine: '#6b5a44',
      hero: 'boat', pool: ['boat', 'sailboat', 'mast', 'crate', 'barrel', 'wheel', 'bucket', 'buoy', 'rock', 'flag', 'sign', 'gull'],
      variants: ['fresh paint', 'sail loft', 'haul-out day', 'timber yard'] },
    { name: 'Lighthouse Point', sky: ['#8fc7e8', '#d8eefc'], far: '#4a5a6b', ground: '#8a94a0', groundLine: '#5d6a78',
      hero: 'lighthouse', pool: ['lighthouse', 'rock', 'gull', 'buoy', 'starfish', 'flag', 'cloud', 'sign', 'bucket', 'boat', 'crate', 'mast'],
      variants: ['clear watch', 'sea mist', 'storm light', 'star watch'] },
    { name: 'Night Pier', sky: ['#101a30', '#27355c'], far: '#0d1424', ground: '#2c3247', groundLine: '#3f4a6b',
      hero: 'mast', pool: ['boat', 'mast', 'lantern', 'buoy', 'barrel', 'crate', 'flag', 'wheel', 'bucket', 'rock', 'gull', 'cloud'],
      variants: ['blue hour', 'lamplit boards', 'quiet tide', 'last ferry'] }
  ];

  // Per-variant staging: ground placement band, scale band, density target.
  var VARIANTS = [
    { yMin: 320, yMax: 700, sMin: 0.78, sMax: 1.32, cMin: 36, cMax: 38 },
    { yMin: 300, yMax: 715, sMin: 0.85, sMax: 1.48, cMin: 38, cMax: 40 },
    { yMin: 345, yMax: 695, sMin: 0.72, sMax: 1.28, cMin: 36, cMax: 39 },
    { yMin: 315, yMax: 710, sMin: 0.9, sMax: 1.55, cMin: 37, cMax: 40 }
  ];

  TT.sceneSeed = function (sceneId) {
    return hashSeed('twin-tide-scene-' + sceneId);
  };

  TT.sceneMeta = function (sceneId) {
    var id = Math.max(1, Math.min(24, Math.floor(sceneId) || 1));
    var zoneIdx = Math.floor((id - 1) / 4);
    var variantIdx = (id - 1) % 4;
    var zone = TT.ZONES[zoneIdx];
    return {
      id: id,
      name: zone.name + ' ' + ROMAN[variantIdx],
      zone: zoneIdx,
      zoneIdx: zoneIdx,
      zoneName: zone.name,
      variant: zone.variants[variantIdx],
      variantIdx: variantIdx,
      seed: TT.sceneSeed(id)
    };
  };

  function baseRot(rng, info) {
    var amp = info.spin ? 16 : (info.asym ? 6 : 3);
    return Math.round((rng() * 2 - 1) * amp);
  }

  function makeObject(rng, type, x, y, s) {
    var info = TT.TYPE_INFO[type];
    return {
      id: '',
      type: type,
      x: Math.round(x),
      y: Math.round(y),
      s: Math.round(s * 100) / 100,
      rot: baseRot(rng, info),
      flip: info.asym ? rng() < 0.45 : false,
      color: pick(rng, info.colors),
      accent: pick(rng, info.accents)
    };
  }

  function minDistTo(x, y, placed) {
    var best = Infinity;
    for (var i = 0; i < placed.length; i++) {
      var dx = x - placed[i].x, dy = y - placed[i].y;
      var d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  function place(rng, type, yMin, yMax, sMin, sMax, placed) {
    var best = null, bestScore = -1;
    for (var t = 0; t < 14; t++) {
      var x = range(rng, 58, 942);
      var y = range(rng, yMin, yMax);
      var score = minDistTo(x, y, placed);
      if (score > bestScore) { bestScore = score; best = { x: x, y: y }; }
      if (score >= 56) break;
    }
    var obj = makeObject(rng, type, best.x, best.y, range(rng, sMin, sMax));
    placed.push(obj);
    return obj;
  }

  // The four staging moods of a zone, by index. The atlas shows the
  // mood name under each thumbnail, and the settlement audit groups
  // cleared scenes by zone, so both read the names from here instead
  // of hard-coding their own copies.
  TT.zoneVariantName = function (zoneIdx, variantIdx) {
    var zone = TT.ZONES[Math.max(0, Math.min(TT.ZONES.length - 1, zoneIdx | 0))];
    var v = Math.max(0, Math.min(zone.variants.length - 1, variantIdx | 0));
    return zone.variants[v];
  };

  TT.buildObjects = function (sceneId) {
    var meta = TT.sceneMeta(sceneId);
    var zone = TT.ZONES[meta.zoneIdx];
    var comp = VARIANTS[meta.variantIdx];
    var rng = TT.makeRng(meta.seed);
    var placed = [];

    // Hero subject: one large anchor near the middle of the frame.
    var hero = makeObject(rng, zone.hero, range(rng, 390, 610),
      Math.min(640, comp.yMin + 55 + rng() * 75), range(rng, 1.62, 1.78));
    hero.rot = 0;
    placed.push(hero);

    var total = comp.cMin + Math.floor(rng() * (comp.cMax - comp.cMin + 1));
    var skyPool = zone.pool.filter(function (t) { return t === 'cloud' || t === 'gull'; });
    if (!skyPool.length) skyPool = ['cloud', 'gull'];
    var groundPool = zone.pool.filter(function (t) { return t !== 'cloud' && t !== 'gull'; });
    if (!groundPool.length) groundPool = zone.pool.slice();

    var skyCount = Math.min(5, 3 + Math.floor(rng() * 3));
    for (var i = 0; i < skyCount; i++) {
      place(rng, pick(rng, skyPool), 92, 272, 0.72, 1.12, placed);
    }
    while (placed.length < total) {
      place(rng, pick(rng, groundPool), comp.yMin, comp.yMax, comp.sMin, comp.sMax, placed);
    }

    // Painter order: sky first, then ground from far to near.
    placed.sort(function (a, b) { return a.y - b.y; });
    for (var j = 0; j < placed.length; j++) placed[j].id = 'o' + j;
    return placed;
  };
})(typeof window !== 'undefined' ? window : globalThis);
