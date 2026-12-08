// Every sound is synthesised with Web Audio at play time: no audio files, nothing fetched.
(function () {
  let ctx = null, master = null, crowd = null, muted = false;

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  function burst(dur, freq, vol, q) {
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noiseBuffer(dur); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }

  TC.audio = {
    /** Browsers only allow sound after a key or click, so this is called from the first one. */
    unlock() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(ctx.destination);
      // A looping bed of filtered noise stands in for the crowd.
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      crowd = ctx.createGain();
      s.buffer = noiseBuffer(3); s.loop = true; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.6;
      crowd.gain.value = 0.05; s.connect(f); f.connect(crowd); crowd.connect(master); s.start();
    },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.6; return muted; },
    get muted() { return muted; },
    kick(power) { tone(150, 0.12, 'triangle', 0.5 * Math.min(1, power / 600 + 0.3), 50); burst(0.06, 1800, 0.12, 0.8); },
    bounce() { tone(220, 0.07, 'sine', 0.18, 110); },
    tackle() { burst(0.09, 700, 0.2, 1.2); },
    whistle(long) {
      const d = long ? 0.7 : 0.28;
      tone(2350, d, 'square', 0.1); tone(2480, d, 'square', 0.07);
    },
    save() { burst(0.5, 900, 0.22, 0.7); },
    goal() {
      burst(2.4, 800, 0.5, 0.5);
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 110));
    },
    crowdLevel(v) { if (crowd && ctx) crowd.gain.setTargetAtTime(v, ctx.currentTime, 0.4); },
  };
})();
