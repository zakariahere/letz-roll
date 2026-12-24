// Wardrobe: who wears what. Pure data.
import { TOG, KINDS } from './body.js';
const K = Object.fromEntries(KINDS.map((k, i) => [k, i])), b = (...t) => t.reduce((s, x) => s | 1 << x, 0);
const SKIN = [0xf0c9ac, 0xe8b896, 0xf3d3bc, 0xdca27c, 0xecc1a2, 0xc68a62, 0xa06a45, 0x7a4c32, 0x54341f, 0xe6b592, 0xf1cdb4], HAIR = [0x2a1c14, 0x4a2f1c, 0x6b4528, 0x8a6238, 0xb58a4e, 0xcfa968, 0x15110f, 0x3a2618, 0x7a3a1c, 0x54402e], GREY = [0x8b8883, 0xb9b5ae, 0xd8d5cf, 0x6b6863];
const WOOL = [0xb98a56, 0xc9a273, 0x2a3148, 0x33353a, 0x1c1d21, 0x6a2430, 0x3b4a3a, 0x7d7f84, 0x5a4636, 0xa9a294, 0x3e4f6e, 0x8a4f34], WOOLF = [...WOOL, 0xa8323a, 0xe0d2bc, 0x7c94a8, 0xc48d8a, 0x2f5a58], PUFF = [0x1e2026, 0x27324a, 0xb5472a, 0xc7982f, 0x2f5a46, 0x7b1f2b, 0x4a5560, 0x2c6c86, 0x59613a, 0x8b8f94, 0x3b2c4c], PARKA = [0x5a6140, 0x2b3446, 0x8c7a5c, 0x712a36, 0x3f6470, 0x23252a, 0xb58b3e, 0x9d9a90];
const TROU = [0x2b2c31, 0x3a3a3f, 0x31394a, 0x4b4238, 0x55565a], DENIM = [0x2c3e5c, 0x3d5575, 0x1f2a3c, 0x55708f, 0x24262c], ACC = [0xa8222c, 0xd9d0bf, 0x2f6a5a, 0xd9a02c, 0x31476e, 0x8c8f93, 0x7a2a4a, 0xc9612c, 0x202127, 0x5f88a0, 0xe9e3d6], NEON = [0xe8452c, 0x1f8fc4, 0xd6e23a, 0xe83e86, 0x2b2f38, 0xf08a1e, 0x2aa876], BAG = [0x6a4327, 0x231f1e, 0x8c5a34, 0x3b3f47, 0x7a2028, 0xb99a6c, 0x2f4a4a], PAPER = [0xc9a679, 0xf0ece2, 0xb0242e, 0x1f4a5a, 0xe3b23c], SHOE = [0x211d1b, 0x3a261a, 0x5c3a22, 0x1a1a1d, 0x6e5a46], SNEAK = [0xe9e8e4, 0x26282d, 0xb9bcc0, 0x3d4f6b];
export const UMBR = [0x1d1f26, 0x8f1f2b, 0x23406a, 0x2c5b45, 0xc79a34, 0x4a4d55, 0x6d2a55];
const pick = (a, r) => a[Math.min(a.length - 1, r() * a.length | 0)];
export function makeLook(r, want = {}) {
  let kind = want.kind ?? pick(['overcoat', 'longcoat', 'puffer', 'parka', 'overcoat', 'longcoat', 'puffer', 'parka', 'classic'], r); const child = !!want.child, L = { kind: K[kind], name: kind, skin: pick(SKIN, r), hair: pick(HAIR, r), coat: 0, trousers: 0, accent: pick(ACC, r), shoes: pick(SHOE, r), bag: pick(BAG, r), mask: 0, h: 1, w: 1, head: 1.06, child };
  if (/0x(7a4c32|54341f|a06a45)/.test('0x' + L.skin.toString(16))) L.hair = pick([0x15110f, 0x1d1512, 0x2a1c14], r);
  const has = (p, t) => { if (r() < p) L.mask |= b(t); };
  if (kind === 'overcoat') { L.coat = pick(WOOL, r); L.trousers = pick(TROU, r); if (r() < .3) L.hair = pick(GREY, r); r() < .24 ? has(1, TOG.cap) : has(.25, TOG.hat); has(.62, TOG.scarf); has(.22, TOG.bag); has(.28, TOG.beard); has(.25, TOG.glasses); L.h = 1.0 + (r() - .4) * .1; }
  else if (kind === 'longcoat') { L.coat = pick(WOOLF, r); L.trousers = pick(TROU, r); has(.38, TOG.hat); has(.55, TOG.scarf); has(.6, TOG.bag); has(.14, TOG.glasses); L.h = .945 + (r() - .4) * .08; L.w = .98; }
  else if (kind === 'puffer') { L.coat = pick(PUFF, r); L.trousers = pick(DENIM, r); L.shoes = pick(SNEAK, r); has(.5, TOG.hat); has(.3, TOG.scarf); has(.45, TOG.bag); has(.3, TOG.beard); has(.16, TOG.glasses); L.h = 1.01 + (r() - .5) * .11; }
  else if (kind === 'parka') { L.coat = pick(PARKA, r); L.trousers = pick(DENIM, r); has(.5, TOG.hat); has(.5, TOG.scarf); has(.42, TOG.bag); has(.18, TOG.glasses); L.h = .95 + (r() - .5) * .09; }
  else if (kind === 'runner') { L.coat = pick(NEON, r); L.trousers = pick([0x17181c, 0x20242e, 0x2a2030], r); L.shoes = pick([0xf0f0ea, 0xe8452c, 0xd6e23a, 0x2b7fc0], r); L.accent = pick(NEON, r); has(.45, TOG.hat); L.h = .97 + (r() - .5) * .1; }
  else { L.coat = pick([0x6a5a4a, 0x5a2a34, 0x3c4452, 0x7a7468, 0x46503e], r); L.trousers = pick(TROU, r); L.hair = pick(GREY, r); L.h = .93 + (r() - .5) * .07; L.w = 1.07; has(.55, TOG.bun); has(.35, TOG.hat); has(.45, TOG.scarf); has(.6, TOG.bag); has(.5, TOG.glasses); }
  has(.5, TOG.gloves); if (want.paper || (!child && kind !== 'runner' && r() < .16)) { L.mask |= b(TOG.shopper); L.mask &= ~b(TOG.bag); L.bag = pick(PAPER, r); }
  if (child) { L.h = .60 + r() * .16; L.head = 1.42 - (L.h - .6) * .9; L.w = 1.06; L.mask = (L.mask | b(TOG.hat, TOG.gloves)) & ~b(TOG.beard, TOG.glasses, TOG.shopper); L.coat = pick([0xb5272e, 0xd9a02c, 0x2c7fa0, 0x2f7a58, 0x8a3a72, 0xd96a2c], r); }
  L.seed = r() * 255 | 0; return L;
}
export const bit = t => 1 << t;
