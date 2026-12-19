// Synthesised sound only: engine hum tied to throttle, ring chime, splash,
// landing thud, stall warble, win jingle. No audio files, works offline.
(function () {
  'use strict';
  var BC = window.BC;
  var ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch (e) { return false; }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, low) {
    if (muted || !ensure()) return;
    var n = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low || 900;
    var g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start();
  }

  BC.audio = {
    unlock: function () { ensure(); },
    setMuted: function (m) { muted = m; if (engineGain) engineGain.gain.value = 0; },
    isMuted: function () { return muted; },
    engine: function (throttle, speed, flying) {
      if (!ctx || !engineOsc) return;
      var target = muted || !flying ? 0 : 0.018 + throttle * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88 + speed * 0.35, ctx.currentTime, 0.1);
    },
    ring: function (streak) { tone(880 + streak * 70, 0.22, 'sine', 0.14); tone(1320 + streak * 70, 0.3, 'sine', 0.1, null, 0.07); },
    miss: function () { tone(300, 0.25, 'triangle', 0.1, 190); },
    drop: function () { tone(620, 0.4, 'sine', 0.07, 240); },
    splash: function (hard) { noise(hard ? 0.7 : 0.45, hard ? 0.3 : 0.16, hard ? 500 : 1100); },
    thud: function () { tone(74, 0.35, 'sine', 0.28, 40); noise(0.25, 0.12, 400); },
    stall: function () { tone(1180, 0.13, 'square', 0.045); },
    thunder: function () { noise(1.1, 0.2, 220); },
    click: function () { tone(540, 0.07, 'triangle', 0.09); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.34, 'triangle', 0.13, null, i * 0.13); }); },
    lose: function () { [392, 330, 262].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.12, null, i * 0.18); }); }
  };
})();
