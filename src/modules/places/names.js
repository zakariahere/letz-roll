// Invented business names. Every one is checked against the real names in the map data so none is copied.
import { rng } from '../../core/util.js';
const FIRST = ['Mett', 'Pier', 'Néckel', 'Jhemp', 'Lëtzi', 'Kätt', 'Maréi', 'Sisi', 'Fränz', 'Jängi', 'Tun', 'Ketti', 'Misch', 'Änni', 'Batti', 'Zouzou', 'Leni', 'Pol', 'Suzi', 'Wëllem', 'Greta', 'Théid', 'Amélie', 'Nuno', 'Inês', 'Gino', 'Rosalba', 'Duarte', 'Odile', 'Félicie'];
const BEASTS = ['Fuuss', 'Kueb', 'Hues', 'Éilen', 'Bier', 'Kaz', 'Hirsch', 'Schwan', 'Igel', 'Kauz', 'Forell', 'Déier', 'Päiperlek', 'Eisvull', 'Dachs', 'Geess', 'Hong', 'Mais'];
const ADJ = ['Rouden', 'Bloen', 'Gëllenen', 'Klengen', 'Décken', 'Schlofegen', 'Witzegen', 'Frechen', 'Alen', 'Gréngen', 'Midden', 'Stolzen', 'Krommen', 'Sëlweren'];
const FR = ['du Coin Perdu', 'des Trois Marches', 'du Vieux Pavé', 'de la Lune', 'des Remparts', 'du Brouillard', 'des Deux Ponts', 'du Petit Matin', 'du Chat Gris', 'des Lanternes', 'du Dernier Tram', 'de la Falaise', 'du Quai Caché', 'des Glycines', 'du Pont Levé', 'des Cinq Clochers', 'du Rossignol', 'du Parapluie'];
const X = { // {F} first name, {B} beast, {A} adjective, {R} French tail
  bakery: ['Bäckerei {F}', 'Beim Bretzel {F}', 'Boulangerie {R}', 'Croûte & {F}', 'Zockerbäcker {F}', 'De {A} Bretzel', 'Padaria {F}', 'Teeg & Téi {F}', 'Fournil {R}'],
  butcher: ['Boucherie {R}', 'Metzlerei {F}', 'Boucherie Um Eck', 'Beim Judd {F}', 'De {A} Wupp', 'Ham & {F}'],
  grocery: ['Épicerie {R}', 'Buttek {F}', 'De {A} Kuerf', 'Gromperekëscht {F}', 'Mercearia {F}', 'Beim Kachkeis', 'Kachkéis & {F}', 'Dem {F} säi Buttek', 'Halle {R}'],
  wine: ['Cave {R}', 'De {A} Stopp', 'Wäikeller {F}', 'Um Faass {F}', 'Riesling & {F}', 'Garrafeira {F}'],
  cafe: ['Café {R}', 'Kaffi {F}', 'De {A} Kaffi', 'Kaffisstuff {F}', 'Tass & Taart {F}', 'Pastelaria {F}', 'Zum {A} {B}', 'Salon de Thé {R}', 'Schockela {F}'],
  restaurant: ['Beim {A} {B}', 'Brasserie {R}', 'Bistrot {R}', 'Kniddelen {F}', 'Judd mat {F}', 'Um Härd vum {F}', 'La Table {R}', 'Bouneschlupp {F}', 'Wäistuff {F}', 'Auberge {R}', 'Stuff {F}'],
  pizza: ['Trattoria {F}', 'Pizzeria Zio {F}', 'Osteria {F}', 'Forno {F}', 'Pasta & {F}', 'Da Nonna {F}'],
  port: ['Tasca {F}', 'Churrasqueira {F}', 'Casa {F}', 'Bacalhau & {F}', 'Cantinho {F}', 'Adega {F}'],
  asia: ['Nuddelhaus {F}', 'De {A} Wok', 'Lotus {R}', 'Rais & {F}', 'De {A} Koi', 'Teekanne {F}'],
  bar: ['De {A} {B}', 'Humpen {F}', 'Bar {R}', 'Beim {F} um Tresen', 'Zum {A} {B}', 'Dem {F} säi Béier', 'Kellerbar {F}', 'Drëpp & {F}'],
  snack: ['Frittebud {F}', 'De {A} Fritt', 'Gromperekichelcher {F}', 'Mettwupp {F}', 'Friterie {R}', 'Snack {F}'],
  gelato: ['Gelateria {F}', 'Äis {F}', 'De {A} Pinguin', 'Glacier {R}'],
  pharmacy: ['Apdikt {F}', 'Pharmacie {R}', 'De {A} Märtel', 'Apdikt Zum {A} {B}', 'Pharmacie {F}'],
  books: ['Bicherstuff {F}', 'Librairie {R}', 'De {A} Bicherwuerm', 'Säit 7 {F}', 'Livraria {F}', 'Papeterie {R}', 'Bicher & {F}'],
  hair: ['Coiffeur {F}', 'Schnëtt & {F}', 'Salon {R}', 'De {A} Lackelchen', 'Hoer {F}', 'Barbearia {F}', 'Bei der {F} hir Schéier'],
  clothes: ['Atelier {F}', 'Chemiserie {R}', 'De {A} Knapp', 'Nol & Fuedem {F}', 'Maison {F}', 'De {A} Mantel', 'Strëmp {F}', 'Sartoria {F}', 'Vestiaire {R}', 'Schong {F}'],
  jewel: ['Bijouterie {R}', 'De {A} Rank', 'Auer & {F}', 'Goldschmatt {F}', 'Ourivesaria {F}'],
  optic: ['Optik {F}', 'De {A} Brëll', 'Lunettes {R}', 'Kuck mol {F}'],
  flower: ['Blummen {F}', 'Fleurs {R}', 'De {A} Bouquet', 'Flores {F}', 'Rous & {F}'],
  gift: ['Kaddosbuttek {F}', 'De {A} Krom', 'Galerie {R}', 'Kromkëscht {F}', 'Brocante {R}', 'Dëppefest {F}', 'Objets {R}'],
  toy: ['Spillkëscht {F}', 'De {A} Kreesel', 'Jouets {R}', 'Pëppchen {F}'],
  bike: ['Vëlosbud {F}', 'De {A} Pneu', 'Cycles {R}', 'Speech & {F}'],
  hotel: ['Hôtel {R}', 'Hotel Zum {A} {B}', 'Pensioun {F}', 'Hôtel {F}', 'Hotel De {A} {B}'],
  vacant: ['Ze lounen'],
};
export const norm = s => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function makeNamer(points) {
  const real = new Set(points.filter(p => p.name).map(p => norm(p.name))), used = new Set();
  return (kind, seed) => {
    if (kind === 'vacant') return 'Ze lounen'; const R = rng(seed ^ 991), pick = a => a[Math.floor(R() * a.length)]; let s = '';
    for (let i = 0; i < 400; i++) { s = pick(X[kind]).replace('{F}', pick(FIRST)).replace('{A}', pick(ADJ)).replace('{B}', pick(BEASTS)).replace('{R}', pick(FR)); if (s.length <= 30 && !used.has(s) && !real.has(norm(s))) break; if (i > 60) { s = `${s} ${pick(['II', 'Junior', '& Co', '& Fils'])}`; if (s.length <= 32 && !used.has(s)) break; } }
    used.add(s); return s;
  };
}
