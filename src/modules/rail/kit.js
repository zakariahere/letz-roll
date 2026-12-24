// Small geometry and material kit shared by track, stops and vehicles.
import * as THREE from 'three';

/** Growing triangle soup with position, normal, colour, uv and glow (how much a vertex shines at night). */
export class Soup {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.g = []; this.t = 0; }
  vert(x, y, z, nx, ny, nz, c, u = 0, v = 0, g = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0], c[1], c[2]); this.u.push(u, v); this.g.push(g); }
  /** Flat quad a,b,c,d turned towards hint. uv = [[u,v]*4] */
  quad(a, b, c, d, hint, col, uv, g = 0) {
    let nx = (c[1] - a[1]) * (d[2] - b[2]) - (c[2] - a[2]) * (d[1] - b[1]), ny = (c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]), nz = (c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0]); const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    const f = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0, s = (f ? -1 : 1) / l, q = [a, b, c, d], o = f ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; nx *= s; ny *= s; nz *= s;
    for (const i of o) { const v = q[i], w = uv?.[i]; this.vert(v[0], v[1], v[2], nx, ny, nz, col, w?.[0], w?.[1], g); } this.t += 2;
  }
  /** Box in a frame: o origin [x,y,z], f forward [x,z] unit, spans along [a0,a1], left [b0,b1], up [y0,y1]. */
  box(o, f, a0, a1, b0, b1, y0, y1, col, { g = 0, bottom = false, uv } = {}) {
    const P = (a, b, y) => [o[0] + f[0] * a + f[1] * b, o[1] + y, o[2] + f[1] * a - f[0] * b], F = [f[0], 0, f[1]], L = [f[1], 0, -f[0]], N = v => v.map(q => -q), U = uv && [uv, uv, uv, uv];
    this.quad(P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1), [0, 1, 0], col, U, g); if (bottom) this.quad(P(a0, b0, y0), P(a1, b0, y0), P(a1, b1, y0), P(a0, b1, y0), [0, -1, 0], col, U, g);
    this.quad(P(a1, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a1, b0, y1), F, col, U, g); this.quad(P(a0, b0, y0), P(a0, b1, y0), P(a0, b1, y1), P(a0, b0, y1), N(F), col, U, g);
    this.quad(P(a0, b1, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b1, y1), L, col, U, g); this.quad(P(a0, b0, y0), P(a1, b0, y0), P(a1, b0, y1), P(a0, b0, y1), N(L), col, U, g);
  }
  /** Thin bar between two points, square section 2r. */
  bar(a, b, r, col, g = 0) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l; const h = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let u = [d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]]; const m = Math.hypot(...u); u = u.map(q => q / m); const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [0, 1, 2].map(k => (u[k] * i + v[k] * j) * r));
    for (let i = 0; i < 4; i++) { const p = C[i], q = C[(i + 1) % 4], A = a.map((w, k) => w + p[k]), B = a.map((w, k) => w + q[k]), D = b.map((w, k) => w + p[k]), E = b.map((w, k) => w + q[k]); this.quad(A, B, E, D, p.map((w, k) => w + q[k]), col, null, g); }
  }
  geometry({ uv = true, color = true, glow = true } = {}) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); const n = new Int8Array(this.n.length); for (let i = 0; i < n.length; i++) n[i] = this.n[i] * 127; g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    if (color) { const c = new Uint8Array(this.c.length); for (let i = 0; i < c.length; i++) c[i] = Math.min(255, this.c[i] * 255); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); } if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); if (glow) { const q = new Uint8Array(this.g.length); for (let i = 0; i < q.length; i++) q[i] = Math.min(255, this.g[i] * 255); g.setAttribute('glow', new THREE.BufferAttribute(q, 1, true)); }
    g.computeBoundingSphere(); return g;
  }
}
export const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

/** Snow on faces that look up, wet darkening, and night glow by vertex. */
export function dress(mat, U, { glow = 0, snow = 1, key, tint = false, night = null } = {}) {
  mat.customProgramCacheKey = () => `rail-${key}`;
  mat.onBeforeCompile = s => {
    s.uniforms.uNight = U.uNight; s.uniforms.uSnow = U.uSnow; s.uniforms.uWet = U.uWet;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vRW; ${glow ? 'attribute float glow; varying float vGlow;' : ''}
      ${tint ? 'attribute vec2 fade; attribute vec2 slide; attribute vec3 tintA, tintB; attribute vec2 door; varying vec2 vFade; varying vec3 vTA, vTB;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${glow ? 'vGlow = glow;' : ''} ${tint ? 'vFade = fade; vTA = tintA; vTB = tintB; float dOpen = slide.y > 0. ? door.x : door.y; transformed.z += slide.x * dOpen; transformed.x += sign(slide.y) * abs(sign(slide.x)) * min(dOpen * 6., 1.) * .05;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 rw = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        rw = instanceMatrix * rw;
      #endif
      vRW = (modelMatrix * rw).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uNight, uSnow, uWet; varying vec3 vRW; ${glow ? 'varying float vGlow;' : ''} ${tint ? 'varying vec2 vFade; varying vec3 vTA, vTB;' : ''}
      float rHash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float rNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rHash(i), rHash(i + vec2(1, 0)), f.x), mix(rHash(i + vec2(0, 1)), rHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { ${tint ? 'float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), fm = smoothstep(0., .85, vFade.x) * (1. - smoothstep(.3, .6, (hi - lo) / max(hi, .01))); diffuseColor.rgb *= mix(vec3(1.), mix(vTB, vTA, smoothstep(.15, .95, vFade.x + vFade.y)), fm);' : ''}
        float up = inverseTransformDirection(normal, viewMatrix).y;
        diffuseColor.rgb *= 1. - .3 * uWet * smoothstep(.5, 1., up); roughnessFactor = mix(roughnessFactor, roughnessFactor * .45, uWet * smoothstep(.6, 1., up));
        float sn = uSnow * smoothstep(.55, .85, up) * ${snow.toFixed(2)} * smoothstep(.05, .5, uSnow * 1.1 - .55 * rNoise(vRW.xz * 1.7) + .1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .96), sn); roughnessFactor = mix(roughnessFactor, .9, sn); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${glow ? `totalEmissiveRadiance += diffuseColor.rgb * vGlow * (${glow.toFixed(2)} * uNight + .12);` : ''} ${night ? `totalEmissiveRadiance *= ${night};` : ''}`);
  };
  return mat;
}
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const texture = (c, { srgb = true, repeat = false, aniso = 8 } = {}) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (repeat) t.wrapT = THREE.RepeatWrapping; return t; };
