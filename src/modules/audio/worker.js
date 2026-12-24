import { ORDER, make } from './synth.js';
for (const n of ORDER) { const s = make(n); postMessage(s, s.ch.map(c => c.buffer)); }
postMessage(null);
