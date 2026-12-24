// The ground shader: landcover classes with soft organic borders, triplanar sandstone, wet, snow and lamp light.
const HEAD = /* glsl */`
varying vec3 vW; uniform sampler2D tDetail, tNoise, tNor, tCol, tAux, tLand; uniform vec3 uBase[14]; uniform float uWet, uSnow, uNight;
float gRough, gH, gPuddle, gSnow, gTilt; vec3 gN; vec4 gAux;
float hash2(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 decode(vec4 t) { vec2 n = (t.rg * 255. - 128.) / 127.; return vec3(n.x, sqrt(max(.02, 1. - dot(n, n))), n.y); }
/* Joints of a tile grid: 1 inside a tile, 0 in the gap, fading to the mean when a tile is smaller than a pixel. */
float tiles(vec2 g, vec2 size, float gap, float px) { vec2 f = abs(fract(g) - .5) * size; vec2 e = size * .5 - f; float d = min(e.x, e.y); return mix(smoothstep(gap * .4, gap + px, d), .9, smoothstep(.07, .32, px / min(size.x, size.y))); }
vec3 perturb(vec3 P, vec3 N, float h) { vec3 sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) / max(abs(det), 1e-9); float l = length(g); return normalize(N - g * (.75 / (.75 + l))); }
`;
const BODY = /* glsl */`
struct Mat { vec3 c; float r, h; vec2 t; }; // colour, roughness, bumpiness, and an exact tilt for regular shapes
/* a, b, c, d: noise at about 2, 14, 110 and 900 m. px: metres per pixel. */
Mat layer(int k, vec2 p, vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, float px) {
  Mat m; m.c = uBase[k]; m.r = .92; m.h = 0.; m.t = vec2(0.); float near = 1. - smoothstep(.02, .12, px);
  if (k == 0 || k == 1 || k == 9) { // lawns; urban is lawn in the suburbs and worn paving in the dense centre
    vec3 g = uBase[k == 9 ? 9 : 1]; float dry = smoothstep(.45, .8, c.r * .6 + b.g * .5);
    g *= .74 + .3 * b.r + .22 * a.g; g = mix(g, vec3(.29, .235, .095), dry * (k == 9 ? .12 : .38)); g *= .82 + .36 * mix(.5, a.a, near);
    vec2 q = k == 9 ? p : mat2(.82, .57, -.57, .82) * p; float s = sin(q.x * (k == 9 ? .62 : 1.9)); g *= 1. + (k == 9 ? .11 : .045 * smoothstep(.4, .6, c.g)) * clamp(s * 3., -1., 1.) * (1. - smoothstep(.5, 2., px));
    m.c = g; m.h = .55; m.c *= mix(1., .58 + .84 * e.a, near);
    if (k == 0) { float pave = smoothstep(.42, .5, gAux.g + (b.r - .5) * .35 + (c.g - .5) * .2 - smoothstep(.97, .88, gN.y) * .5); vec2 t = vec2(.6, .4), q = p / t; q.x += .5 * mod(floor(q.y), 2.); float j = tiles(q, t, .012, px); vec3 s = uBase[0] * (.72 + .3 * b.g + .24 * mix(.5, hash2(floor(q)), 1. - smoothstep(.1, .4, px))) * mix(.7, 1.03, j); s = mix(s, uBase[1] * .7, smoothstep(.62, .78, b.r) * .5); m.c = mix(g, s, pave); m.h = mix(m.h, .08, pave); m.r = mix(.92, .8, pave); }
  } else if (k == 2 || k == 7) { // leaf litter, moss and bare soil
    vec3 l = mix(vec3(.062, .046, .028), vec3(.21, .125, .055), smoothstep(.05, .7, e.b)); l = mix(l, vec3(.30, .21, .09), smoothstep(.72, .95, e.b));
    m.c = mix(l, uBase[2], .35 + .5 * smoothstep(.03, .3, px)) * (.7 + .6 * b.r); m.c = mix(m.c, vec3(.075, .105, .032), smoothstep(.5, .72, b.g * .6 + c.r * .45) * .75); m.h = .9; m.r = .95;
  } else if (k == 3) { m.c = uBase[3] * (.6 + .45 * b.r + .3 * mix(.5, a.b, near)); m.c = mix(m.c, uBase[1] * .75, smoothstep(.55, .75, b.g) * .5); m.r = .7; m.h = .5; } // muddy bank: the water itself is its own mesh
  else if (k == 4) { // asphalt: aggregate, older patches, cracks
    float old = smoothstep(.46, .54, c.g * .55 + b.r * .45); m.c = uBase[4] * mix(.86, 1.1, old) * (.88 + .24 * mix(.5, a.a, near)) * (.93 + .14 * b.g);
    float fix = step(.8, hash2(floor(p / vec2(9., 7.)))) * step(max(abs(fract(p.x / 9.) - .5) * 9. - 1.7, abs(fract(p.y / 7.) - .5) * 7. - 1.2), 0.); m.c *= 1. - .22 * fix;
    float cr = abs(b.g - .5) + abs(a.g - .5) * .08; m.c *= 1. - .35 * (1. - smoothstep(.004, .012 + px * .06, cr)) * near * old; m.r = .84 - .08 * fix; m.h = .06;
  } else if (k == 5 || k == 13) { // concrete slabs
    vec2 t = vec2(.5), q = p / t; float j = tiles(q, t, .008, px), id = mix(.5, hash2(floor(q)), 1. - smoothstep(.12, .45, px)); m.c = uBase[k] * (.88 + .12 * id + .12 * b.g) * mix(.72, 1.03, j) * (.94 + .12 * mix(.5, a.a, near)); m.c *= 1. - .16 * smoothstep(.55, .8, b.r); m.r = .8;
  } else if (k == 6) { // granite and sandstone setts in running bond
    vec2 t = vec2(.17, .12), q = p / t; q.y += (b.r - .5) * .6; q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q) - .5; float j = tiles(q, t, .012, px), id = mix(.5, hash2(floor(q)), 1. - smoothstep(.12, .45, px)); m.c = uBase[6] * (.78 + .3 * id + .16 * b.g) * mix(.55, 1.05, j); m.c = mix(m.c, m.c * vec3(1.1, .98, .86), step(.7, id)); m.r = .7; m.t = -f * vec2(.42, .5) * (1. - smoothstep(.02, .07, px));
  } else if (k == 8) { // farmland: ploughed earth or winter wheat, furrows and tramlines
    vec2 q = mat2(.848, .53, -.53, .848) * p; float w = q.x + (b.r - .5) * .5, furrow = .5 + .5 * sin(w * 8.4), green = smoothstep(.47, .53, d.g + (c.r - .5) * .06);
    vec3 e = uBase[8] * (.76 + .3 * c.r + .2 * b.r) * (.8 + .4 * mix(.5, furrow, 1. - smoothstep(.12, .4, px))); vec3 g = mix(uBase[8] * .8, vec3(.135, .215, .055), .72 + .25 * (1. - furrow) * (1. - smoothstep(.12, .4, px))) * (.8 + .4 * c.r);
    m.c = mix(e, g, green); float tl = abs(abs(fract(w / 21.) - .5) * 21. - .95); m.c = mix(m.c, uBase[8] * .8, (1. - smoothstep(.18, .3 + px, tl)) * .7 * min(1., .8 / max(px, .8))); m.t = vec2(.848, -.53) * cos(w * 8.4) * .5 * (1. - smoothstep(.08, .3, px)); m.h = .8; m.r = .96;
  } else if (k == 10) { m.c = uBase[10] * mix(.45, 1.35, mix(.5, a.b, 1. - smoothstep(.03, .2, px))) * mix(vec3(1.), vec3(1.12, .9, .72), b.r * .8) * 1.05; m.h = 1.; m.r = .9; }
  else if (k == 11) { // gardens: beds and grass
    float bed = smoothstep(.45, .53, b.r * .7 + c.g * .35), row = .5 + .5 * sin(dot(p, vec2(.94, .34)) * 9.); m.c = mix(uBase[1] * (.8 + .4 * a.g), vec3(.115, .078, .045) * (.75 + .5 * row), bed); m.c = mix(m.c, vec3(.10, .17, .05), bed * smoothstep(.55, .75, a.g) * .7); m.h = .7; }
  else { m.c = uBase[12] * (.72 + .32 * b.r + .26 * a.g) * (.8 + .4 * mix(.5, a.b, 1. - smoothstep(.03, .2, px))); m.c = mix(m.c, uBase[1] * .8, smoothstep(.62, .78, b.g) * .35); m.h = .6; }
  return m;
}
/* Profile of the beds: each one juts out or steps back a little, with a rounded top. */
float beds(float y) { float b = y / 1.7 + .35 * sin(y * .9), i = floor(b), f = b - i; return mix(hash2(vec2(i - 1., 3.)), hash2(vec2(i, 3.)), smoothstep(0., .22, f)) * .5 - .16 * (1. - smoothstep(.05, .2, f)); }
/* Luxembourg sandstone: honey beds, dark partings, vertical joints, rust and moss. */
Mat sandstone(vec3 p, vec3 N, float px, vec4 b, vec4 c, vec2 gx, vec2 gy) {
  Mat m; vec2 w = abs(N.xz); w = w * w + .001; w /= w.x + w.y; float fy = dFdx(p.y), gyy = dFdy(p.y);
  vec4 A = textureGrad(tNoise, vec2(p.z, p.y * 1.6) / 9., vec2(gx.y, fy * 1.6) / 9., vec2(gy.y, gyy * 1.6) / 9.) * w.x + textureGrad(tNoise, vec2(p.x, p.y * 1.6) / 9. + .37, vec2(gx.x, fy * 1.6) / 9., vec2(gy.x, gyy * 1.6) / 9.) * w.y; // face detail
  vec4 V = textureGrad(tNoise, vec2(p.z / 11., p.y / 70.), vec2(gx.y / 11., fy / 70.), vec2(gy.y / 11., gyy / 70.)) * w.x + textureGrad(tNoise, vec2(p.x / 11., p.y / 70.) + .61, vec2(gx.x / 11., fy / 70.), vec2(gy.x / 11., gyy / 70.)) * w.y; // streaks
  float y = p.y + (c.r - .5) * 5. + (A.r - .5) * .9 + p.x * .012, bed = y / 1.7 + .35 * sin(y * .9), id = hash2(vec2(floor(bed), 3.)), f = fract(bed);
  float soft = 1. - smoothstep(.2, 1., px), part = (1. - smoothstep(.03, .15 + px * .3, f)) * (.3 + .7 * id) * smoothstep(.2, .5, A.g + V.r * .3), big = texture2D(tNoise, vec2(y / 46., .23)).r, lam = .5 + .5 * sin(y * 13. + A.g * 5.);
  vec3 honey = vec3(.56, .37, .185), pale = vec3(.66, .53, .345), grey = vec3(.25, .225, .185), rust = vec3(.40, .205, .085);
  m.c = mix(honey, pale, clamp(big * .7 + (id - .5) * .75 * soft + .12, 0., 1.)); m.c = mix(m.c, rust, smoothstep(.56, .8, V.g) * .42);
  m.c = mix(m.c, grey, smoothstep(.42, .72, V.r * .6 + b.r * .45) * .72); m.c *= .74 + .42 * A.r + .07 * lam * soft; m.c *= 1. - .5 * part * soft;
  float u = (abs(N.x) > abs(N.z) ? p.z : p.x) / (2.2 + 3.2 * id) + id * 9. + (A.g - .5) * .16, jl = abs(fract(u) - .5) * (2.2 + 3.2 * id), joint = (1. - smoothstep(.02, .07 + px, jl)) * soft * smoothstep(.35, .6, A.r + (hash2(vec2(floor(u), floor(bed))) - .5) * .5); m.c *= 1. - .4 * joint;
  m.c = mix(m.c, vec3(.085, .115, .035), smoothstep(.40, .74, N.y + (A.g - .5) * .5) * smoothstep(.35, .65, b.g) * .85); // moss on ledges
  float e = max(.07, px); gTilt = clamp((beds(y + e) - beds(y - e)) / (2. * e), -.9, .9) * (1. - smoothstep(.4, 1.6, px));
  m.r = .9; m.h = (A.r * .5 + A.g * .14 - joint * .08) * (1. - smoothstep(.3, 1.6, px)); return m;
}
void ground() {
  gTilt = gH = 0.; vec2 p = vW.xz, uv = (p + 2400.) / 4800., gx = dFdx(p), gy = dFdy(p); float px = max(length(gx), length(gy)), minor = min(length(gx), length(gy)); px = mix(minor, px, .45);
  vec4 a = texture2D(tNoise, p / 5.3), b = texture2D(tNoise, mat2(.8, .6, -.6, .8) * p / 37.), c = texture2D(tNoise, mat2(.6, -.8, .8, .6) * p / 290.), d = texture2D(tNoise, p / 2300. + .13);
  gAux = texture2D(tAux, uv); vec4 nt = texture2D(tNor, uv); gN = decode(nt); float road = smoothstep(.487 - px * .09, .513 + px * .09, nt.b); vec4 far = texture2D(tCol, uv);
  vec4 e = texture2D(tDetail, p / 1.6), e2 = texture2D(tDetail, mat2(.8, .6, -.6, .8) * p / 5.7); // near detail: xy slope, leaves, grass blades
  Mat m; m.t = vec2(0.); m.c = far.rgb * (.8 + .22 * b.r + .18 * c.r); m.r = .9; m.h = 0.; float hard = smoothstep(.0, .06, abs(far.r - far.b) - .09), blend = 1. - smoothstep(1., 2.6, px), wild = 1.; hard = 1. - hard; int k1 = 5; bool h1 = true;
  { // smooth class weights from 3 x 3 texels (quadratic B-spline), pushed around by noise so borders look grown, not gridded
    vec2 g = (p + 2400.) / 2. + (vec2(a.g, b.g) - .5) * .22; vec2 ic = floor(g), f = g - ic; vec2 w0 = .5 * (1. - f) * (1. - f), w2 = .5 * f * f, w1 = 1. - w0 - w2; float W[14]; for (int i = 0; i < 14; i++) W[i] = 0.;
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) { ivec2 q = clamp(ivec2(ic) + ivec2(i - 1, j - 1), ivec2(0), ivec2(2399)); int k = int(texelFetch(tLand, q, 0).r * 255. + .5); W[min(k, 13)] += (i == 0 ? w0.x : i == 1 ? w1.x : w2.x) * (j == 0 ? w0.y : j == 1 ? w1.y : w2.y); }
    W[5] += W[13]; W[13] = 0.; W[4] *= 1.5; W[5] *= 1.5; W[6] *= 1.5; W[12] *= 2.1; // narrow ways must not break into islands
    int k2 = 0; float v1 = -1., v2 = -1.; for (int i = 0; i < 14; i++) { if (W[i] > v1) { v2 = v1; k2 = k1; v1 = W[i]; k1 = i; } else if (W[i] > v2) { v2 = W[i]; k2 = i; } }
    h1 = k1 == 4 || k1 == 5 || k1 == 6; bool h2 = k2 == 4 || k2 == 5 || k2 == 6; float grow = h1 && h2 ? .03 : h1 || h2 ? .08 : .2, sg = k1 < k2 ? 1. : -1., q = (v1 - v2) * sg + (h1 && h2 ? 0. : ((a.r - .5) * .9 + (b.g - .5) * .7) * (h1 || h2 ? .35 : 1.) * min(1., v2 * 4.)), wide = grow + px * .5;
    if (road > .5) h1 = true;
    if (blend > 0.) { Mat n; if (road < .999) n = layer(k1, p, a, b, c, d, e, px); if (road < .999 && v2 > .02 && q * sg < wide) { Mat o = layer(k2, p, a, b, c, d, e, px); float t = smoothstep(-wide, wide, q * sg); n.c = mix(o.c, n.c, t); n.r = mix(o.r, n.r, t); n.h = mix(o.h, n.h, t); n.t = mix(o.t, n.t, t); if (h1 && h2) n.c *= 1. - .25 * (1. - smoothstep(.0, .05 + px * .3, abs(q))); }
      if (road > .001) { Mat o = layer(4, p, a, b, c, d, e, px); if (road < .999) { n.c = mix(n.c, o.c, road); n.r = mix(n.r, o.r, road); n.h = mix(n.h, o.h, road); n.t *= 1. - road; } else n = o; n.c *= 1. - .22 * (1. - smoothstep(.0, .07, abs(nt.b - .56))) * (1. - smoothstep(.1, .6, px)); }
      m.c = mix(m.c, n.c, blend); m.r = mix(m.r, n.r, blend); m.h = n.h * blend; m.t = n.t * blend; }
    hard = mix(hard, h1 ? 1. : 0., blend); wild = h1 ? 0. : 1.;
  }
  float steep = gN.y + (b.r - .5) * .16 + (a.r - .5) * .1, rock = mix(1. - smoothstep(.66, .76, steep), 1. - smoothstep(.64, .76, steep), wild); if (k1 == 7) rock = max(rock, 1. - smoothstep(.74, .86, steep));
  if (rock > .003) { Mat s = sandstone(vW, gN, px, b, c, gx, gy); m.c = mix(m.c, s.c, rock); m.r = mix(m.r, s.r, rock); gH = s.h * rock; m.t *= 1. - rock; m.h *= 1. - rock; hard *= 1. - rock; }
  // wet: darker, glossier, puddles in flat hard ground
  gTilt *= rock; gPuddle = uWet * smoothstep(.985, .998, gN.y) * smoothstep(.65, .70, b.r * .55 + a.r * .2 + c.g * .3 + .08 * hard) * (k1 == 3 && road < .5 ? 0. : .25 + .75 * hard); m.c *= 1. - uWet * mix(.30, .42, hard) - gPuddle * .25; m.r = mix(m.r, mix(.62, .34, hard), uWet * .85); m.r = mix(m.r, .06, gPuddle); m.h *= 1. - gPuddle; m.t *= 1. - gPuddle;
  // snow settles on what faces up; traffic keeps the streets half clear
  float lie = smoothstep(.56, .80, gN.y + (a.g - .5) * .25), keep = h1 ? .88 : 1.; keep = mix(1., keep, blend); gSnow = lie * smoothstep(0., .35, uSnow * keep * 1.35 - (a.g * .35 + b.r * .65) * .95 + uSnow * uSnow * .3 * keep);
  if (k1 == 4) road = 1.; gSnow = mix(gSnow, lie * uSnow * mix(.62 + .5 * a.g * a.r, .10 + .55 * a.g * a.r + .12 * e.b, smoothstep(300., 720., length(vViewPosition))), road); // close by, only yards and car parks show here: the street meshes cover the traffic
  m.c = mix(m.c, vec3(.80, .845, .90) * (.94 + .08 * b.r), gSnow * .96); m.r = mix(m.r, .7, gSnow); m.h = mix(m.h, .35, gSnow); gH *= 1. - .7 * gSnow; m.t *= 1. - .85 * gSnow;
  diffuseColor.rgb = m.c; gRough = m.r;
  vec2 sl = (e.xy + e2.xy - 1.) * m.h * (1. - smoothstep(.05, .5, px)) + m.t; gN = normalize(gN - vec3(sl.x, 0., sl.y));
}
`;
const HORIZON = /* glsl */`
void ground() {
  vec2 p = vW.xz, uv = (p + 2400.) / 4800.; float out_ = max(abs(p.x), abs(p.y)) - 2400.;
  gTilt = 0.; vec4 b = texture2D(tNoise, mat2(.8, .6, -.6, .8) * p / 61.), c = texture2D(tNoise, mat2(.6, -.8, .8, .6) * p / 640.), d = texture2D(tNoise, p / 5200. + .3), e = texture2D(tNoise, p / 23.);
  vec4 near = texture2D(tCol, uv); gN = normalize(vWN); gAux = vec4(1., 0., 0., .5);
  // fields as a warped patchwork of parcels
  vec2 q = mat2(.86, .51, -.51, .86) * p + (c.rg - .5) * 260., cell = floor(q / vec2(330., 210.)), f = fract(q / vec2(330., 210.)); float id = hash2(cell + 17.);
  vec3 field = id < .4 ? uBase[1] * (.8 + .5 * fract(id * 31.)) : id < .72 ? uBase[8] * (.8 + .5 * fract(id * 17.)) : vec3(.105, .15, .05); field *= .8 + .4 * b.r; float hedge = 1. - smoothstep(.012, .03, min(min(f.x, 1. - f.x) * 1.5, min(f.y, 1. - f.y)));
  vec3 wood = mix(vec3(.052, .062, .026), vec3(.135, .10, .05), smoothstep(.35, .7, c.g * .5 + b.r * .5)) * (.45 + 1.1 * e.r * e.g * 2.);
  float t = smoothstep(60., 420., out_ + (c.g - .5) * 200.), woods = mix(near.a, vWood, t); woods = smoothstep(.4, .6, woods + (b.g - .5) * .3);
  float grey = (1. - smoothstep(.02, .07, max(near.r, near.g) - near.b)), pale = max(grey, smoothstep(.17, .24, near.g)) * smoothstep(4., 40., out_); vec3 col = mix(near.rgb * (.8 + .4 * b.r), mix(field, wood, hedge * .8), max(t, pale)); // no mirrored streets out there
   diffuseColor.rgb = mix(col, wood, woods);
  float lie = smoothstep(0., .4, uSnow * 1.5 - b.r * .8); gSnow = lie * mix(1., .5, woods); diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .3 * uWet), vec3(.80, .845, .90), gSnow * .95); gRough = .95; gPuddle = 0.; gH = woods * (e.r + b.g) * 5. * (1. - smoothstep(1., 9., length(fwidth(p))));
}
`;
export function groundMaterial(THREE, uniforms, horizon = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.customProgramCacheKey = () => 'lr-terrain-' + horizon;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); const extra = horizon ? 'varying vec3 vWN; varying float vWood;\n' : '';
    s.vertexShader = 'varying vec3 vW;\n' + extra + (horizon ? 'attribute float wood;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;' + (horizon ? ' vWN = normal; vWood = wood;' : ''));
    s.fragmentShader = s.fragmentShader.replace('void main() {', HEAD + extra + (horizon ? HORIZON : BODY).replaceAll('diffuseColor', 'gColor').replace('void ground', 'vec3 gColor;\nvoid ground') + 'void main() {')
      .replace('#include <color_fragment>', 'ground(); diffuseColor.rgb = gColor;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; gN = normalize(gN - gTilt * (vec3(0., 1., 0.) - gN * gN.y)); vec3 normal = normalize((viewMatrix * vec4(gN, 0.)).xyz); vec3 nonPerturbedNormal = normal; normal = perturb(-vViewPosition, normal, gH);')
      // the sky's fog ends the world at the map edge; here the hills carry on, so shift the ray to keep only haze and mist
      .replace('#include <fog_fragment>', () => THREE.ShaderChunk.fog_fragment.replace('vFogRay, cameraPosition,', 'vFogRay, vec3(-vFogRay.x, cameraPosition.y, -vFogRay.z),'))
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAux.r; reflectedLight.indirectSpecular *= gAux.r * gAux.r; reflectedLight.directDiffuse *= .55 + .45 * gAux.r;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gColor * vec3(1., .66, .36) * gAux.b * uNight * .7 * mix(.12, 1., smoothstep(300., 720., length(vViewPosition)));');
  };
  return m;
}
