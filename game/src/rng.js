// Seeded randomness for Twin Tide: label hashing, the PRNG stream every
// scene is rebuilt from, and a shuffle helper driven by that stream.
(function (g) {
  'use strict';
  var TT = g.TT = g.TT || {};

  // Mix a text label into a 32-bit seed, with an avalanche finish so
  // neighbouring labels (scene 3 vs scene 4) still land far apart.
  TT.hashSeed = function (label) {
    var s = String(label === null || label === undefined ? '' : label);
    var h = 0x243f6a88;
    for (var i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
      h ^= h >>> 13;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x21f0aaad);
    h ^= h >>> 15;
    h = Math.imul(h, 0x735a2d97);
    h ^= h >>> 15;
    return h >>> 0;
  };

  // PRNG stream: advance by a fixed odd step, scramble with two
  // xor-shift multiplies, yield [0, 1). Helpers ride on the function.
  TT.makeRng = function (seed) {
    var state = Math.floor(Number(seed) || 0) >>> 0;
    if (state === 0) state = 0xa341316c;
    function next() {
      state = (state + 0x9e3779b1) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    next.next = next;
    next.range = function (lo, hi) { return lo + next() * (hi - lo); };
    next.int = function (n) {
      var m = Math.floor(Number(n) || 0);
      return m > 0 ? Math.floor(next() * m) : 0;
    };
    next.pick = function (list) { return list && list.length ? list[next.int(list.length)] : undefined; };
    next.chance = function (pct) { return next() * 100 < Number(pct || 0); };
    return next;
  };

  // Fisher-Yates on a copy, rolled by the caller's stream.
  TT.shuffle = function (rng, list) {
    var out = (list || []).slice();
    var roll = typeof rng === 'function' ? rng : Math.random;
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(roll() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
