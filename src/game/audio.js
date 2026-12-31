// Small synthesised sounds. Nothing is created until unlock() runs inside a user gesture.
export function createAudio() {
  let ctx, noise, engine, on = true;
  const unlock = () => {
    if (!on) return;
    try {
      if (!ctx) {
        ctx = new AudioContext();
        noise = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { on = false; }
  };
  const ready = () => on && ctx?.state === 'running';
  const envelope = (vol, len) => {
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(ctx.destination);
    return g;
  };
  const tone = (type, f0, f1, vol, len) => {
    const o = ctx.createOscillator(), t = ctx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + len);
    o.connect(envelope(vol, len));
    o.start(); o.stop(t + len);
  };
  const hiss = (freq, vol, len) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = freq;
    s.connect(f).connect(envelope(vol, len));
    s.start(); s.stop(ctx.currentTime + len);
  };
  const play = fn => (...a) => { if (ready()) fn(...a); };
  return {
    unlock,
    set(v) { on = v; if (!v) this.engine(null); },
    step: play(run => hiss(run ? 900 : 650, run ? 0.12 : 0.07, 0.09)),
    kick: play(() => { tone('sine', 170, 45, 0.5, 0.16); hiss(1800, 0.2, 0.05); }),
    bell: play(() => [880, 1109, 1760].forEach((f, i) => tone('sine', f, f, 0.16 / (i + 1), 1.4))),
    chime: play(() => tone('triangle', 660, 990, 0.14, 0.25)),
    horn: play(() => [233, 294].forEach(f => tone('sawtooth', f, f * 0.98, 0.12, 0.7))),
    // speed 0..1, or null to switch the engine off
    engine(speed) {
      if (speed === null || !ready()) {
        if (engine) { engine.o.stop(); engine.g.disconnect(); engine = null; }
        return;
      }
      if (!engine) {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0;
        o.connect(f).connect(g).connect(ctx.destination);
        o.start();
        engine = { o, g };
      }
      engine.o.frequency.setTargetAtTime(42 + speed * 75, ctx.currentTime, 0.1);
      engine.g.gain.setTargetAtTime(0.07 + speed * 0.06, ctx.currentTime, 0.1);
    },
  };
}
