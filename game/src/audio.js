// Turbo Picnic Grand Prix — tiny WebAudio synth: countdown beeps, item
// jingles, drift sparks and a puttering engine whose pitch follows speed.
// No audio files, everything is generated.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};
  var ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      ctx = new window.AudioContext();
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain.gain.value = 0;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 520;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch (e) { ctx = null; }
  }
  function beep(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  TP.audio = {
    unlock: ensure,
    toggleMute: function () { muted = !muted; return muted; },
    countdown: function (go) { beep(go ? 880 : 440, go ? 0.5 : 0.18, 'square', 0.1); },
    pickup: function () { beep(660, 0.12, 'sine', 0.12, 990); },
    use: function () { beep(520, 0.16, 'triangle', 0.12, 780); },
    eat: function () { beep(300, 0.14, 'sine', 0.12, 180); },
    hit: function () { beep(200, 0.3, 'sawtooth', 0.1, 70); },
    bump: function (strength) {
      var v = Math.min(0.16, 0.05 + (strength || 60) / 1400);
      beep(120, 0.16, 'square', v, 55);
      beep(340, 0.08, 'triangle', v * 0.7, 160);
    },
    wall: function (strength) {
      var v = Math.min(0.15, 0.04 + (strength || 60) / 1500);
      beep(90, 0.22, 'sawtooth', v, 48);
      beep(720, 0.10, 'square', v * 0.45, 300);
    },
    boost: function () { beep(240, 0.4, 'sawtooth', 0.07, 720); },
    lap: function () { beep(784, 0.14, 'square', 0.08); setTimeout(function () { beep(1046, 0.2, 'square', 0.08); }, 130); },
    fanfare: function () {
      [523, 659, 784, 1046].forEach(function (f, i) {
        setTimeout(function () { beep(f, 0.32, 'triangle', 0.13); }, i * 150);
      });
    },
    engine: function (speedRatio, racing) {
      if (!ctx || !engineOsc) return;
      engineOsc.frequency.value = 55 + Math.abs(speedRatio) * 165;
      engineGain.gain.value = muted || !racing ? 0 : 0.028;
    },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
