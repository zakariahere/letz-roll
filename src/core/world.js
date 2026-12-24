// Loads the generated world. Pure data: works in the browser and in Node tests (pass your own reader).
const browserRead = async (f, bin) => { const r = await fetch(`${import.meta.env?.BASE_URL ?? '/'}world/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return bin ? r.arrayBuffer() : r.json(); };
export async function loadWorld(read = browserRead, onProgress = () => {}) {
  const files = [['meta.json'], ['terrain.bin', 1], ['landcover.bin', 1], ['buildings.json'], ['roads.json'], ['areas.json'], ['points.json'], ['trees.bin', 1]];
  let done = 0;
  const [meta, terr, lc, buildings, roads, ar, points, tr] = await Promise.all(files.map(async ([f, b]) => { const v = await read(f, b); onProgress(++done / files.length); return v; }));
  return { meta, terrain: new Uint16Array(terr), landcover: new Uint8Array(lc), buildings, roads, areas: ar.areas, lines: ar.lines, points, trees: new Int16Array(tr) };
}
