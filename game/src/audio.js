// Synthesized cues for Twin Tide: short Web Audio oscillator sweeps, no
// audio files. Context is lazy, mute is one flag, headless-safe throughout.
(function (g) {
  'use strict';
  var TT = g.TT = g.TT || {};
  var actx = null, bus = null, muted = false;

  function ensureCtx() {
    if (actx) {
      if (actx.state === 'suspended' && actx.resume) {
        try { actx.resume(); } catch (e) { /* silent is fine */ }
      }
      return actx;
    }
    var Ctor = g && (g.AudioContext || g.webkitAudioContext);
    if (!Ctor) return null;
    try {
      actx = new Ctor();
      bus = actx.createGain();
      bus.gain.value = 0.5;
      bus.connect(actx.destination);
    } catch (e) { actx = null; bus = null; }
    return actx;
  }

  // One enveloped tone with an optional pitch sweep.
  function tone(delay, f0, f1, dur, type, vol) {
    var t0 = actx.currentTime + Math.max(0, delay || 0);
    var osc = actx.createOscillator(), env = actx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(1, f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(bus || actx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  TT.unlockAudio = function () { ensureCtx(); };
  TT.audioMuted = function () { return muted; };
  TT.setMuted = function (value) { muted = !!value; return muted; };
  TT.toggleMute = function () { muted = !muted; return muted; };

  // Named cue; `level` is the find streak, so hot streaks ring higher.
  // Unknown names, mute, and missing Web Audio are all quiet no-ops.
  TT.sfx = function (name, level) {
    if (muted || !ensureCtx()) return;
    var step = typeof level === 'number' && isFinite(level) ? level : 0;
    try {
      if (name === 'find') {
        var base = 540 + Math.min(9, Math.max(0, step)) * 45;
        tone(0, base, base * 1.5, 0.14, 'sine', 0.32);
        tone(0.05, base * 2, base * 2.4, 0.1, 'triangle', 0.14);
      } else if (name === 'wrong') {
        tone(0, 200, 85, 0.22, 'sawtooth', 0.2);
        tone(0, 150, 70, 0.25, 'square', 0.1);
      } else if (name === 'already') {
        tone(0, 240, 240, 0.07, 'square', 0.1);
      } else if (name === 'bank') {
        tone(0, 392, 392, 0.12, 'triangle', 0.24);
        tone(0.09, 587, 587, 0.2, 'triangle', 0.24);
        tone(0.09, 294, 294, 0.2, 'sine', 0.1);
      } else if (name === 'lens') {
        tone(0, 880, 1318, 0.18, 'sine', 0.26);
        tone(0.06, 1318, 1760, 0.14, 'triangle', 0.14);
      } else if (name === 'win') {
        var notes = [523, 659, 784, 1046];
        for (var i = 0; i < notes.length; i++) tone(i * 0.09, notes[i], notes[i], 0.24, 'triangle', 0.26);
      } else if (name === 'timeout') {
        tone(0, 440, 220, 0.4, 'sawtooth', 0.18);
        tone(0.15, 330, 165, 0.4, 'square', 0.12);
      } else if (name === 'click') {
        tone(0, 720, 660, 0.05, 'square', 0.12);
      }
    } catch (e) { /* a broken audio stack must not break the loop */ }
  };
})(typeof window !== 'undefined' ? window : globalThis);
