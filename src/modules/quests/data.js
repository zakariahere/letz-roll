// Everything written by hand: jobs, lions, postcards and time trials. Pure data.
// `at` is [x, z] near the real place; logic.js moves it to the closest spot a bike can actually reach.
// Postcard notes hold only well documented history. Keep them that way.

export const COURIERS = [
  { id: 'gromper', icon: 'food', item: 'Gromperekichelcher', title: 'Hot Potato', from: { at: [-1022, 536], name: "Place d'Armes" }, to: { at: [-520, 742], name: 'the Grund bridge' },
    text: 'Three Gromperekichelcher, straight from the pan. The Grund has the apple sauce ready.', done: 'Still sizzling. Someone hums "Hämmelsmarsch" with their mouth full.', late: 'Cold, but eaten in respectful silence.' },
  { id: 'violin', icon: 'violin', item: 'a violin', title: 'Second Violin, First Panic', from: { at: [-700, 1790], name: 'Gare Centrale' }, to: { at: [-90, -285], name: 'the Philharmonie' },
    text: 'Found on a bench at the Gare: one violin. Missing one violin: the Philharmonie, tonight.', done: 'The A is perfect. So is your timing.', late: 'They played the slow movement twice to wait for you.' },
  { id: 'letter', icon: 'letter', item: 'a sealed letter', title: 'By Royal Pedal', from: { at: [30, -600], name: 'the European Court' }, to: { at: [-764, 528], name: 'the Grand-Ducal Palace' },
    text: 'Cream paper, red wax, no sender. Do not bend, do not sniff, do not ask.', done: 'The guard almost smiles. In his world, that is a parade.', late: 'The guard looks at his watch. Then at you. Then at his watch.' },
  { id: 'kachkeis', icon: 'food', item: 'a pot of Kachkéis', title: 'Cheese on the Run', from: { at: [-885, 590], name: 'the Knuedler' }, to: { at: [-330, 2130], name: 'Bonnevoie' },
    text: 'Warm Kachkéis for Bouneweg. Keep it level: this cheese has travelled before.', done: 'Mustard on top, bread below, peace on earth.', late: 'It has set in the shape of your basket. They love it.' },
  { id: 'schlupp', icon: 'food', item: 'a pan of Bouneschlupp', title: 'Bean There, Spilled That', from: { at: [-1880, 1704], name: 'Hollerich' }, to: { at: [-1580, -520], name: 'Limpertsberg' },
    text: 'Grandma in Hollerich made Bouneschlupp. Her grandson uphill claims he can cook. Nobody believes him.', done: 'Delivered with every bean accounted for. She did count them.', late: 'Lukewarm. Blame the hill, not the beans.' },
  { id: 'book', icon: 'book', item: 'an overdue book', title: 'Slightly Overdue', from: { at: [-930, 480], name: 'the City Library' }, to: { at: [1500, -1540], name: 'the National Library' },
    text: 'Borrowed for two weeks. In 1984. Both libraries agreed never to speak of it, if you hurry.', done: 'Stamped, shelved, forgiven.', late: 'One more late fee on the pile. It is a tall pile.' },
  { id: 'boxe', icon: 'food', item: 'Boxemännercher', title: 'Heads Must Stay On', from: { at: [-1760, 610], name: 'a bakery in Belair' }, to: { at: [-1560, -640], name: 'the Lampertsbierg school' },
    text: 'A tray of Boxemännercher for the Kleeschen party. Little brioche men, very fragile necks.', done: 'All heads attached. The class eats those first.', late: 'The class started singing without them. Verse nine now.' },
  { id: 'bell', icon: 'bell', item: 'an old tram bell', title: 'Ding, Then Dong', from: { at: [-1723, -617], name: 'the Tramsschapp' }, to: { at: [-690, 1755], name: 'the tram stop at the Gare' },
    text: 'The old tram depot lends its bell to the new tram. It rings at every cobble, so everyone will know.', done: 'Ding! The new tram blushes.', late: 'You were heard long before you were seen.' },
  { id: 'cremant', icon: 'bottle', item: 'a case of Crémant', title: 'Do Not Shake', from: { at: [0, 330], name: 'the old breweries in Clausen' }, to: { at: [-150, -70], name: 'Mudam' },
    text: 'Crémant from the Moselle for an art opening. Cobbles down here, glass up there. Good luck.', done: 'Pop! That one was meant to do that.', late: 'They toasted with tap water and called it a performance.' },
  { id: 'ore', icon: 'rock', item: 'a lump of iron ore', title: 'Heavy Heritage', from: { at: [-1240, -1290], name: 'the old Eich forge' }, to: { at: [-540, 760], name: "the 'natur musée'" },
    text: 'One lump of red Minett ore for the museum. It made the country rich and will make you sweat.', done: 'The curator weighs it. You both pretend it was light.', late: 'It waited millions of years. Ten minutes more were fine.' },
  { id: 'glasses', icon: 'glasses', item: 'reading glasses', title: 'Justice Is Blind', from: { at: [420, -740], name: 'the Court of Auditors' }, to: { at: [-650, 960], name: 'the Cité Judiciaire' },
    text: 'The judge left her reading glasses up in Kirchberg. Justice is blind, but she would like to see the lunch menu.', done: 'She reads the verdict, then the menu. Kniddelen it is.', late: 'She ordered by smell. The court will remember this.' },
  { id: 'trunks', icon: 'bag', item: 'swimming trunks', title: 'A Brief Delivery', from: { at: [1235, 60], name: 'Cents' }, to: { at: [622, -881], name: "d'Coque" },
    text: 'A swimmer is hiding in a changing room at d\'Coque. His trunks are in Cents. You see the problem.', done: 'A hand reaches out, grabs them and gives a thumbs up.', late: 'He has made a rather good skirt out of kickboards.' },
];

export const POSTCARDS = [
  { id: 'bock', name: 'The Bock', at: [-493, 482], text: 'In 963 Count Siegfried acquired this rock, and the city grew up around the castle that stood on it. The casemates inside were dug in the 18th century, when the Austrians held the fortress.' },
  { id: 'corniche', name: 'Chemin de la Corniche', at: [-588, 585], text: 'This walk on the old ramparts is often called the most beautiful balcony in Europe. Below you lie the Alzette and the roofs of the Grund.' },
  { id: 'palace', name: 'Grand-Ducal Palace', at: [-760, 538], text: 'The oldest part dates from the 1570s, when it was built as the town hall. It became the city residence of the Grand Dukes in the 1890s.' },
  { id: 'gellefra', name: 'Gëlle Fra', at: [-985, 738], text: 'The Golden Lady by Claus Cito was unveiled in 1923 to honour the Luxembourgers who fell in the First World War. The Nazi occupiers pulled her down in 1940, and she returned to her column in 1985.' },
  { id: 'adolphe', name: 'Pont Adolphe', at: [-1118, 800], bridge: true, on: 'Pont Adolphe', text: 'When it opened in 1903, its great arch of about 85 metres was the largest stone arch in the world. Today cyclists and walkers have their own path, hung underneath the deck.' },
  { id: 'cathedral', name: 'Notre-Dame Cathedral', at: [-864, 664], text: 'The first stone was laid in 1613 for the church of the Jesuit college. It became a cathedral in 1870, when Luxembourg became a diocese.' },
  { id: 'knuedler', name: 'Place Guillaume II', at: [-867, 606], text: 'The rider is William II, King of the Netherlands and Grand Duke of Luxembourg. Locals say Knuedler, after the knotted cords of the Franciscan friars whose monastery stood here.' },
  { id: 'philharmonie', name: 'Philharmonie', at: [-96, -240], text: 'Christian de Portzamparc designed this concert hall, which opened in 2005. Its white facade is a forest of more than 800 slender steel columns.' },
  { id: 'mudam', name: 'Mudam', at: [-160, -52], text: 'The museum of modern art was designed by I. M. Pei and opened in 2006. It stands right beside the rebuilt Fort Thüngen.' },
  { id: 'eechelen', name: 'Dräi Eechelen', at: [-280, -14], text: 'Fort Thüngen got its nickname from the acorns on top of its three towers. Most of the fortress was demolished after the Treaty of London of 1867 declared Luxembourg neutral.' },
  { id: 'redbridge', name: 'The Red Bridge', at: [-700, -190], bridge: true, on: 'Pont Grande-Duchesse Charlotte', text: 'The Grand Duchess Charlotte Bridge was designed by Egon Jux and opened in 1966. It joins the city centre to Kirchberg, high above the houses of the Pfaffenthal.' },
  { id: 'neimenster', name: 'Neimënster', at: [-440, 575], text: 'Benedictine monks built their new abbey here in the Grund in the 17th century. It later served as a prison, and today it is a cultural centre.' },
  { id: 'lift', name: 'Pfaffenthal Lift', at: [-905, 52], text: 'This public glass lift has joined the Pfaffenthal to the upper town since 2016. It is free, and it takes bicycles.' },
  { id: 'viaduct', name: 'The Old Viaduct', at: [-684, 1090], bridge: true, on: 'Pont Viaduc', text: 'Built between 1859 and 1861, it linked the city to its new railway station on the other side of the valley. People call it the Passerelle, or simply the Old Bridge.' },
  { id: 'schuman', name: 'Clausen', at: [3, 6], text: 'Robert Schuman was born in Clausen in 1886. His declaration of 9 May 1950 started what became the European Union, and 9 May is now Europe Day.' },
];

export const LIONS = [
  ['bock', [-492, 509], 'Where Siegfried got his bargain'], ['stierchen', [-418, 512], 'By the little bridge with a bull for a name'], ['goethe', [-545, 485], 'Reading over the poet\'s shoulder'],
  ['melusina', [-506, 565], 'Waiting for a mermaid'], ['abbey', [-455, 540], 'Outside the abbey, practising silence'], ['nicolas', [-567, 836], 'Next to a very small Saint Nicholas'],
  ['rham', [-328, 732], 'Up on the Rham, among the old towers'], ['pulpit', [-1068, 801], 'Preaching to the valley'], ['petrusse', [-1165, 890], 'In the shade of a very big arch'],
  ['cannon', [-615, 994], 'Cannon Hill, unarmed'], ['arches', [-690, 1110], 'Under the old viaduct'], ['vauban', [-1450, 300], 'Visiting the villa garden'],
  ['pirate', [-1442, 612], 'Would rather be a pirate'], ['amelie', [-1340, 208], 'Courting Princess Amélie'], ['glacis', [-1505, 112], 'Goes to chapel, never to the fair'],
  ['liftfoot', [-778, -84], 'Too short for the lift buttons'], ['grunewald', [-630, -30], 'Guarding a fort nobody attacks'], ['obergrunewald', [-395, 80], 'Lost in the outworks'],
  ['acorns', [-255, -8], 'Counting acorns. Three so far'], ['mudam', [-165, -66], 'Believes it is modern art'], ['olizy', [-462, -312], 'Missed the funicular'],
  ['islands', [785, -1012], 'Shipwrecked beside three islands'], ['venus', [105, 178], 'Bathing at the fountain of Venus'], ['dumoulin', [563, 325], 'Holding Fort Dumoulin alone'],
  ['hammer', [617, 814], 'Admiring Hamm from above'], ['mill', [1111, 1336], 'Listening for the grinding mill'], ['forge', [-1235, -1325], 'Keeping warm at the old forge'],
  ['watertower', [-1450, -855], 'Thirsty, near the water tower'], ['rotondes', [-478, 1621], 'Going round in circles'], ['library', [1500, -1550], 'Shhh. It is reading'],
].map(([id, at, hint]) => ({ id, at, hint }));

// Way-points pin the route down; the road graph fills in the rest and the gates.
export const TRIALS = [
  { id: 'corniche', name: 'Balcony to Basement', text: 'The whole Corniche, a wiggle through the old town, then the Montée du Grund. No brakes (please use brakes).', via: [[-545, 520], [-632, 681], [-655, 780], [-535, 765]] },
  { id: 'kirchberg', name: 'Plateau Plunge', text: 'From the glass towers of Kirchberg to the old breweries of Clausen.', via: [[-60, -200], [43, -16], [0, 330]] },
  { id: 'petrusse', name: 'Pétrusse Loop', text: 'Along the valley floor to the old viaduct and back again, with a stream for company.', via: [[-1258, 952], [-1082, 798], [-1005, 820], [-728, 1060], [-547, 1083], [-512, 1054], [-475, 1014], [-517, 1045], [-598, 1075], [-687, 1073], [-921, 863], [-1250, 950]] },
  { id: 'eich', name: 'Eecher Bierg', text: 'Leave Limpertsberg by the front door and arrive in Eich by the cellar.', via: [[-1255, -215], [-880, -1200]] },
];
