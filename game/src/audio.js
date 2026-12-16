(function () {
  'use strict';
  var TT = (globalThis.TT = globalThis.TT || {});

  // Synthesized Web Audio bleeps - no audio assets. The context is
  // created lazily on the first sound (browsers require a user gesture
  // before audio may start) and every entry point is a safe no-op when
  // Web Audio is unavailable, e.g. in the headless test-drive.

  var ctx = null;
  var master = null;
  var muted = false;

  function ensureCtx() {
    if (typeof window === 'undefined') return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      if (!ctx) {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.5;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function tone(freq, t0, dur, type, vol, glideTo) {
    if (!ctx || !master) return;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.18, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // find-pitch ladder: semitone steps climb with the streak bonus.
  var FIND_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19];

  function sfx(name, arg) {
    if (muted) return;
    var ac = ensureCtx();
    if (!ac) return;
    var t = ac.currentTime + 0.01;
    if (name === 'find') {
      var step = Math.max(0, Math.min(FIND_STEPS.length - 1, arg | 0));
      var f = 523.25 * Math.pow(2, FIND_STEPS[step] / 12);
      tone(f, t, 0.14, 'sine', 0.2);
      tone(f * 1.5, t + 0.05, 0.12, 'sine', 0.12);
    } else if (name === 'wrong') {
      tone(160, t, 0.22, 'sawtooth', 0.16, 70);
    } else if (name === 'already') {
      tone(330, t, 0.08, 'triangle', 0.12);
    } else if (name === 'lens') {
      var lensNotes = [880, 1174.66, 1567.98];
      for (var i = 0; i < lensNotes.length; i++) tone(lensNotes[i], t + i * 0.06, 0.16, 'sine', 0.14);
    } else if (name === 'bank') {
      tone(196, t, 0.12, 'triangle', 0.22);
      tone(392, t + 0.09, 0.18, 'sine', 0.16);
    } else if (name === 'click') {
      tone(660, t, 0.06, 'triangle', 0.1);
    } else if (name === 'win') {
      var winNotes = [523.25, 659.25, 783.99, 1046.5];
      for (var j = 0; j < winNotes.length; j++) tone(winNotes[j], t + j * 0.09, 0.22, 'sine', 0.16);
    }
  }

  function setMuted(value) {
    muted = !!value;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  TT.sfx = sfx;
  TT.toggleMute = toggleMute;
  TT.setMuted = setMuted;
  TT.isMuted = isMuted;
})();
