// Short, event-driven Foley. Nothing is fetched or started before a gesture.
export function makeSound() {
  let ctx,
    bus,
    air,
    voices = 0,
    muted = true,
    stamp = {},
    total = 0;
  const state = () => ({ muted, voices, total, context: ctx?.state });
  function toggle() {
    if (!ctx) {
      ctx = new AudioContext();
      bus = ctx.createDynamicsCompressor();
      bus.threshold.value = -17;
      bus.ratio.value = 8;
      bus.connect(ctx.destination);
      air = ctx.createBuffer(
        1,
        Math.ceil(ctx.sampleRate * 1.2),
        ctx.sampleRate,
      );
      let d = air.getChannelData(0),
        seed = 71;
      for (let j = 0; j < d.length; j++) {
        seed = (seed * 16807) % 2147483647;
        d[j] = (2 * seed) / 2147483647 - 1;
      }
    }
    muted = !muted;
    if (muted) ctx.suspend();
    else {
      ctx.resume();
      emit("ready", 0);
    }
    return !muted;
  }
  function emit(kind, pan) {
    if (muted || !ctx || voices > 15) return;
    let t = ctx.currentTime;
    if (t - (stamp[kind] ?? -1) < 0.043) return;
    stamp[kind] = t;
    const [hz, end, dur, no, freq, volume] = {
      ready: [410, 650, 0.08, 0, 0, 0.08],
      salvo: [195, 58, 0.18, 0.18, 1400, 0.11],
      rail: [750, 91, 0.17, 0.08, 3600, 0.08],
      shot: [260, 82, 0.079, 0.08, 2300, 0.066],
      arc: [940, 185, 0.21, 0.04, 4200, 0.057],
      hit: [123, 44, 0.14, 0.17, 940, 0.08],
      collapse: [75, 28, 0.88, 0.35, 400, 0.24],
      kill: [115, 32, 0.37, 0.31, 870, 0.15],
      ability: [220, 1320, 0.3, 0.022, 1960, 0.085],
    }[kind];
    let p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.84, Math.min(0.84, pan));
    p.connect(bus);
    function rise(src, level) {
      const v = ctx.createGain();
      v.gain.setValueAtTime(0.0001, t);
      v.gain.linearRampToValueAtTime(level, t + 0.005);
      v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(v).connect(p);
    }
    let o = ctx.createOscillator();
    o.type = kind === "arc" ? "triangle" : "sine";
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(end, t + dur * 0.82);
    rise(o, volume);
    voices++;
    total++;
    o.onended = () => {
      voices--;
      p.disconnect();
    };
    o.start(t);
    o.stop(t + dur);
    if (no) {
      let s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter();
      s.buffer = air;
      f.type = "lowpass";
      f.frequency.value = freq;
      f.Q.value = 1.3;
      s.connect(f);
      rise(f, no);
      s.start(t);
      s.stop(t + dur);
    }
  }
  return { toggle, emit, state };
}
