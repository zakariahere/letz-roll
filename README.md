# Lëtz Roll

![Title screen over the Alzette valley](docs/images/title.jpg)

A browser game about riding a bike through the real Luxembourg City. The map is 4.8 by 4.8 km, from the Gare to Kirchberg, with the gorges, bridges and old town at their measured heights. You can also take off and fly over it.

There is no place you have to be, but there is plenty to do: 12 courier jobs, 4 time trials, 30 golden lions to find and 15 postcards to collect. The clock runs, the weather changes and it is nearly Christmas.

- **Fireworks.** Every night from 22:00 to 23:00 a show goes up from Pont Adolphe. Press K for a rocket of your own at any time.
- **Free rides.** The Pfaffenthal panoramic lift, the Grund lift and the funicular carry you and the bike between the valleys and the plateaus. Stop at a door and press Enter. Like all public transport in Luxembourg, they cost nothing.
- **Motorbike.** Press V and the bike grows a tank, an engine and a yellow number plate. It does about 80 km/h, and 108 with Shift.
- **Flow.** Air time, top speed, stairs and close shaves with traffic chain into a line with a multiplier. Ride calmly for five seconds to bank it. A crash loses it.
- **Winterlights rides.** Board the Riserad, the big wheel beside the Gëlle Fra, for a slow turn above the Pétrusse valley, take a horse on the Päerdskarussell, or skate two laps on the Knuedler ice rink. Stop beside one and press Enter. At night the top of the wheel gets its own fireworks.
- **Kichelcher courier.** Stop at a Kichelcher-Kinnek stall on the Christmas market to pick up hot Gromperekichelcher (potato pancakes), then follow the golden beam to the customer's door before they go cold. Speed, rain and crashes cool them. Three stars earn a thank-you in Luxembourgish and a rocket.
- **Bungee.** Stop in the middle of the Rout Bréck and press Enter for a 60 m fall towards Pfaffenthal on an elastic cord.
- **Hop on the tram.** Stop beside a tram with open doors and press Enter. You and the bike ride at the front window, free like all public transport here, and get off at any stop.
- **Paddle the Alzette.** At the blue paddle sign in the Grund, take a kayak downstream under the Bock cliffs to Pfaffenthal. W and S set the pace, A and D steer.
- **Duck Race.** By day a few hundred rubber ducks drift down the Alzette from the Grund to the Bock, as in the city's yearly charity race. Beat them in the kayak.
- **Kachkéis power.** Stop at a Kéisglack cheese stall on the market and the bike hops nearly three metres for 25 seconds.
- **Melusina.** There is a legend about the Alzette below the Bock. Go and look at night, and ring your bell.
- **A story.** Ride a little and a fox called Renert finds you. He bets that by the time the fireworks go up you will know the town and the town will know you. Nine short chapters introduce Maisy, Gast, Bomi Léonie, Néckel, Joss and Här Tun, and end with everyone at the Gëlle Fra. Press L for your journal, which reads like a letter home; you can skip a chapter or put the story away there. `?story=new` starts it again.
- **Look and feel.** Medium and high quality add soft contact shading, sun shafts and a colour grade that follows the hour. At motorbike speed the picture streaks and the lens widens; landings thump and kick up dust or snow; the bell, every find and every finished job answer with light; tyres leave a line in fresh snow. Photo mode (P) focuses on the middle of the frame and blurs the rest: G changes the film (Natural, Honey, Frost, Postcard, Noir, Faded), B switches the blur. `?fx=off` turns the shading and shafts off.
- **Traffic.** Six car shapes with rounded bodies, clear-coat paint, see-through glass, interiors and drivers, plus vans, buses and cargo bikes.

Everything you see and hear is made in code. The game loads no models, textures or sound files, and makes no network calls beyond its own server.

## Pictures

| | |
| --- | --- |
| ![Riding along Rue de la Poste](docs/images/ride.jpg)<br>Riding through the old town | ![The Red Bridge above Pfaffenthal in snow](docs/images/red-bridge-snow.jpg)<br>The Red Bridge in snow |
| ![Christmas market huts lit at dusk](docs/images/christmas-market.jpg)<br>Christmas market on Place d'Armes at dusk | ![Flying over the roofs of Ville Haute](docs/images/fly.jpg)<br>Flying over Ville Haute |
| ![City map with jobs, trials and postcards](docs/images/map.jpg)<br>The map, with jobs, time trials and postcards | ![Fireworks above Pont Adolphe at night](docs/images/fireworks.jpg)<br>Fireworks over Pont Adolphe, every night at 22:00 |

## Run it

You need [Node.js](https://nodejs.org) and a browser with WebGL 2.

```powershell
npm install; npm run dev
```

Then open <http://localhost:5199>. The first load takes about 15 seconds on a fast PC and longer on slower ones, because the city is built in your browser.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the game on port 5199 |
| `npm run build` | Makes a static copy in `dist/` |
| `npm test` | Runs the tests |
| `npm run data` | Rebuilds the world files (see below) |

If it runs slowly, choose Low or Medium under Quality in the settings and reload.

## Controls

| Key | On the bike | In the air |
| --- | --- | --- |
| W, S or up, down | Pedal, brake | Forward, back |
| A, D or left, right | Steer | Sideways |
| Shift | Sprint | Faster |
| Space | Hop | Up |
| Ctrl or X | | Down |
| Q, E or mouse drag | Look around | Turn, look |
| Mouse wheel | Zoom | Flying speed |
| Click | Ring the bell | Land on that street |
| F | Take off | Land |
| B | Ring the bell | |
| Enter | Board or try whatever the blue prompt offers (lifts, rides, tram, kayak, bungee), talk to someone, next line | |
| K | Light a rocket | Light a rocket |
| V | Motorbike on or off | |
| R | Back to the road | |
| C | Change camera | |

These work in both: M map and fast travel, J jobs and collections, L journal, P photo mode (G film, B blur), T one hour later, N next weather, H all keys, Esc menu.

On a touch screen you get a stick and buttons instead. The menu there has "Back to the road". Photo mode needs a keyboard.

Your stars, best times, finds, free rides, best flow line, settings and last position are kept in the browser's local storage.

## Data and licences

| What | Source | Licence |
| --- | --- | --- |
| Streets, buildings, water, trees, names | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | ODbL |
| Terrain and building heights | LiDAR 2024, Administration du cadastre et de la topographie, Luxembourg | CC0 |
| 3D engine | [three.js](https://threejs.org) | MIT |

The files in `public/world/` are derived from OpenStreetMap. If you pass them on, keep the credit and the ODbL terms. The game shows the credit on its title screen and in Credits.

The shops, jobs and people in the game are invented. The postcards describe real places.

## How the world is built

1. `tools/fetch-osm.mjs` downloads streets, buildings, areas and points from OpenStreetMap into `data/raw/`.
2. `tools/fetch-lidar.py` reads the city's part of the national 2024 LiDAR survey: the bare ground at 2 m and the surface with roofs and trees at 1 m.
3. `tools/build-world.py` combines them. It measures eaves and ridges for 15,185 buildings, sets bridge decks and 10,706 pieces of street and rail on the ground, places 77,783 trees and writes `public/world/`.
4. The browser reads those files and makes all the geometry, materials and sound from them.

The finished world files are included, so you only need steps 1 to 3 to refresh the map. They need Python with numpy, scipy, shapely, pyproj and rasterio.

Units are metres. x points east, z points south, and y = 0 is 230 m above sea level.

## Architecture

- `src/main.js` starts the renderer, loads the world, builds the modules and runs the frame loop.
- `src/core/` holds what everyone shares: world loading, ground height, collision and the module list.
- `src/modules/` holds one file per part of the game, such as `buildings`, `traffic`, `bike`, `quests`, `audio`, `hud` and `map`. Each exports `create(ctx)` and returns an `update`. Larger ones keep helpers in a folder of the same name.
- Modules talk through `ctx.events` and `ctx.services`, so the game still runs when one is missing. A few share small helper files, such as map drawing for the minimap.
- Rules and calculations sit in files without three.js, so Node can test them directly.

`docs/CONTRACT.md` has the full interface. To look at one part alone, add for example `?only=sky,terrain,buildings&q=low` to the address.

`tools/shot.mjs` takes screenshots from a script, and `tools/find.mjs` looks up real features and their coordinates. `tools/bootart.mjs` redraws the loading screen's scene (Pont Adolphe at blue hour) into `index.html`.
