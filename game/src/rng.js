(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  // mulberry32 seeded RNG. TT.makeRng(seed) returns a bare function:
  // calling it yields the next float in [0, 1). One seed per scene, so
  // every harbor print is reproducible from its scene id alone. The
  // scene builders call rng() directly and layer their own pick/range
  // helpers on top; a few convenience methods are attached for callers
  // that prefer them (they consume the same stream).
  function makeRng(seed) {
    var a = seed >>> 0;
    function rng() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    rng.next = rng;
    rng.range = function (lo, hi) { return lo + rng() * (hi - lo); };
    rng.int = function (lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); };
    rng.pick = function (arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; };
    rng.chance = function (p) { return rng() < p; };
    return rng;
  }

  // In-place Fisher-Yates shuffle driven by the caller's rng stream
  // (descending pass, one draw per position). Returns the same array.
  function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  // FNV-1a 32-bit string hash, for deriving uint32 seeds from names.
  function hashSeed(str) {
    var h = 2166136261;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  TT.makeRng = makeRng;
  TT.mulberry32 = makeRng;
  TT.shuffle = shuffle;
  TT.hashSeed = hashSeed;
})();
