// The order in which modules update. It matters for services, and for `fly`, which must move the camera after `bike`.
export const MODULES = ['sky', 'terrain', 'water', 'roads', 'bridges', 'walls', 'buildings', 'landmarks-old', 'landmarks-new', 'trees', 'furniture', 'places', 'market', 'traffic', 'rail', 'people', 'wildlife', 'fireworks', 'bike', 'lifts', 'fly', 'quests', 'flow', 'fair', 'courier', 'ask', 'bungee', 'tramride', 'paddle', 'melusina', 'kachkeis', 'story', 'journal', 'finale', 'reactions', 'rewards', 'juice', 'audio', 'hud', 'map'];
/** The order in which they are built. `bike` comes early because its headlight changes the shaders of every lit material,
    and main.js hands shaders to the graphics driver as soon as each module is done. */
export const BUILD = ['sky', 'bike', ...MODULES.filter(m => m !== 'sky' && m !== 'bike')];
export const CLAIMERS = ['landmarks-old', 'landmarks-new', 'bridges'];
/** What the loading screen says, and the usual share of the loading time (replaced by this machine's own timings after the first visit). */
export const STEPS = {
  data: [450, 'Unrolling the map'], ground: [450, 'Digging the valleys'], sky: [220, 'Hanging the winter sky'], bike: [90, 'Pumping up the tyres'], terrain: [900, 'Carving the Bock and the gorges'], water: [330, 'Filling the Alzette and the Pétrusse'], roads: [1400, 'Laying cobbles and tarmac'], bridges: [330, 'Setting the arches of Pont Adolphe'], walls: [900, 'Stacking the old ramparts'], buildings: [1300, 'Raising ten thousand houses'],
  'landmarks-old': [200, 'Polishing the Gëlle Fra'], 'landmarks-new': [90, 'Glazing the towers of Kirchberg'], trees: [500, 'Planting 78,000 trees'], furniture: [650, 'Putting out benches and lamps'], places: [650, 'Opening the cafés'], market: [170, 'Lighting the Christmas market'], traffic: [700, 'Letting the cars out'], rail: [450, 'Sending out the tram'], people: [1000, 'Waking up the neighbours'], wildlife: [130, 'Feeding the pigeons'],
  fireworks: [10, 'Fusing the fireworks'], lifts: [10, 'Calling the lift'], flow: [5, 'Chalking the scoreboard'], fair: [5, 'Oiling the Riserad'], courier: [8, 'Frying the Kichelcher'], ask: [2, 'Polishing the signs'], bungee: [3, 'Checking the bungee cord'], tramride: [2, 'Holding the tram doors'], paddle: [12, 'Launching 250 rubber ducks'], melusina: [4, 'Waking Melusina'], kachkeis: [2, 'Melting the Kachkéis'],
  story: [20, 'Writing the first chapter'], journal: [10, 'Binding the journal'], finale: [5, 'Saving the best for last'], reactions: [10, 'Teaching the town to wave'], rewards: [10, 'Polishing the medals'], juice: [10, 'Tightening the brakes'],
  fly: [15, 'Checking the wind'], quests: [220, 'Hiding the lions'], audio: [15, 'Tuning up'], hud: [50, 'Painting the street signs'], map: [80, 'Folding the map'], shaders: [2500, 'Painting the façades'], first: [500, 'Opening the shutters'],
};
// Production uses Vite's glob. In dev, HMR is off, so Vite would keep serving a stale glob when a module file is added:
// look each file up on the server instead. A missing file yields `empty`.
const dev = empty => new Proxy({}, { get: (_, path) => async () => {
  const url = '/src/' + String(path).replace('../', ''), r = await fetch(url, { headers: { accept: '*/*' }, cache: 'no-store' });
  if ((r.headers.get('content-type') ?? '').includes('html') || r.status === 404) return { default: empty };
  return import(/* @vite-ignore */ url);
} });
export const mods = import.meta.env.DEV ? dev(() => null) : import.meta.glob('../modules/*.js');
export const claims = import.meta.env.DEV ? dev([]) : import.meta.glob('../modules/*.claims.js');
