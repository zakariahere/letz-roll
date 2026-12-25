// Fireworks: a show over Pont Adolphe every night from 22:00 to 23:00, a salute when a job is done, and a rocket of your own on K.
// All sparks live in one ring buffer and move in the vertex shader, so a burst costs one small upload. Services: fireworks.
import * as THREE from 'three';
import { rng } from '../core/util.js';
import { createShow, inShow, progress, shell, sparks } from './fireworks/show.js';

const N = 16384, ROW = new Float32Array(400 * 9);
export default async function create(ctx) {
  const { scene, events, env, state, renderer, camera, services } = ctx;
  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), T = new Float32Array(N * 2).fill(-1e4), C = new Float32Array(N * 3), S = new Float32Array(N * 2);
  const g = new THREE.BufferGeometry(), A = { position: [P, 3], aV: [V, 3], aT: [T, 2], aC: [C, 3], aS: [S, 2] }, attrs = [];
  for (const k in A) { const a = new THREE.BufferAttribute(...A[k]); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); attrs.push(a); }
  const uScale = { value: 600 }, mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: ctx.uniforms.uTime, uScale },
    vertexShader: `uniform float uTime, uScale; attribute vec3 aV, aC; attribute vec2 aT, aS; varying vec4 vC;
      void main() { float age = uTime - aT.x, k = age / max(aT.y, 1e-3); if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
        vec3 p = position + aV * (1. - exp(-1.5 * age)) / 1.5 + vec3(0., -2.3 * age * age, 0.); vec4 mv = modelViewMatrix * vec4(p, 1.);
        float fade = pow(1. - k, 1.4), tw = aS.y > 0. ? mix(1., step(.55, fract(sin(dot(position.xz + aV.xy, vec2(12.9898, 78.233))) * 43758.5 + uTime * (7. + 9. * aS.y))) * 1.8, aS.y * smoothstep(.25, .5, k)) : 1.;
        float px = aS.x * uScale / max(1., -mv.z); gl_PointSize = clamp(px, 1.6, 64.); vC = vec4(mix(aC, vec3(1., .55, .25), k * k * .5), fade * tw * min(1., px / 1.6) * 3.6); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec4 vC; void main() { float d = length(gl_PointCoord - .5) * 2., a = max(0., 1. - d); a = a * a * (1. + 2. * a); gl_FragColor = vec4(vC.rgb * vC.a * a, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const pts = new THREE.Points(g, mat); pts.name = 'fireworks'; pts.frustumCulled = false; pts.matrixAutoUpdate = false; pts.renderOrder = 3; pts.visible = false; scene.add(pts);

  let head = 0, lo = N, hi = -1, wrapped = false, quietAt = 0, boomAt = 0, keyAt = 0, was = false, told = false;
  function emit(x, y, z, vx, vy, vz, t, life, r, gr, b, size, tw) {
    const i = head; head = (head + 1) % N; if (!head) wrapped = true; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz; T[i * 2] = t; T[i * 2 + 1] = life; C[i * 3] = r; C[i * 3 + 1] = gr; C[i * 3 + 2] = b; S[i * 2] = size; S[i * 2 + 1] = tw;
    if (i < lo) lo = i; if (i > hi) hi = i; if (t + life > quietAt) quietAt = t + life;
  }
  function upload() {
    if (hi < 0) return; for (const a of attrs) { a.clearUpdateRanges(); if (!wrapped) a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize); a.needsUpdate = true; } lo = N; hi = -1; wrapped = false;
  }

  const show = createShow(), R = rng(2022), flying = [], later = [], booms = [];
  function launch(s, t) { flying.push({ s, t0: t, x: s.from[0], y: s.from[1], z: s.from[2] }); events.emit('sound', { name: 'whoosh', x: s.from[0], y: s.from[1], z: s.from[2], gain: .7 }); }
  function burst(s, t) {
    const [x, y, z] = s.to, n = sparks(s, ROW); for (let i = 0; i < n; i++) { const o = i * 9; emit(x, y, z, ROW[o], ROW[o + 1], ROW[o + 2], t, ROW[o + 3], ROW[o + 4], ROW[o + 5], ROW[o + 6], ROW[o + 7], ROW[o + 8]); }
    emit(x, y, z, 0, 0, 0, t, .16, 1, .95, .85, 46, 0); // the flash
    const c = camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z); booms.push({ at: t + d / 340, x, y, z, gain: .7 + .3 * s.size });
  }
  /** A rocket from any spot: [x, y, z]. */
  const fire = (from, t = ctx.uniforms.uTime.value, delay = 0) => { const s = shell(R, { from }); if (delay) later.push({ at: t + delay, s }); else launch(s, t); };
  events.on('key', k => {
    if (k !== 'KeyK' || state.mode === 'title' || state.paused) return; const t = ctx.uniforms.uTime.value; if (t - keyAt < .3) return; keyAt = t;
    const p = state.player.pos, c = camera.position; fire(state.mode === 'ride' ? [p.x, p.y + 1.2, p.z] : [c.x, c.y - 6, c.z], t);
    if (!told) { told = true; events.emit('toast', { text: 'Rockets are on the house. The big show starts at 22:00 over Pont Adolphe', icon: '🎆', ms: 5000 }); }
  });
  events.on('quest', e => { if (e?.type !== 'done' || state.mode !== 'ride') return; const p = state.player.pos, t = ctx.uniforms.uTime.value; for (let i = 0; i < 3; i++) fire([p.x + (R() - .5) * 14, p.y + 1.5, p.z + (R() - .5) * 14], t, .5 + i * .45); });
  services.fireworks = { fire, get flying() { return flying.length; }, get busy() { return pts.visible; }, sparks: N };

  return {
    update(dt, t) {
      const on = inShow(env.time) && env.night > .4;
      if (on !== was) { was = on; if (on) { show.reset(); if (state.mode !== 'title') events.emit('toast', { text: 'Fireworks over Pont Adolphe until 23:00', icon: '🎆', ms: 6000, tag: 'fireworks' }); } }
      if (on) for (const s of show.step(dt, progress(env.time))) launch(s, t);
      for (let i = later.length - 1; i >= 0; i--) if (t >= later[i].at) { launch(later[i].s, t); later.splice(i, 1); }
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i], s = f.s, u = (t - f.t0) / s.rise;
        if (u >= 1) { burst(s, t); flying.splice(i, 1); continue; }
        const e = 1 - (1 - u) * (1 - u), w = Math.sin(u * 23 + s.seed) * 1.2 * u; f.x = s.from[0] + (s.to[0] - s.from[0]) * e + w; f.y = s.from[1] + (s.to[1] - s.from[1]) * e; f.z = s.from[2] + (s.to[2] - s.from[2]) * e - w;
        for (let k = 0; k < 2; k++) emit(f.x, f.y, f.z, (R() - .5) * 3, -4 - R() * 5, (R() - .5) * 3, t, .35 + R() * .4, 1, .7, .32, 1.7, 0);
      }
      for (let i = booms.length - 1; i >= 0; i--) if (t >= booms[i].at) { const b = booms[i]; booms.splice(i, 1); if (t - boomAt > .2) { boomAt = t; events.emit('sound', { name: 'boom', x: b.x, y: b.y, z: b.z, gain: b.gain }); } }
      upload(); pts.visible = t < quietAt + .1;
      if (pts.visible) uScale.value = renderer.domElement.height * (services.sky?.post?.scale ?? 1) / (2 * Math.tan(camera.fov * Math.PI / 360)) * .9;
    },
  };
}
