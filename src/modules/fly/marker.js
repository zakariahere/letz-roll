// The landing marker: a gold ring draped on the street, a faint x-ray copy behind buildings, a light column, and a street-name tag.
import { clamp, damp } from '../../core/util.js';
const SEG = 72, ROWS = 7, REACH = 1.6;
export function createMarker(ctx) {
  const { THREE, ground, scene } = ctx, n = (SEG + 1) * ROWS, pos = new Float32Array(n * 3), polar = new Float32Array(n * 2), idx = [];
  for (let j = 0, k = 0; j < ROWS; j++) for (let i = 0; i <= SEG; i++, k++) { polar[k * 2] = j / (ROWS - 1) * REACH; polar[k * 2 + 1] = i / SEG * Math.PI * 2; if (j < ROWS - 1 && i < SEG) { const a = k, b = k + 1, c = k + SEG + 1, d = c + 1; if (j) idx.push(a, b, c); idx.push(b, d, c); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('polar', new THREE.BufferAttribute(polar, 2)); geo.setIndex(idx);
  const U = { uT: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight, uSnow: ctx.uniforms.uSnow, uA: { value: 0 } };
  const vert = 'attribute vec2 polar; varying vec2 vP; void main(){ vP = polar.x * vec2(sin(polar.y), cos(polar.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
  // vP.y points the way you will ride. Ring, soft dark halo for contrast on snow and pale paving, a slow pulse, and a chevron ahead.
  const frag = `varying vec2 vP; uniform float uT, uNight, uSnow, uA; uniform float uGhost;
    float band(float d, float w, float aa){ return 1. - smoothstep(w - aa, w + aa, abs(d)); }
    void main(){ float r = length(vP), aa = max(fwidth(r) * .9, .004);
      float ring = band(r - 1., .09, aa), pulse = fract(uT * .45), wave = band(r - pulse * .92, .03, aa * 1.5) * (1. - pulse) * .55;
      vec2 q = vP - vec2(0., 1.42); float ch = band(q.y + abs(q.x) * .8, .06, aa) * (1. - smoothstep(.24 - aa, .24 + aa, abs(q.x)));
      float dotc = 1. - smoothstep(.09 - aa, .09 + aa, r), gold = max(max(ring, wave), max(ch, dotc));
      float halo = max((1. - smoothstep(.06, .24, abs(r - 1.))) * mix(.42, .7, uSnow), (1. - smoothstep(.0, 1., r)) * .16);
      vec3 col = mix(vec3(.012, .02, .045), vec3(1., .56, .10) * mix(mix(1.5, .8, uSnow), 1.1, uNight), gold); float a = max(gold, halo) * uA;
      if (uGhost > .5) { a = max(ring, ch) * uA * .55; col = vec3(1., .62, .2); } if (a < .004) discard; gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const mat = ghost => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...U, uGhost: { value: ghost } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, depthFunc: ghost ? THREE.GreaterDepth : THREE.LessEqualDepth });
  const ring = new THREE.Mesh(geo, mat(0)), xray = new THREE.Mesh(geo, mat(1));
  const tube = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); tube.translate(0, .5, 0);
  const beam = new THREE.Mesh(tube, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying float vH; varying vec3 vN, vV; void main(){ vH = position.y; vec4 p = modelViewMatrix * vec4(position, 1.); vV = -p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vH; varying vec3 vN, vV; uniform float uNight, uSnow, uA; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(max(0., 1. - vH), 1.6) * f * f * uA * mix(mix(.85, .95, uSnow), .6, uNight); if (a < .003) discard; a = min(a, 1.); gl_FragColor = vec4(vec3(1., mix(.60, .30, uSnow), mix(.16, .015, uSnow)) * mix(mix(1.5, .85, uSnow), .9, uNight), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  const group = new THREE.Group(); group.name = 'fly-marker'; for (const [i, m] of [xray, ring, beam].entries()) { m.frustumCulled = false; m.renderOrder = 1010 + i; group.add(m); } group.visible = false; scene.add(group);

  const tag = document.createElement('div'); tag.setAttribute('role', 'status');
  tag.style.cssText = 'position:absolute;left:0;top:0;opacity:0;visibility:hidden;will-change:transform;pointer-events:none;white-space:nowrap;padding:7px 13px 8px;border-radius:10px;background:rgba(13,22,38,.86);color:#fff6e6;font:600 15px/1.2 system-ui,sans-serif;box-shadow:0 3px 14px rgba(0,0,0,.28);transition:opacity .16s';
  const name = document.createElement('div'), hint = document.createElement('div'); hint.style.cssText = 'font-weight:400;font-size:12.5px;color:#f3c983;margin-top:1px'; hint.textContent = 'Click to ride here'; tag.append(name, hint); ctx.ui.append(tag);

  const v = new THREE.Vector3(), cur = { x: 0, y: 0, z: 0, yaw: 0, r: 0 }, laid = { x: 1e9, z: 0, yaw: 0, r: 0 }; let alpha = 0, W = 0, shown = '', landings = 0;
  function drape(d) { // lay every ring vertex on the street surface
    if (Math.hypot(cur.x - laid.x, cur.z - laid.z) < .02 && Math.abs(cur.r - laid.r) < .02 * cur.r && Math.abs(cur.yaw - laid.yaw) < .01) return;
    laid.x = cur.x; laid.z = cur.z; laid.r = cur.r; laid.yaw = cur.yaw; const up = .12 + d * .003;
    for (let k = 0; k < n; k++) { const r = polar[k * 2] * cur.r, a = polar[k * 2 + 1] + cur.yaw, x = cur.x + Math.sin(a) * r, z = cur.z + Math.cos(a) * r; pos[k * 3] = x - cur.x; pos[k * 3 + 1] = Math.max(ground.height(x, z, cur.y + .6), cur.y - r * .5) - cur.y + up; pos[k * 3 + 2] = z - cur.z; } // edge vertices do not fall into a gorge beside a bridge
    geo.attributes.position.needsUpdate = true;
  }
  return {
    group, get alpha() { return alpha; }, landed() { if (++landings >= 3) hint.style.display = 'none'; W = 0; },
    hide() { alpha = 0; group.visible = false; tag.style.opacity = 0; tag.style.visibility = 'hidden'; },
    /** target: a landing spot or null. showTag: hide the text while diving. */
    update(dt, target, camera, showTag) {
      alpha = clamp(alpha + (target ? dt * 6 : -dt * 5), 0, 1); group.visible = alpha > .01; U.uA.value = alpha;
      if (target) {
        const d = Math.hypot(camera.position.x - target.x, camera.position.y - target.y, camera.position.z - target.z), r = clamp(d * .034, 1.5, 22), snap = alpha < .25, k = snap ? 1e3 : 16;
        cur.x = damp(cur.x, target.x, k, dt); cur.y = damp(cur.y, target.y, k, dt); cur.z = damp(cur.z, target.z, k, dt); cur.r = damp(cur.r, r, snap ? 1e3 : 8, dt); cur.yaw += Math.atan2(Math.sin(target.yaw - cur.yaw), Math.cos(target.yaw - cur.yaw)) * (1 - Math.exp(-k * dt));
        drape(d); group.position.set(cur.x, cur.y, cur.z); beam.scale.set(cur.r * .42, 9 + d * .16, cur.r * .42);
      }
      const on = !!target && showTag; let vis = on;
      if (on) {
        if (shown !== target.name) { shown = target.name; name.textContent = shown; W = 0; } if (!W) W = tag.offsetWidth;
        v.set(cur.x, cur.y, cur.z).project(camera); vis = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
        const sx = clamp((v.x * .5 + .5) * innerWidth + 26, 8, innerWidth - W - 8), sy = clamp((.5 - v.y * .5) * innerHeight + 18, 8, innerHeight - 62); tag.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
      }
      const o = vis ? '1' : '0'; if (tag.style.opacity !== o) { tag.style.opacity = o; tag.style.visibility = vis ? 'visible' : 'hidden'; }
    },
  };
}
