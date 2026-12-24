// WebAudio plumbing. Works the same on a live AudioContext and on an OfflineAudioContext (see check.js).
// Rules that keep it clean: every level change is a ramp, sources start and stop at level zero, one-shots disconnect themselves,
// and the last stage before the volume knob is a clamp at -1.4 dBFS, so nothing can clip.
const CEIL = .85, MAXSHOTS = 110;
export function createEngine(ac, sounds) {
  const st = { shots: 0, peakShots: 0, dropped: 0, loops: 0, started: 0 }, now = () => ac.currentTime;
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, biquad = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  /** Smoothed parameter that skips writes too small to hear. */
  const P = (p, v = p.value) => { let last = v; p.value = v; return (x, tau = .05) => { if (Math.abs(x - last) <= Math.abs(last) * .012 + 1e-5) return; last = x; p.setTargetAtTime(x, ac.currentTime, tau); }; };

  // master: high-pass → compressor as limiter → soft clamp → volume → fade
  const fade = gain(0, ac.destination), volume = gain(1, fade), clampNode = ac.createWaveShaper(), curve = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = i / 2048 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + (CEIL - .6) * Math.tanh((a - .6) / (CEIL - .6))); } clampNode.curve = curve; clampNode.connect(volume);
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 14; comp.attack.value = .003; comp.release.value = .22; comp.connect(clampNode);
  const mix = biquad('highpass', 28, .7, comp), world = gain(1, mix), music = gain(0, mix), duck = gain(1, music);
  const bus = { mix, bike: biquad('highpass', 62, .6, world), beds: biquad('highpass', 58, .6, world), traffic: gain(1, world), fx: gain(1, world), music: duck, ui: gain(.6, mix) }, room = ac.createConvolver(), roomIn = gain(1, room), roomOut = gain(.8, mix); room.connect(roomOut); room.normalize = true;
  const send = { world: gain(1, roomIn), ui: roomIn }; music.connect(gain(.2, roomIn));
  const set = { volume: P(volume.gain, 0), fade: P(fade.gain, 0), world: P(world.gain, 1), sendWorld: P(send.world.gain, 1), music: P(music.gain, 0), comp };

  /** A looping bed. Its source only exists while it can be heard. */
  function loop(name, to, { type, f = 1000, q = .7, pan = false, tau = .08, eps = 4e-4 } = {}) {
    const p = pan ? ac.createStereoPanner() : null; p?.connect(to); const g = gain(0, p ?? to), fl = type ? biquad(type, f, q, g) : null, head = fl ?? g, sg = P(g.gain, 0), sf = fl && P(fl.frequency, f), sp = p && P(p.pan, 0); let src = null, sr = null, quiet = 0, lv = 0;
    return {
      get level() { return lv; }, get on() { return !!src; },
      set(level, rate = 1, freq = f, panTo = 0) {
        const t = now(); if (!(level > eps)) { lv = 0; if (src) { sg(0, tau); if (!quiet) quiet = t + tau * 9; else if (t > quiet) { const s = src; src = null; st.loops--; s.onended = () => s.disconnect(); s.stop(); } } return; }
        const buf = sounds.get(name); if (!buf) return; quiet = 0; lv = level; const fresh = !src;
        if (fresh) { src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate; src.connect(head); sr = P(src.playbackRate, rate); src.start(t, (t * 7.31 + st.started * 1.37) % buf.duration); st.loops++; st.started++; }
        sg(level, tau); if (!fresh) sr(rate, .06); sf?.(Math.min(freq, 18000), .1); sp?.(panTo, .06);
      },
    };
  }
  /** Play a sample once. hold/release cut it short without a click. Returns false when it is dropped. */
  function play(name, { at = 0, g = 1, rate = 1, pan = 0, to = bus.fx, lp = 0, wet = 0, attack = 0, hold = 0, release = .1, wetTo = send.world } = {}) {
    const buf = sounds.get(name); if (!buf || !(g > 5e-4)) return false; if (st.shots >= MAXSHOTS) { st.dropped++; return false; }
    const t = Math.max(at, now()), src = ac.createBufferSource(), vg = ac.createGain(), nodes = [src, vg]; src.buffer = buf; src.playbackRate.value = rate; src.loop = !!buf.loops; let tail = vg;
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = .5; src.connect(f); f.connect(vg); nodes.push(f); } else src.connect(vg);
    if (attack) { vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(g, t + attack); } else vg.gain.setValueAtTime(g, t);
    src.start(t); if (hold) { const t1 = t + Math.max(hold, attack); vg.gain.setValueAtTime(g, t1); vg.gain.setTargetAtTime(0, t1, release / 5); src.stop(t1 + release * 1.8); }
    if (pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); vg.connect(p); tail = p; nodes.push(p); } tail.connect(to); if (wet) { const w = gain(wet, wetTo); tail.connect(w); nodes.push(w); }
    st.shots++; st.peakShots = Math.max(st.peakShots, st.shots); src.onended = () => { for (const n of nodes) n.disconnect(); st.shots--; }; return true;
  }
  let ducked = 0; /** Lower the music for a moment. */
  const duckMusic = (to = .3, sec = 2.2) => { const t = now(); if (t + sec < ducked) return; ducked = t + sec; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(to, t, .09); duck.gain.setTargetAtTime(1, t + sec, .7); };
  return { ac, bus, send, set, loop, play, duckMusic, stats: st, sounds, setRoom: b => { room.buffer = b; } };
}
/** Samples as AudioBuffers. No context needed. */
export function toBuffer(s) { const b = new AudioBuffer({ length: s.ch[0].length, numberOfChannels: s.ch.length, sampleRate: s.sr }); s.ch.forEach((c, i) => b.copyToChannel(c, i)); b.loops = s.loop; return b; }
