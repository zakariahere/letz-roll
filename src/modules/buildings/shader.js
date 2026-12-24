// One material draws every generic building: facades, roofs and trim. The shader rebuilds windows in metres from real wall sizes,
// with true parallax reveals, so nothing is stretched and no texture files are needed.
import { ShaderChunk } from 'three';
export const PER_ROW = 128, TEXELS = 8;

const VERT_PARS = /* glsl */`
attribute vec2 aUv; attribute vec4 aWall; attribute vec2 aId;
uniform vec3 uSunDir;
varying vec2 vFuv; varying vec3 vTV; flat varying vec4 vWall; flat varying vec2 vId; flat varying vec3 vSunT; flat varying vec3 vNw;
`;
const VERT = /* glsl */`
{ vec3 nW = normalize(normal); vec3 tU = abs(nW.y) > .99 ? vec3(1.,0.,0.) : normalize(cross(nW, vec3(0.,1.,0.))); vec3 tV = cross(tU, nW);
  vFuv = aUv * .015 - 320.; vWall = int(aId.y + .5) >> 13 == 2 ? aWall / 65535. : aWall * .015 - 320.; vId = aId; vNw = nW; vec3 e = cameraPosition - position; vTV = vec3(dot(e,tU), dot(e,tV), dot(e,nW)); vSunT = vec3(dot(uSunDir,tU), dot(uSunDir,tV), dot(uSunDir,nW)); }
`;
const FRAG_PARS = /* glsl */`
uniform highp sampler2D tB; uniform sampler2D tN; uniform float uNight, uWet, uSnow, uTime; uniform vec3 uSunDir;
varying vec2 vFuv; varying vec3 vTV; flat varying vec4 vWall; flat varying vec2 vId; flat varying vec3 vSunT; flat varying vec3 vNw;
float gRough, gMetal, gSun; vec3 gN, gEmis; bool gBent;
vec4 bd(int k){ int i = int(vId.x + .5); return texelFetch(tB, ivec2((i % ${PER_ROW}) * ${TEXELS} + k, i / ${PER_ROW}), 0); }
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; return fract(p * (p + p)); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ins(float x, float h, float w){ return clamp((h - abs(x)) / w + .5, 0., 1.); }
float stp(float a, float x, float w){ return clamp((x - a) / w + .5, 0., 1.); }
vec3 toW(vec3 t){ vec3 tU = abs(vNw.y) > .99 ? vec3(1.,0.,0.) : normalize(cross(vNw, vec3(0.,1.,0.))); return tU * t.x + cross(tU, vNw) * t.y + vNw * t.z; }
vec3 skyC(vec3 r, float s){
#ifdef USE_FOG
  vec3 hz = fogColor;
#else
  vec3 hz = vec3(.6,.7,.82);
#endif
  float up = clamp(r.y, 0., 1.); vec3 c = mix(hz, hz * vec3(.42,.58,.86), pow(up, .55));
  float a = atan(r.x, r.z) * 6.; float sk = .10 + .13 * h11(floor(a * 1.7) + s * 7.); // skyline of the houses opposite
  return mix(c * vec3(.5,.48,.45), c, smoothstep(sk - .02, sk + .03, r.y));
}
// Colour of a pane. q: -1..1 inside the pane, cell: stable id, off: office glazing
vec3 pane(vec2 q, vec2 cell, float seed, float litP, float off, vec3 tint, float curtain){
  vec3 V = normalize(vTV); float r = h21(cell + seed * 91.), r2 = h21(cell.yx * 1.7 + seed * 37.);
  vec3 n = normalize(vec3((r - .5) * .022, (r2 - .5) * .022, 1.)); vec3 R = toW(reflect(-V, n));
  float f = mix(.13, .34, off) + .8 * pow(1. - clamp(V.z, 0., 1.), 4.); vec3 sky = skyC(R, seed);
  // room behind: a cheap box with back wall, floor and ceiling
  vec2 pr = q - V.xy / max(V.z, .15) * (off > .5 ? .8 : .55); float inX = 1. - smoothstep(.75, 1.05, abs(pr.x)), inY = 1. - smoothstep(.7, 1.05, abs(pr.y));
  float cur = curtain * smoothstep(.52 - .4 * r2, .6 - .4 * r2, abs(q.x)) * step(.3, r); float blind = curtain * step(.8, r2) * smoothstep(-.1, 0., q.y - (r * 1.4 - .7));
  float fold = .86 + .14 * sin(q.x * 38.); float day = 1. - uNight;
  vec3 room = mix(vec3(.018,.02,.024), vec3(.06,.055,.05), inX * inY) * (.6 + .4 * day); room = mix(room, vec3(.42,.40,.36) * fold * (.25 + .4 * day), max(cur, blind) * .75);
  vec3 c = room * tint + sky * tint * f * (off > .5 ? 1.25 : .95);
  float lit = step(1. - litP, off > .5 ? mix(h21(vec2(floor(cell.x / 5.), cell.y) + seed * 13.), r, .45) : r) * smoothstep(.12 + r2 * .5, .3 + r2 * .5, uNight);
  vec3 lc = off > .5 ? mix(vec3(1.,.9,.72), vec3(.86,.94,1.), step(.6, seed)) : mix(vec3(1.,.58,.24), vec3(1.,.78,.48), r2);
  float shade = (.35 + .75 * inX * inY) * (1. - .25 * q.y * (off > .5 ? -1. : 1.)); shade *= mix(1., .62 * fold, max(cur, blind));
  gEmis += lc * lit * shade * (off > .5 ? .5 : .9) * (.55 + .6 * r2);
  return c * (1. - .75 * lit);
}
// Shop interior: a real box room behind the glass, with lit shelves, floor and ceiling spots.
vec3 shopRoom(vec2 q, vec2 hs, vec2 cell, float seed, vec3 V){
  vec3 d = -normalize(V); d.z = min(d.z, -.05); vec2 h = hs + vec2(.12, .1); const float D = 2.6; vec2 tw = (sign(d.xy) * h - q) / (d.xy + 1e-5 * sign(d.xy) + 1e-6); float tb = D / -d.z, t = min(tb, min(abs(tw.x), abs(tw.y))); vec3 p = vec3(q, 0.) + d * t; float z = -p.z;
  float th = h11(seed * 87. + cell.x * .0), k = h11(seed * 41.); vec3 wallC = mix(vec3(.62,.52,.38), mix(vec3(.55,.56,.54), vec3(.36,.22,.15), step(.66, th)), step(.33, th)), c; float w = max(fwidth(q.x), .004) * (1. + z);
  bool fl = abs(tw.y) <= t + 1e-4; if (fl && d.y < 0.) { c = vec3(.22,.15,.1) * (.8 + .3 * h11(floor(p.x * 5.) + floor(z * 1.2) * 7.)); }
  else if (fl) { vec2 l = vec2(fract(p.x * .9) - .5, fract(z * .9 - .2) - .5); c = vec3(.5) + vec3(2.6,2.2,1.6) * smoothstep(.16, .08, length(l)); }
  else { float along = t >= tb - 1e-4 ? p.x : z + 9.; float y = p.y + hs.y; vec2 sh = vec2(along * mix(2.1, 3.1, k), y * 1.75); vec2 id = floor(sh), f = fract(sh); float r = h21(id + seed * 61.), hh = .3 + .5 * h21(id.yx + seed * 23.); c = wallC;
    if (k < .72 && y < hs.y * 1.5) { float ww = w * 3.1; float it = ins(f.x - .5, .2 + .22 * r, ww) * (1. - stp(hh, f.y, w * 2.1)) * step(.15, r); vec3 g = mix(mix(vec3(.5,.24,.13), vec3(.62,.55,.4), step(.45, r)), mix(vec3(.16,.24,.3), vec3(.2,.3,.17), step(.86, r)), step(.7, r)); c = mix(wallC * .55, g, it); c = mix(c, wallC * 1.15, 1. - stp(.07, f.y, w * 2.1)); }
    else { // gallery wall: framed prints above a long wooden counter with a few objects on it
      float pi = floor(along * .62), ph = h11(pi + seed * 71.), ph2 = h11(pi * 3.1 + seed * 29.); vec2 pf = vec2((fract(along * .62) - .5) / .62, y - max(1.62, hs.y * 1.12)); float fr = ins(pf.x, .52, w) * ins(pf.y, .46, w), mt = ins(pf.x, .47, w) * ins(pf.y, .41, w), pic = ins(pf.x, .33, w) * ins(pf.y, .28, w);
      vec3 inkA = mix(vec3(.55,.2,.13), vec3(.13,.28,.36), step(.5, ph)), inkB = mix(vec3(.72,.55,.26), vec3(.3,.42,.27), step(.5, ph2)); float hill = stp(-.06 + .11 * sin(pf.x * (6. + 6. * ph) + ph * 6.), pf.y, w); vec3 art = mix(inkA, mix(inkB, vec3(.78,.7,.55), clamp(pf.y * 1.6 + .4, 0., 1.)), hill);
      c = mix(c, vec3(.13,.08,.05), fr); c = mix(c, vec3(.74,.7,.6), mt); c = mix(c, art, pic);
      float it2 = fract(along * 2.3), ir = h11(floor(along * 2.3) + seed * 17.); float ob = ins(it2 - .5, .14 + .2 * ir, w * 2.3) * ins(y - .84, .08 + .24 * ir, w) * step(.35, ir); c = mix(c, mix(vec3(.6,.33,.16), vec3(.22,.36,.38), step(.7, ir)), ob); c = mix(c, vec3(.24,.14,.08) * (.8 + .25 * step(.04, fract(along * .9))), 1. - stp(.84, y, w)); c = mix(c, vec3(.42,.27,.16), ins(y - .85, .03, w)); } }
  float lt = (.5 + .5 * clamp((p.y + hs.y) / (2. * hs.y), 0., 1.)) / (1. + .16 * z * z) * (.85 + .3 * k); vec3 col = c * lt * vec3(1.,.78,.5);
  // a low window display close to the glass
  vec2 pd = q - V.xy / max(V.z, .06 * length(V)) * .35; float yb = pd.y + hs.y; col = mix(col, vec3(.3,.24,.17) * vec3(1.,.82,.58), (1. - stp(.32, yb, w)) * step(-.1, yb) * step(.35, k));
  vec3 n = vec3(0.,0.,1.); vec3 vn = normalize(V); float f = .1 + .85 * pow(1. - clamp(vn.z, 0., 1.), 4.); float open = step(.3, h11(seed * 143.)); gEmis += col * (.05 + uNight * mix(.07, .3 + .16 * th, open)) * (1. - f * .6); // about a third of the shops have closed for the evening
  return col * .3 * (1. - uNight) + skyC(toW(reflect(-vn, n)), seed) * f * .95; }
vec3 stoneB(vec3 c, vec2 p, vec2 sz, vec2 w){ float row = floor(p.y / sz.y); vec2 q = vec2(p.x + mod(row, 2.) * sz.x * .5, p.y); vec2 id = floor(q / sz), l = (fract(q / sz) - .5) * sz; float fd = smoothstep(.9, .25, max(w.x / sz.x, w.y / sz.y) * 2.);
  float j = min(ins(l.x, sz.x * .5 - .012, w.x), ins(l.y, sz.y * .5 - .012, w.y)); return c * mix(1., (.9 + .2 * h21(id)) * mix(.72, 1., j), fd); }
vec3 wallFace(int flags){
  vec4 b0 = bd(0), b1 = bd(1), b3 = bd(3), b4 = bd(4), b5 = bd(5), b6 = bd(6), b7 = bd(7);
  int style = int(b0.w + .5); float u = vFuv.x, v = vFuv.y, L = vWall.x, H = vWall.y, fh = b1.w, seed = b5.x, gh = b5.y, nF = b5.z, bits = b5.w;
  bool blind = (flags & 1) != 0, front = (flags & 2) != 0, shop = (flags & 4) != 0, cA = (flags & 8) != 0, cB = (flags & 16) != 0, gable = (flags & 32) != 0, capped = (flags & 64) != 0; int doorB = (flags >> 8) & 15;
  bool quoin = mod(bits, 2.) > .5, rust = mod(floor(bits / 2.), 2.) > .5, brick = mod(floor(bits / 4.), 2.) > .5;
  vec2 w = max(fwidth(vFuv), vec2(.0015)); float gnd = (flags & 32) != 0 ? 0. : mix(vWall.z, vWall.w, clamp(u / L, 0., 1.)), ha = v - gnd; vec3 V = vTV; float iz = 1. / max(V.z, .06 * length(V));
  vec4 ns = texture2D(tN, (vFuv + seed * 17.) * vec2(.11, .083)), nl = texture2D(tN, (vFuv + seed * 53.) * .014);
  bool old = style == 1 || style == 2 || style == 9;
  vec3 col = b0.rgb * (.93 + .1 * ns.r + .1 * (nl.g - .5)); if (brick) col = stoneB(col, vFuv, vec2(.23,.075), w); if (style == 9 || style == 4) col = stoneB(col, vFuv, style == 9 ? vec2(.62,.31) : vec2(1.2,.62), w);
  vec3 trim = b1.rgb * (.9 + .16 * ns.g); gRough = .92;
  if (style == 8 || style == 7 && b4.w > .5) { float c = sin(u * 25.); float fd = smoothstep(.12, .03, w.x); col *= 1. + .13 * c * fd; gN = normalize(vec3(cos(u * 25.) * .28 * fd, 0., 1.)); gBent = true; gRough = .55; }
  // weathering: damp foot, streaks from the top
  col *= mix(.76, 1., smoothstep(0., .9, ha + ns.b * .5)); col *= 1. - .1 * smoothstep(.55, .85, texture2D(tN, vec2(u * .21 + seed, v * .012)).g) * smoothstep(H - 3.5, H, v);
  float fi, lv, fH; if (v >= gh) { fi = 1. + floor((v - gh) / fh); lv = v - gh - (fi - 1.) * fh; fH = fh; } else if (v >= 0.) { fi = 0.; lv = v; fH = gh; } else { fi = floor(v / fh); lv = v - fi * fh; fH = fh; }
  float base = v - lv; bool top = v > H - .05 || base + fH > H + .12;
  if (!capped) { // plinth, belts, quoins
    if (old || style == 0) { float p = 1. - stp(b7.x, ha, w.y); col = mix(col, old ? stoneB(trim * .82, vFuv, vec2(.7,.36), w) : b0.rgb * .55, p * (style == 0 ? .8 : 1.)); }
    if (rust && fi <= 0. && !blind) { float g = fract(v / .42) * .42; col = mix(trim * .97, trim * .6, ins(g - .02, .02, w.y) * smoothstep(.3, .05, w.y)); }
  }
  if (old && !blind) { if (quoin) { float row = floor(v / .34), ql = mod(row, 2.) < .5 ? .52 : .34; float e = 1e3; if (cA) e = u; if (cB) e = min(e, L - u); float q = ins(e, ql, w.x) * step(v, H); col = mix(col, trim * (.9 + .18 * h11(row + seed * 9.)) * (1. - .3 * ins(fract(v / .34) * .34, .012, w.y)), q); }
    if (style == 2 || rust) { float bl = v - gh; float s = ins(bl, .11, w.y); col = mix(col, trim, s); col *= 1. - .35 * ins(bl + .17, .05, w.y); }
    float fz = ins(v - H + .22, .24, w.y); if (!gable) col = mix(col, trim, fz); }
  if (style == 3) { float s = ins(lv, .11, w.y) * step(.5, fi); col = mix(col, b1.rgb * .86, s * step(.4, h11(seed * 77.))); }
  if (!old && style != 7 && style != 0 && !gable) col = mix(col, b1.rgb, ins(v - H, .22, w.y));
  if (blind || style == 11) return col;
  float M = .5;
  // garage door on sheds
  if (style == 7) { if (front && L > 2.7) { float c = abs(u - L * .5), hw = min(L * .5 - .3, 1.35); if (L > 5.6) { hw = 1.25; c = abs(abs(u - L * .5) - 1.55); } float d = ins(c, hw, w.x) * ins(ha - 1.02, 1.04, w.y); float rb = fract(ha / .42); vec3 dc = b4.rgb * (.85 + .15 * smoothstep(.0, .12, rb)); col = mix(col, dc, d); } return col; }
  if (gable && v > H) { // attic window in the gable triangle
    float gt = vWall.w; if (gt < 2.3) return col; vec2 p = vec2(u - L * .5, v - H - .95); vec2 hs = vec2(.45,.6); float dp = .16; vec2 q = p - V.xy * iz * dp; float o = ins(p.x, hs.x, w.x) * ins(p.y, hs.y, w.y); if (old) col = mix(col, trim, ins(p.x, hs.x + .14, w.x) * ins(p.y, hs.y + .14, w.y));
    vec3 gl = vec3(0.); if (o > 0.) { float i2 = ins(q.x, hs.x, w.x) * ins(q.y, hs.y, w.y); float fr = ins(q.x, hs.x - .07, w.x) * ins(q.y, hs.y - .07, w.y) * (1. - ins(q.x, .03, w.x)); vec3 e0 = gEmis; gl = pane(q / hs, vec2(3., 77.), seed, b6.w, 0., vec3(1.), 1.); gl = mix(b6.rgb, gl, fr); gEmis = mix(e0, gEmis, fr * o * i2); gl = mix(b0.rgb * .5, gl, i2); }
    return mix(col, gl, o); }
  if (style == 6 || style == 10) { // curtain wall
    float n = max(1., floor(L / b3.x + .5)), bw = L / n, bi = floor(u / bw), lu = u - (bi + .5) * bw; float sp = style == 10 ? .0 : .85; float far = smoothstep(.3, .9, w.x / bw * 2.), farV = smoothstep(.3, .9, w.y / fH * 2.);
    float isS = style == 10 ? 0. : 1. - stp(sp, lv, w.y); isS = mix(isS, sp / fH, farV); vec2 q = vec2(lu / (bw * .5), (lv - sp) / (fH - sp) * 2. - 1.);
    vec3 tint = mix(vec3(.62,.78,.86), vec3(.8,.82,.78), h11(seed * 31.)); if (style == 10) tint = vec3(.8,.95,.88); vec3 e0 = gEmis; vec3 g = pane(q, vec2(bi, fi), seed, b6.w, 1., tint, 0.); gEmis = mix(gEmis, vec3(1.,.86,.62) * uNight * .16, max(far, farV));
    vec3 spd = b0.rgb * .55 + skyC(toW(reflect(-normalize(V), vec3(0.,0.,1.))), seed) * .12; g = mix(g, spd, isS); gEmis *= 1. - isS;
    float mu = 1. - ins(lu, bw * .5 - .035, w.x); mu = max(mu, ins(lv - sp, .03, w.y) * (1. - farV)); mu = mix(mu, .06, far); gRough = mix(.09, .5, max(mu, isS * .5)); gMetal = 0.;
    if (v > H - .5 || (fi < 0.)) { gRough = .6; gEmis = e0; return b0.rgb * .8; } gEmis *= 1. - mu; return mix(g, b1.rgb, mu); }
  bool isShop = shop && fi == 0. && !capped; float ww = b3.y, wh = b3.z, sl = b3.w, pitch = b3.x, dp = b7.w;
  float av = L - 2. * M, nb = floor(av / pitch + .12); if (nb < 1. && L > ww + .8) nb = 1.;
  if (isShop) { nb = max(1., floor(av / 3.3 + .35)); if (L < 2.2) return col; } if (nb < 1.) return col;
  float bw = av / nb, bi = clamp(floor((u - M) / bw), 0., nb - 1.), lu = u - M - (bi + .5) * bw, cx = M + (bi + .5) * bw; float gc = mix(vWall.z, vWall.w, cx / L);
  if (top) return col; if (style == 5) ww = bw; else ww = min(ww, bw - .3);
  bool door = false; float litP = b6.w, curt = 1., arch = b7.z; vec2 c = vec2(0., base + sl + wh * .5), hs = vec2(ww, wh) * .5; float off = (style == 4 || style == 5) ? 1. : 0.; if (off > .5) curt = .35;
  if (isShop) { float b = max(gc, 0.); door = h11(bi + seed * 19.) < .3 || nb < 2. && L < 4.; float lo = gc + (door ? .06 : .42), hi = gh - .78; hs = vec2(bw * .5 - .2, (hi - lo) * .5); c.y = (hi + lo) * .5; dp = .22; arch = 0.; curt = 0.; if (hs.y < .5) return col; litP = 1.; }
  else if (front && int(bi) == doorB && fi == 0.) { door = true; hs = vec2(min(.56, bw * .5 - .15), 1.28); c.y = gc + 1.28; dp = .3; }
  else if (base + sl < gc + (capped ? .3 : .25)) return col;
  if (style == 9) { arch = hs.x; }
  vec2 p = vec2(lu, v - c.y); float sag = style == 9 ? hs.x * (1. - sqrt(max(0., 1. - p.x * p.x / (hs.x * hs.x)))) : arch * p.x * p.x / (hs.x * hs.x); vec2 pa = vec2(p.x, p.y + (p.y > 0. ? sag : 0.));
  float far = smoothstep(.22, .75, max(w.x / bw, w.y / fH)); float cov = min(.8, 4. * hs.x * hs.y / (bw * fH));
  float sw = isShop ? .0 : b7.y;
  if (isShop) { float zf = ins(lu, bw * .5 + 1., w.x) * step(gc, v); col = mix(col, b4.rgb * .8, zf * ins(v - (gh - .42), .34, w.y)); vec3 pc = old && h11(seed * 63.) < .5 ? trim : mix(b4.rgb, b1.rgb, .12); col = mix(col, pc, step(v, gh - .7) * step(0., ha)); gRough = .6; }
  if (sw > 0. && !isShop) { float s = ins(pa.x, hs.x + sw, w.x) * ins(pa.y + (door ? .0 : -.0), hs.y + sw, w.y); vec3 tc = trim * (1. - .22 * ins(fract(v / .38) * .38, .01, w.y) * smoothstep(.1, .02, w.y) * stp(hs.x, abs(p.x), w.x)); col = mix(col, tc, s);
    if (style == 2) { float ly = p.y - hs.y - sw - .1; float ln = ins(lu, hs.x + sw + .1, w.x) * ins(ly, .07, w.y); col = mix(col, trim * 1.08, ln); col *= 1. - .4 * ins(lu, hs.x + sw + .06, w.x) * ins(ly + .11, .04, w.y); float ks = ins(lu, .11 + .25 * max(0., p.y - hs.y), w.x) * ins(p.y - hs.y - .1, .16, w.y); col = mix(col, trim * 1.1, ks); } }
  if (!door && !isShop && style != 5) { float sy = p.y + hs.y + .05; float s = ins(lu, hs.x + max(.08, sw * .8), w.x); col = mix(col, old ? trim * 1.06 : vec3(.62,.61,.58), s * ins(sy, .055, w.y)); col *= 1. - .42 * s * ins(sy + .11, .055, w.y); col *= 1. - .12 * s * smoothstep(-1.1, -.1, sy) * step(sy, -.1) * ns.r; }
  int shut = int(b4.w + .5); if (shut == 1 && !door && !isShop) { float sW = hs.x - .02; float sx = abs(lu) - hs.x - sW * .5 - .03; if (hs.x + sW + .05 < bw * .5 + .02) { float s = ins(sx, sW * .5, w.x) * ins(p.y, hs.y + .02, w.y); float lv2 = fract((p.y + hs.y) / .075); vec3 sc = b4.rgb * mix(.85, .62 + .5 * lv2, smoothstep(.05, .015, w.y) * ins(sx, sW * .5 - .06, w.x) * (1. - ins(p.y, .06, w.y))); col = mix(col, sc, s); col *= 1. - .3 * ins(sx - .03, sW * .5, w.x) * ins(p.y + hs.y + .06, .03, w.y); } }
  float o = ins(pa.x, hs.x, w.x) * ins(pa.y, hs.y, w.y); vec3 wc = col, e0 = gEmis; gEmis = vec3(0.);
  if (o > 0. || far > 0.) {
    vec2 q = pa - V.xy * iz * dp * (1. - far); if (style == 5) q.x = pa.x; vec2 cell = vec2(bi, fi); vec3 g; float rr = h21(cell + seed * 91.);
    // which surface of the recess do we see
    vec2 t = (vec2(q.x > 0. ? 1. : -1., q.y > 0. ? 1. : -1.) * hs - pa) / (q - pa + 1e-5); float hit = min(t.x > 0. ? t.x : 9., t.y > 0. ? t.y : 9.); bool side = abs(q.x) > hs.x || abs(q.y) > hs.y;
    if (side && far < .99) { bool sx = (t.x > 0. ? t.x : 9.) < (t.y > 0. ? t.y : 9.); gN = sx ? vec3(-sign(q.x), 0., 0.) : vec3(0., -sign(q.y), 0.); gBent = o > .5; g = (old ? trim : b0.rgb) * (sx ? .85 : .8) * mix(1., .72, clamp(hit, 0., 1.)); }
    else {
      vec2 f = hs - (door && !isShop ? vec2(.05) : vec2(.065)); float gl = ins(q.x, f.x, w.x) * ins(q.y, f.y, w.y); vec2 pc = q / hs;
      if (door && !isShop) { vec3 dc = b7.z >= 0. ? bd(2).rgb * 0. + mix(b4.rgb, b6.rgb * .2, shut == 1 ? .0 : .55) : b4.rgb; float ty = q.y - hs.y + .42; float tr = ins(ty - .18, .16, w.y) * ins(q.x, hs.x - .1, w.x); vec2 pn = vec2(abs(q.x) - hs.x * .5, mod(q.y + hs.y - .12, .9) - .45); float pnl = ins(pn.x, hs.x * .5 - .12, w.x) * ins(pn.y, .34, w.y); float ed = pnl - ins(pn.x, hs.x * .5 - .15, w.x) * ins(pn.y, .31, w.y);
        g = dc * (1. + .25 * pnl - .55 * ed); g *= 1. - .6 * ins(q.x, .008, w.x) * step(.45, hs.x); vec3 gg = pane(vec2(pc.x, ty * 3.), cell + 5., seed, .6, 0., vec3(1.), 0.); gEmis *= tr; g = mix(g, gg, tr); gRough = .5; g = mix(b0.rgb * .4, g, gl); }
      else {
        if (!isShop) { if (style == 5) gl = ins(q.x, hs.x - .035, w.x) * ins(q.y, f.y, w.y); else if (off < .5) { gl *= 1. - ins(q.x, .035, w.x) * step(.4, hs.x); if (old) gl *= 1. - ins(q.y - hs.y * .42, .03, w.y); } else gl *= 1. - ins(q.x, .03, w.x) * step(.75, hs.x); }
        else { gl *= 1. - ins(q.y - hs.y + .55, .03, w.y); if (door) gl *= 1. - ins(abs(q.x) - .52, .04, w.x) * step(.8, hs.x); }
        g = pane(pc, cell, seed, litP, off, vec3(.92,.97,1.), curt);
        if (isShop) { gEmis = vec3(0.); g = shopRoom(q, hs, cell, seed, V); }
        if (style == 9) { vec3 st = .5 + .5 * cos(6.28 * (h21(floor(q * 4.5)) + vec3(0.,.33,.6))); g = mix(g, st * .12, .6); gEmis *= st * 1.4; gl *= 1. - ins(fract(q.y / .8) * .8 - .4, .02, w.y); }
        if (shut == 2 && style != 4 && style != 5) { float rd = rr > .62 ? (rr - .62) * 2.4 : 0.; rd = rr > .95 ? 1. : rd; float cv = stp(hs.y - rd * 2. * hs.y, q.y, w.y) * step(.01, rd); vec3 rc = vec3(.72,.71,.67) * (.86 + .14 * smoothstep(.0, .3, fract(q.y / .055)) ); g = mix(g, rc, cv); gEmis *= 1. - cv; gl = max(gl, cv); }
        gEmis *= gl; g = mix(isShop ? b4.rgb * .5 : b6.rgb, g, gl); gRough = mix(.6, .1, gl); }
      // sun shadow thrown by the wall edge onto the recessed pane
      if (vSunT.z > .02) { vec2 s = q + vSunT.xy / vSunT.z * dp; if (style == 5) s.x = 0.; gSun = ins(s.x, hs.x, .05 + w.x) * ins(s.y, hs.y, .05 + w.y); }
    }
    gSun = mix(1., gSun, o * (1. - far)); vec3 em = gEmis; gEmis = em * o;
    vec3 cn = mix(col, g, o), avg = mix(wc, mix(b6.rgb, vec3(.075,.09,.11) + .1 * skyC(vec3(0.,.3,1.), seed), .78), cov); gRough = mix(gRough, .8, max(1. - o, far));
    vec3 ea = (off > .5 ? vec3(1.,.88,.66) : vec3(1.,.66,.34)) * uNight * litP * cov * (isShop ? .06 + .15 * step(.3, h11(seed * 143.)) : .42) * (.5 + h21(vec2(fi, seed * 40.))); if (gBent && o < .5) gBent = false;
    col = mix(cn, avg, far); gEmis = mix(gEmis, ea, far);
  } else gEmis = e0;
  return col;
}
vec3 roofFace(){
  vec4 b2 = bd(2); int k = int(b2.w + .5); float seed = bd(5).x; vec2 p = vFuv, w = max(fwidth(p), vec2(.002)); vec4 n1 = texture2D(tN, p * .07 + seed * 9.), n2 = texture2D(tN, p * .013 + seed * 3.); vec3 c = b2.rgb; gRough = .7;
  if (k <= 1) { vec2 sz = k == 0 ? vec2(.24,.19) : vec2(.26,.34); float row = floor(p.y / sz.y); vec2 q = vec2(p.x + mod(row, 2.) * sz.x * .5, p.y); vec2 id = vec2(floor(q.x / sz.x), row), l = fract(q / sz); float fd = smoothstep(.8, .2, max(w.x / sz.x, w.y / sz.y)); float h = h21(id + seed * 50.);
    c *= mix(1., .74 + .52 * h, fd); c *= mix(.93, 1. - .5 * (1. - smoothstep(0., .13, l.y)) - .22 * (1. - smoothstep(.0, .08, min(l.x, 1. - l.x))), fd);
    // coarser patches survive at a distance, so roofs never go flat
    vec2 cs = floor(p / vec2(1.7, .57)); c *= .93 + .14 * h21(cs + seed) * smoothstep(.9, .2, w.y / .57) + .1 * (n2.r - .5);
    gN = normalize(vec3((h - .5) * .14 * fd, (k == 0 ? .1 : .22) * fd * (l.y - .5), 1.)); gBent = true; gRough = k == 0 ? .5 + .2 * h : .85; c = mix(c, vec3(.13,.15,.09), .3 * smoothstep(.62, .85, n2.g + .25 * n1.r)); }
  else if (k == 2) { float s = fract(p.x / .55) - .5; float l = ins(s * .55, .02, w.x) * smoothstep(.4, .1, w.x); c *= .9 + .2 * n1.r; c *= 1. + .35 * l; gN = normalize(vec3(-sign(s) * l * .6, 0., 1.)); gBent = true; gRough = .42; gMetal = .35; }
  else if (k == 4) { c = mix(c, vec3(.16,.09,.05), smoothstep(.4, .75, n1.g) * .6) * (.75 + .5 * texture2D(tN, p * .31).r); gRough = 1.; }
  else { float g = texture2D(tN, p * .9).r; c *= mix(1., .82 + .36 * g, smoothstep(.5, .05, w.x) * (k == 3 ? 1. : .3)) * (.86 + .28 * n2.r); if (k == 5) { float s = abs(fract(p.x / 2.) - .5) * 2.; c *= 1. - .22 * ins(s - 1., .03, w.x); } c *= 1. - .22 * smoothstep(.55, .8, n1.g); gRough = .95; }
  return c;
}
`;
const FRAG = /* glsl */`
gRough = .85; gMetal = 0.; gSun = 1.; gN = vec3(0.,0.,1.); gEmis = vec3(0.); gBent = false;
{ int code = int(vId.y + .5), type = code >> 13, flags = code & 8191; vec3 c;
  if (type == 0) c = wallFace(flags);
  else if (type == 1) c = roofFace();
  else if (type == 3) { // dormer front or rooflight: one framed window filling the panel
    vec4 b1 = bd(1), b6 = bd(6); float seed = bd(5).x; vec2 w = max(fwidth(vFuv), vec2(.002)), hs = vWall.xy * .5, p = vFuv - hs, V = vTV.xy; float dp = vWall.w; vec2 f = hs - vWall.z; vec2 q = p - V / max(vTV.z, .06 * length(vTV)) * dp;
    float o = ins(p.x, f.x, w.x) * ins(p.y, f.y, w.y); float i2 = ins(q.x, f.x - .05, w.x) * ins(q.y, f.y - .05, w.y) * (1. - ins(q.x, .03, w.x) * step(.1, dp)); vec3 fr = dp < .1 ? vec3(.06,.065,.07) : bd(2).w < 1.5 ? mix(b1.rgb, vec3(.75,.73,.68), .5) : b1.rgb;
    vec3 g = pane(q / f, floor(vFuv * .01) + vec2(float(flags), 5.), seed, .35, 0., vec3(1.), dp < .1 ? 0. : 1.); g = mix(b6.rgb, g, i2); gEmis *= i2 * o; c = mix(fr, g, o); gRough = mix(.7, .12, i2 * o); }
  else { vec4 n1 = texture2D(tN, vFuv * .13 + vId.x * .37); c = vWall.rgb * (.88 + .24 * n1.r); int k = flags; vec2 w = max(fwidth(vFuv), vec2(.002)); gRough = .8;
    if (k == 1) { c = stoneB(c, vFuv, vec2(.23,.08), w); } else if (k == 2) { float l = fract(vFuv.y / .16); c *= mix(.8, .55 + .6 * l, smoothstep(.12, .03, w.y)); gRough = .5; } else if (k == 3) { gRough = .4; gMetal = .4; } else if (k == 4) { gEmis = vec3(1.,.72,.4) * uNight * .1; } else if (k == 5) { gRough = .15; c += skyC(toW(reflect(-normalize(vTV), vec3(0.,0.,1.))), 0.) * .3; } }
  float up = vNw.y; float wetF = uWet * (type == 1 ? .42 : .22); c *= 1. - wetF; if (type == 1) gRough = mix(gRough, .22, uWet * .8);
  if (uSnow > .001 && up > .2) { float n = texture2D(tN, vFuv * .05 + .3).r * .6 + texture2D(tN, vFuv * .21).g * .4; float s = smoothstep(0., .28, uSnow * 1.35 * smoothstep(.2, .75, up) - n * .75); if (type != 3) { c = mix(c, vec3(.83,.87,.93), s); gRough = mix(gRough, .9, s); gMetal *= 1. - s; if (s > .5) gBent = false; } }
  diffuseColor.rgb = c; }
`;

/** three.js rotates its few shadow samples by per-pixel noise, which shows as dots and blotches on plain render. Walls use a fixed 3 x 3 grid of bilinear taps instead: soft and perfectly even. The last step drops the faint grey smudges that bare twigs, thinner than a shadow texel, would leave on a facade. */
export function smoothShadows(chunk) {
  const from = chunk.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;'), end = ') * 0.2;', to = chunk.indexOf(end, from); if (from < 0 || to < 0) return chunk; // unknown three.js version: keep its own filter
  const tap = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) tap.push(`texture( shadowMap, vec3( shadowCoord.xy + vec2( ${i}., ${j}. ) * 1.2 * texelSize, shadowCoord.z ) ) * ${(2 - Math.abs(i)) * (2 - Math.abs(j))}.`);
  return chunk.slice(0, from) + 'shadow = ( ' + tap.join(' + ') + ' ) / 16.; shadow = smoothstep( 0.02, 0.68, shadow );' + chunk.slice(to + end.length);
}

export function patch(material, uniforms) {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    const rep = (src, a, b) => { if (!src.includes(a)) throw new Error('buildings shader: missing ' + a); return src.replace(a, b); };
    s.vertexShader = rep(s.vertexShader, '#include <common>', '#include <common>\n' + VERT_PARS); s.vertexShader = rep(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
    let f = s.fragmentShader; f = rep(f, '#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_PARS); f = rep(f, '#include <color_fragment>', FRAG); f = rep(f, '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = gRough; metalnessFactor = gMetal;');
    f = rep(f, '#include <normal_fragment_maps>', 'if (gBent) normal = normalize((viewMatrix * vec4(toW(gN), 0.)).xyz);'); f = rep(f, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmis;'); f = rep(f, '#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
      gSun *= smoothstep(.03, .16, dot((viewMatrix * vec4(vNw, 0.)).xyz, directionalLights[0].direction)); // light that only skims a face shows nothing but shadow-map noise
#endif
      reflectedLight.directDiffuse *= gSun; reflectedLight.directSpecular *= gSun;`);
    f = rep(f, '#include <shadowmap_pars_fragment>', smoothShadows(ShaderChunk.shadowmap_pars_fragment));
    s.fragmentShader = f;
  };
  material.customProgramCacheKey = () => 'letz-buildings-3';
  return material;
}
