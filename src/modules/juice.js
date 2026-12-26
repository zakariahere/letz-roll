// Juice: how riding feels. Speed widens and streaks the picture, a landing thumps the camera and kicks up dust or snow, the bell and
// every find answer with light, and the tyres leave a line in fresh snow. Runs after all gameplay modules, so it may nudge the camera
// once the bike has placed it. It owns no gameplay: take this file away and the game plays the same.
import * as THREE from 'three';
import { clamp, damp, smooth } from '../core/util.js';

const N = 224, TRACK = 220; // particles, segments of tyre track

export default async function create(ctx) {
  const { scene, camera, state, env, events, services, quality } = ctx, P = state.player, group = new THREE.Group(); group.name = 'juice'; scene.add(group);
  const add = (o, order) => { o.frustumCulled = false; o.renderOrder = order; group.add(o); return o; };

  // --- one pool of points for every puff, spark and ring. Colour is premultiplied: alpha 0 makes a particle glow instead of cover.
  const pos = new Float32Array(N * 3), dat = new Float32Array(N * 4), aux = new Float32Array(N * 2), g = new THREE.BufferGeometry(), dyn = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage), aP = dyn(pos, 3), aD = dyn(dat, 4), aA = dyn(aux, 2); g.setAttribute('position', aP); g.setAttribute('dat', aD); g.setAttribute('aux', aA);
  const pts = add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { h: { value: 720 } },
    vertexShader: 'attribute vec4 dat; attribute vec2 aux; varying vec4 vD; varying float vS; uniform float h; void main(){ vD = dat; vS = aux.y; vec4 p = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * p; gl_PointSize = min( 520., aux.x * h * projectionMatrix[1][1] * .5 / max( .3, -p.z ) ); }',
    fragmentShader: 'varying vec4 vD; varying float vS; void main(){ float d = length( gl_PointCoord * 2. - 1. ); if ( d > 1. ) discard; float a = vS > 1.5 ? pow( 1. - d, 2.4 ) + smoothstep( .22, .04, d ) * 1.6 : vS > .5 ? smoothstep( .2, .0, abs( d - .8 ) ) : ( 1. - d * d ) * ( 1. - d * d ); float sh = vS < .5 ? .72 + .5 * ( 1. - gl_PointCoord.y ) : 1.; gl_FragColor = vec4( vD.rgb * a * sh, vD.a * a ); }' })), 9); pts.name = 'juice:air';
  // per particle: velocity, life, span, gravity, drag, size at birth and at death, colour, cover (0 = light), shape (0 puff, 1 ring, 2 spark), wait
  const vel = new Float32Array(N * 3), life = new Float32Array(N), span = new Float32Array(N).fill(1), prm = new Float32Array(N * 8), shp = new Uint8Array(N), hold = new Float32Array(N); let next = 0, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, sym = () => rnd() * 2 - 1;
  function emit(x, y, z, vx, vy, vz, t, s0, s1, r, gC, b, cover, shape = 0, grav = 0, drag = 2.5, wait = 0) {
    const i = next; next = (next + 1) % N; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; life[i] = span[i] = t; hold[i] = wait; shp[i] = shape;
    const o = i * 8; prm[o] = grav; prm[o + 1] = drag; prm[o + 2] = s0; prm[o + 3] = s1; prm[o + 4] = r; prm[o + 5] = gC; prm[o + 6] = b; prm[o + 7] = cover;
  }
  /** What the ground throws up: snow, spray or dust. */
  const DUST = { gravel: [.66, .60, .50, .4], dirt: [.52, .44, .34, .42], grass: [.50, .47, .36, .24], cobble: [.62, .59, .55, .28], rock: [.6, .57, .52, .3] };
  let light = 1; /* how bright a white thing is right now, in the units of the picture before exposure */
  function ground(out) { const lit = light; if (env.snow > .3) { out[0] = .93 * lit; out[1] = .96 * lit; out[2] = lit; out[3] = .62; } else if (env.wet > .3) { out[0] = .62 * lit; out[1] = .68 * lit; out[2] = .74 * lit; out[3] = .3; } else { const d = DUST[P.surface] ?? [.64, .62, .60, .22]; out[0] = d[0] * lit; out[1] = d[1] * lit; out[2] = d[2] * lit; out[3] = d[3]; } return out; }
  const C = [0, 0, 0, 0];
  function burst(x, y, z, n, power) { ground(C); C[3] = Math.max(C[3], .36); for (let i = 0; i < n; i++) { const a = (i + rnd()) / n * 6.2832, v = (.9 + rnd() * 1.3) * power; emit(x + Math.cos(a) * .25, y + .08, z + Math.sin(a) * .25, Math.cos(a) * v + P.vel.x * .25, .35 + rnd() * .9 * power, Math.sin(a) * v + P.vel.z * .25, .55 + rnd() * .5, .16, .55 + rnd() * .45 * power, C[0], C[1], C[2], C[3], 0, env.snow > .3 ? 2.5 : -.25, 2.8); } }
  function sparks(x, y, z, n, r, gC, b, up, out, t = .7, grav = 5) { for (let i = 0; i < n; i++) { const a = rnd() * 6.2832, v = out * (.35 + rnd() * .65); const k = .55 + light; emit(x, y, z, Math.cos(a) * v + P.vel.x * .8, up * (.5 + rnd() * .7), Math.sin(a) * v + P.vel.z * .8, t * (.6 + rnd() * .6), .09 + rnd() * .07, .02, r * k, gC * k, b * k, 0, 2, grav, 1.2, rnd() * .08); } }
  const ring = (x, y, z, r, gC, b, s1, t, wait = 0) => emit(x + P.vel.x * wait, y, z + P.vel.z * wait, P.vel.x, .25, P.vel.z, t, .12, s1, r, gC, b, 0, 1, 0, 0, wait);

  // --- wind: thin streaks that rush past the edge of the picture at speed
  const SN = Math.round(70 + 110 * quality.density), sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SN * 4 }, rnd), 4)); sg.instanceCount = SN;
  const wU = { uBox: { value: new THREE.Vector3(26, 9, 26) }, uShift: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, 1) }, uAmt: { value: 0 }, uLen: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) } };
  const wind = add(new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: wU,
    vertexShader: `attribute vec4 seed; uniform vec3 uBox, uShift, uDir; uniform float uAmt, uLen; varying vec2 vQ; varying float vA;
      void main() { vec3 r = mod( seed.xyz * uBox + uShift - cameraPosition, uBox ) - uBox * .5; float dist = length( r ), along = dot( r, uDir ), off = length( r - uDir * along );
        vec3 look = r / max( dist, .01 ), side = normalize( cross( uDir, look ) + 1e-4 ); vec3 e = abs( r ) / ( uBox * .5 ); vQ = position.xy;
        vA = uAmt * smoothstep( 1.0, .7, max( e.x, max( e.y, e.z ) ) ) * smoothstep( 1.3, 3.2, off ) * smoothstep( 1.5, 4.0, dist ) * step( fract( seed.w * 7.31 ), uAmt * 1.4 ) * ( .35 + .65 * seed.w );
        if ( vA < .004 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
        gl_Position = projectionMatrix * viewMatrix * vec4( cameraPosition + r + side * position.x * ( .006 + dist * .0011 ) + uDir * position.y * uLen * ( .6 + .8 * seed.w ), 1.0 ); }`,
    fragmentShader: 'uniform vec3 uCol; varying vec2 vQ; varying float vA; void main() { float a = ( 1.0 - vQ.x * vQ.x ) * smoothstep( 1.0, .0, abs( vQ.y ) ) * vA; gl_FragColor = vec4( uCol * a, a * .5 ); }' })), 10); wind.name = 'juice:wind'; wind.visible = false;

  // --- the line a tyre leaves in snow: a ribbon that follows the back wheel and fades as new snow covers it
  const tp = new Float32Array(TRACK * 4 * 3), tb = new Float32Array(TRACK * 4), ti = new Uint16Array(TRACK * 6), tg = new THREE.BufferGeometry(), tP = dyn(tp, 3), tB = dyn(tb, 1); tb.fill(-999); for (let i = 0; i < TRACK; i++) ti.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); tg.setAttribute('position', tP); tg.setAttribute('born', tB); tg.setIndex(new THREE.BufferAttribute(ti, 1));
  const tU = { uTime: ctx.uniforms.uTime, uSnow: ctx.uniforms.uSnow };
  const track = add(new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide, uniforms: tU,
    vertexShader: 'attribute float born; uniform float uTime; varying float vA; void main(){ float age = uTime - born; vA = smoothstep( 46., 22., age ) * smoothstep( .02, .12, age ); vec4 p = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * p; float d = max( 1., -p.z ), pull = .09 + d * .017; vec4 q = projectionMatrix * vec4( p.xyz * ( 1. - pull / d ), 1. ); gl_Position.z = q.z / q.w * gl_Position.w; }', /* streets are drawn a little towards the eye; the line must be a little more so */
    fragmentShader: 'uniform float uSnow; varying float vA; void main(){ gl_FragColor = vec4( .0, .004, .012, vA * smoothstep( .2, .6, uSnow ) * .42 ); }' })), 4); track.name = 'juice:track';
  let seg = 0, lastX = 1e9, lastZ = 0, lastY = 0, lx0 = 0, lz0 = 0, lx1 = 0, lz1 = 0, joined = false;
  function lay(x, y, z, yaw, w) { // one more piece of ribbon from the last wheel position to this one
    const sx = Math.cos(yaw) * w, sz = -Math.sin(yaw) * w, x0 = x - sx, z0 = z - sz, x1 = x + sx, z1 = z + sz;
    if (joined) { const o = seg * 12, t = ctx.uniforms.uTime.value; tp[o] = lx0; tp[o + 1] = lastY; tp[o + 2] = lz0; tp[o + 3] = lx1; tp[o + 4] = lastY; tp[o + 5] = lz1; tp[o + 6] = x0; tp[o + 7] = y; tp[o + 8] = z0; tp[o + 9] = x1; tp[o + 10] = y; tp[o + 11] = z1; tb.fill(t, seg * 4, seg * 4 + 4); seg = (seg + 1) % TRACK; tP.needsUpdate = tB.needsUpdate = true; }
    lx0 = x0; lz0 = z0; lx1 = x1; lz1 = z1; lastX = x; lastZ = z; lastY = y; joined = true;
  }

  // --- what happened
  const lastP = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(); let baseFov = camera.fov, myFov = -1;
  let trauma = 0, dip = 0, dipV = 0, vig = 0, blur = 0, widen = 0, skid = 0, dustAcc = 0, spPrev = 0, surge = 0;
  const near = d => !d || d.x === undefined || Math.hypot(d.x - P.pos.x, d.z - P.pos.z) < 6, riding = () => state.mode === 'ride' && !state.seat && !services.fair?.on;
  events.on('land', d => { if (!riding()) return; const k = clamp((d?.impact ?? 2) / 7, .15, 1); dipV -= .9 + 2.6 * k; trauma = Math.min(1, trauma + .18 + .3 * k); vig = Math.max(vig, .5 * k); burst(P.pos.x, P.pos.y, P.pos.z, Math.round(7 + 11 * k), .7 + .8 * k); });
  events.on('crash', d => { if (!riding() || !near(d)) return; trauma = 1; vig = 1; burst(P.pos.x, P.pos.y, P.pos.z, 14, 1.5); sparks(P.pos.x, P.pos.y + .5, P.pos.z, 12, 1.5, 1.0, .45, 2.6, 3.2, .5, 9); });
  events.on('bell', d => { if (!riding() || !near(d)) return; const s = Math.sin(P.yaw), c = Math.cos(P.yaw), x = P.pos.x + s * .5, y = P.pos.y + 1.3, z = P.pos.z + c * .5, k = .5 + light; ring(x, y, z, .95 * k, .74 * k, .34 * k, 2.4, .5); ring(x, y, z, .7 * k, .56 * k, .28 * k, 3.6, .75, .09); sparks(x, y, z, 4, 1.2, .95, .5, 1.1, .9, .5, 2.5); });
  events.on('collect', d => { const y = P.pos.y + 1, k = .5 + light; sparks(P.pos.x, y, P.pos.z, d?.kind === 'lion' ? 26 : 18, 1.5, 1.05, .32, 3.4, 2.4, 1.1, 3.2); ring(P.pos.x, y, P.pos.z, .9 * k, .66 * k, .25 * k, 3.2, .55); ring(P.pos.x, y + .3, P.pos.z, .6 * k, .45 * k, .22 * k, 4.6, .85, .1); surge = 1; });
  events.on('quest', d => { if (d?.type !== 'done') return; const y = P.pos.y + 1.3, T = [[1.5, .16, .2], [1.4, 1.4, 1.4], [.25, .7, 1.5], [1.5, 1.05, .3]]; for (let i = 0; i < 4; i++) sparks(P.pos.x, y, P.pos.z, 11, ...T[i], 4.6, 3.6, 1.6, 2.6); ring(P.pos.x, y + .5, P.pos.z, .7 * (.5 + light), .52 * (.5 + light), .24 * (.5 + light), 5.2, 1.0); surge = 1; });
  events.on('mode', () => { joined = false; trauma = dip = dipV = 0; });

  function update(dt, t) {
    const sky = services.sky, fc = scene.fog?.color, hc = sky?.hemi?.color; light = (sky?.sun?.intensity ?? 2) * .16 + (fc ? fc.r * .21 + fc.g * .72 + fc.b * .07 : .5) + (hc ? (hc.r * .21 + hc.g * .72 + hc.b * .07) * .3 : .2) + .2 * env.night;
    const post = sky?.post, body = services.bike?.body, fly = services.fly, sp = Math.abs(P.speed), own = riding() && !!body && !fly?.photo?.on && !fly?.busy && services.bike.object3d.visible, fast = own ? smooth(12.5, 29, sp) : 0;
    // camera: landing dip on a spring, shake from knocks, a wider lens and a tremble at motorbike speed, a breath of zoom on every find
    dipV += (-170 * dip - 17 * dipV) * dt; dip = clamp(dip + dipV * dt, -.16, .08); trauma = Math.max(0, trauma - dt * 1.9); vig = Math.max(0, vig - dt * 2.4); surge = Math.max(0, surge - dt * 2.2);
    const acc = dt > 0 ? (sp - spPrev) / dt : 0; spPrev = sp; widen = damp(widen, own ? 7.5 * fast + clamp(acc * .35, 0, 2.2) : 0, 4, dt); blur = damp(blur, fast * .095, 5, dt);
    if (own && (!camera.position.equals(lastP) || !camera.quaternion.equals(lastQ))) { // only on top of a camera the bike has just placed, never twice on the same one
      const s = trauma * trauma, first = !!services.bike.cam?.first, k = first ? .45 : 1; camera.position.y += dip * k + Math.sin(t * 57) * .005 * fast;
      camera.rotateZ((Math.sin(t * 43) * .6 + Math.sin(t * 71 + 1.3) * .4) * s * .034 * k + Math.sin(t * 37) * .0016 * fast); camera.rotateX((Math.sin(t * 51 + 2) * .6 + Math.sin(t * 83) * .4) * s * .02 * k + dip * .10 * k);
      if (camera.fov !== myFov) baseFov = camera.fov; const f = baseFov + widen - 1.6 * Math.sin(surge * Math.PI) * surge; if (Math.abs(f - camera.fov) > .02) { camera.fov = myFov = f; camera.updateProjectionMatrix(); }
      lastP.copy(camera.position); lastQ.copy(camera.quaternion);
    }
    if (post) { post.fx.blur = own ? blur : 0; post.fx.vig = 1 + vig * .9; }
    // wind streaks
    const w = own ? smooth(10, 26, sp) : 0; wind.visible = w > .02; if (wind.visible) { const u = wU.uDir.value.copy(P.vel); if (u.lengthSq() > 1) u.normalize(); else u.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); wU.uShift.value.addScaledVector(u, -sp * dt * .9); const b = wU.uBox.value, sh = wU.uShift.value; sh.x %= b.x; sh.y %= b.y; sh.z %= b.z; wU.uAmt.value = w * .5; wU.uLen.value = .5 + sp * .045; const l = light * .85; wU.uCol.value.setRGB(l, l, l * 1.04); }
    // wheels: a skid throws dust, loose ground trails it, snow keeps the line
    if (own && P.grounded && sp > 1) {
      const ys = Math.sin(P.yaw), yc = Math.cos(P.yaw), rx = P.pos.x - ys * .55, rz = P.pos.z - yc * .55, gy = body.gy ?? P.pos.y;
      if (P.braking && sp > 4.5) { skid += dt * (6 + sp * 1.6); while (skid > 1) { skid--; ground(C); emit(rx + sym() * .06, gy + .06, rz + sym() * .06, ys * sp * .35 + sym() * .5, .25 + rnd() * .5, yc * sp * .35 + sym() * .5, .45 + rnd() * .35, .12, .5 + rnd() * .3, C[0], C[1], C[2], Math.max(C[3], .22), 0, -.3, 2.6); } }
      const loose = DUST[P.surface]; if (loose && env.snow < .3 && env.wet < .3 && sp > 5) { dustAcc += dt * sp * .5 * loose[3] * 3; while (dustAcc > 1) { dustAcc--; ground(C); emit(rx + sym() * .08, gy + .05, rz + sym() * .08, ys * sp * .3 + sym() * .4, .2 + rnd() * .4, yc * sp * .3 + sym() * .4, .6 + rnd() * .5, .12, .6 + rnd() * .5, C[0], C[1], C[2], C[3] * .8, 0, -.35, 2.2); } }
      if (env.snow > .25 && !P.deck) { const d = Math.hypot(rx - lastX, rz - lastZ); if (d > 3) joined = false; if (d > .3 || !joined) lay(rx, gy + .035, rz, P.yaw, P.motor ? .075 : .045); } else joined = false;
    } else joined = false;
    // particles
    const h = ctx.renderer.domElement.height * (post?.scale ?? 1); pts.material.uniforms.h.value = h;
    for (let i = 0; i < N; i++) {
      const o4 = i * 4, o3 = i * 3; if (life[i] <= 0) { if (aux[i * 2]) { aux[i * 2] = 0; dat[o4] = dat[o4 + 1] = dat[o4 + 2] = dat[o4 + 3] = 0; } continue; }
      if (hold[i] > 0) { hold[i] -= dt; aux[i * 2] = 0; continue; } life[i] -= dt; const u = clamp(life[i] / span[i], 0, 1), o = i * 8, dr = Math.exp(-prm[o + 1] * dt); vel[o3 + 1] -= prm[o] * dt; vel[o3] *= dr; vel[o3 + 1] *= dr; vel[o3 + 2] *= dr; pos[o3] += vel[o3] * dt; pos[o3 + 1] += vel[o3 + 1] * dt; pos[o3 + 2] += vel[o3 + 2] * dt;
      const e = 1 - u, a = shp[i] === 1 ? u * u : shp[i] === 2 ? Math.min(1, u * 2.2) : u * Math.min(1, e * 7); aux[i * 2] = prm[o + 2] + (prm[o + 3] - prm[o + 2]) * (shp[i] === 1 ? 1 - u * u : e); aux[i * 2 + 1] = shp[i]; const m = a * (prm[o + 7] > 0 ? prm[o + 7] : 1); dat[o4] = prm[o + 4] * m; dat[o4 + 1] = prm[o + 5] * m; dat[o4 + 2] = prm[o + 6] * m; dat[o4 + 3] = prm[o + 7] * a;
    }
    aP.needsUpdate = aD.needsUpdate = aA.needsUpdate = true;
  }
  services.juice = { burst, sparks, ring, get trauma() { return trauma; }, set trauma(v) { trauma = clamp(v, 0, 1); } };
  return { update };
}
