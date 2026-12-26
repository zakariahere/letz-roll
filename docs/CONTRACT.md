# Lëtz Roll: builder contract

A browser game: roam a real 4.8 × 4.8 km Luxembourg City on a bike, or fly over it. three.js 0.188 (WebGLRenderer), Vite, plain ES modules, no other runtime dependencies, **no external assets or network calls**: every mesh, texture and sound is made in code. This is an original game: do not copy names, UI, art or code from any other game, and do not use real company logos.

**Mood:** crisp early-winter Luxembourg. Warm sandstone and cream render, blue-black slate roofs, deep green gorges, honey-coloured evening light, Christmas lights at dusk. Stylised realism: correct shapes and believable materials, never flat grey boxes. It must hold up both from the air and from a saddle at 1.6 m eye height.

## Rules
- You own only the files named in your brief. Never edit `src/core/*`, `src/main.js`, `tools/*`, or another module. Need a core change? Work around it and say so in your result.
- A module is `src/modules/<name>.js` with `export default async function create(ctx)`, returning `{ update(dt, t) }` or null. Helper files go in `src/modules/<name>/`.
- `src/modules/<name>.claims.js` (landmarks, bridges only): `export default [osmBuildingIds]`. The generic `buildings` module skips those ids.
- Read other modules only through `ctx.services.x?.` with optional chaining. It may be missing or built later: look it up when used, not at create time.
- Deterministic: use `rng(osmId)` from `core/util.js`, never `Math.random()` for anything placed in the world.
- Budgets (medium quality, whole game ≤ 900 draw calls, ≤ 4 M triangles, 60 fps on an integrated GPU): merge geometry per chunk, `InstancedMesh` for repeats, share materials, `ctx.lod` for culling. Your module's own budget is in your brief. `update` ≤ 0.5 ms unless told otherwise; allocate nothing per frame. Build time ≤ 2.5 s; call `await ctx.breathe()` inside long loops.
- Do not start or stop the dev server: it is running at http://localhost:5199. Do not run builds, git, or installs. Do not kill processes.

## Units and world
Metres. x = east, **z = south**, y = up (0 = 230 m above sea level). `yaw` θ faces (sin θ, 0, cos θ), so 0 = south, π = north. Camera `views` use three.js yaw in degrees (0 = north).
`ctx.world`: 
- `meta`, `terrain` (Uint16, 2400², 2 m cells, cm), `landcover` (Uint8, same grid, codes in `meta.landcover`; row 0 = north edge z=-2400, col 0 = west edge)
- `buildings[]`: `{i: osmId, p:[x,z,…] outer ring (not closed), h?:[holes], b: lowest ground, g: highest ground at the wall, e: eave y, r: ridge y, a: area, est?: heights guessed, bb:[x0,z0,x1,z1], t?: {name, building, 'building:levels', 'roof:shape', amenity, shop, tourism, 'building:part', min_height, …}}`. Heights are measured by LiDAR. `r - e > 1.8` means pitched roof, otherwise flat. Extrude walls from `b - 0.5`. Ring order is consistent, but check winding yourself.
- `roads[]`: `{i, k: highway/railway kind, w: width, p:[x,y,z,…], n:[graph node ids, equal = connected], bridge?, tunnel?, passage?, name?, surface?, oneway?, lanes?, area?, layer?, …}`. Bridge `y` is the deck surface. Skip `tunnel` roads for anything visible. Rail kinds: `rail`, `tram`, `funicular`.
- `areas[]`: `{i, k: water|forest|scrub|park|garden|grass|meadow|farmland|allotments|cemetery|construction|railway|industrial|pitch|playground|square|bridge|historic|…, p:[x,z,…], h?, y, a, name?, sport?}`
- `lines[]`: `{i, k: retaining_wall|wall|city_wall|cliff|hedge|fence|stream|river|drain|…, p:[x,y,z,…], name?, height?, tunnel?}`
- `points[]`: `{k: amenity|shop|highway|railway|tourism|historic|place, v, x, y, z, name?, cuisine?, capacity?…}` e.g. amenity=bicycle_rental (Vel'OH docks), bench, waste_basket; highway=street_lamp, traffic_signals, crossing, bus_stop; railway=tram_stop
- `trees` Int16 ×4 each: `x*10, z*10, height*10, flags` (bit0 needle-leaved, bit1 mapped street/park tree)

## ctx
- `ctx.ground`: `terrain(x,z)`; `sample(x,z,feetY) → {y, deck}`; `height(x,z,feetY)`; `normal(x,z,feetY) → [x,y,z]`; `coverName(x,z)`; `nearestRoad(x,z,r,filter) → {road, seg, d, t, x, y, z, yaw}|null`; `roadGrid`/`decks` spatial hashes. **Always place things with ground.height**; without feetY it returns the top deck.
- `ctx.collide`: `resolve(x,z,r,y) → {x,z,hit,nx,nz}`, `addSolid(x,z,r,y0,y1)`, `buildingAt(x,z)`.
- `ctx.lod(object3d, x, z, radius, far, near=0)`: distance culling every 200 ms (also freezes the object's matrix). `ctx.chunk(items, size, it=>[x,z], (items,cx,cz)=>…)`.
- `ctx.quality`: `{tier, view, density, shadow, post}`. Scale counts by `density` and distances by `view/1500`.
- `ctx.env`: `{time 0–24, timeSpeed (hours per second), weather: 'clear'|'cloudy'|'rain'|'fog'|'snow', night 0–1, wet, snow, wind, sunDir}`. **Only `sky` writes night/wet/snow/sunDir**; the HUD writes time and weather. `ctx.uniforms` {uTime,uNight,uWet,uSnow,uWind,uSunDir} are live shared uniforms: plug them into shaders through `onBeforeCompile` (set `customProgramCacheKey`). Surfaces that face up should whiten with uSnow; windows and lamps glow with uNight.
- `ctx.state`: `{mode: 'title'|'fly'|'ride', paused, player:{pos (feet), vel, yaw, speed (m/s), lean, cadence, grounded, surface, deck}}`. Change mode only with `ctx.setMode(mode, {at:[x,z], yaw})`.
- `ctx.input`: `keys` (held `KeyboardEvent.code`), `pressed` (this frame), `mouse {dx,dy,wheel,down}`, `axis('KeyA','KeyD')`.
- `ctx.render`: replace it to add post-processing (sky only). `ctx.ui`: DOM root (pointer-events none; opt in per element). `ctx.settings`, `ctx.params`, `ctx.test`.
- Lights: only `sky` adds sun/ambient. No other real lights, except the bike's one headlight. Fake the rest with emissive materials and additive glow sprites.

## Events (`ctx.events.on/emit`)
`ready`; `mode {from,to,at,yaw}`; `key code`; `click {x,y,button}`; `resize`; `bell {x,z}`; `crash {speed,x,z}`; `land {impact}`; `toast {text, icon?, ms?}` (HUD shows it); `dock {name}`; `near {name, kind}` (rider close to a named place); `quest {type:'start'|'progress'|'done', quest}`; `collect {kind, id, n, total}`; `photo`; `sound {name, x?, y?, z?, gain?}` (audio plays: 'pickup','success','fail','click','whoosh','dog','duck','tram_bell','horn','church')

## Services
- `bike`: `{spawn(x,z,yaw), object3d, reset()}`; `fly`: `{goto(x,y,z,yawDeg,pitchDeg,seconds)}`
- `traffic`: `{cars:[{x,y,z,yaw,speed,len,wid}], signals?: fn(x,z)→'red'|'green'}`; `people`: `{list:[{x,y,z,scare}]}`; `rail`: `{trams:[{x,y,z,yaw,speed,len}]}` (live arrays, reused)
- `quests`: `{list, active, start(id), abandon(), markers:[{x,z,kind,label,color}]}`; `map`: `{toggle()}`; `sky`: `{sun}`
- `hud`: `{toast(text)}`
- `story`: `{state, chapter, cast, talking, say, skip(), reset(), setOff(v)}` (emits `story` events `{type: 'meet' | 'chapter' | 'finale', id, title}`); `journal`: `{open, close, on}` (key L); `finale`: `{start, stop, on}`; `reactions`: `{shout(id, text), stranger}`; `juice`: `{burst, sparks, ring, trauma}` (camera and particle feedback; `sky.post.fx` holds the speed blur and photo lens)
- `fireworks`: `{fire([x,y,z], t?, delay?)}` (show from 22:00 to 23:00 over Pont Adolphe); `lifts`: `{ends, near, riding, start(end)}`; `flow`: `{state: {line, mult, best, total}}`; `market`: `{spots, squares, rink, wheel, carousel}`; `fair`: `{gates, on, riding, near, start(gate), stop()}` (owns the camera while `on`); `courier`: `{stalls, state, order, take(i)}`; `ask`: `{offer(label, fn, small)` (call every frame the offer stands), `card(title, note, tag, secs)`, `sign(material, x, y, z)}`; `bungee`, `tramride`, `paddle`, `melusina`, `kachkeis` (each `{on, …}`). A module that takes the camera sets `ctx.state.seat` to a name and clears it after: the bike then ignores input and hides. Do not `ctx.lod` anything that moves: it freezes the object's matrix

## Keys
W/S or ↑/↓ pedal and brake, A/D or ←/→ steer, Shift sprint, Space hop, Q/E or mouse look, F switch fly/ride, R reset to road, B or left click bell, C camera, M map, T time forward, N next weather, P photo, J quest list, Enter accept the prompt (lift, fairground ride, tram, kayak, bungee), K light a rocket, V motorbike, H help, Esc menu.

## Check your work (required)
- `node tools/find.mjs "text"` or `node tools/find.mjs --near=x,z,r [regex]` finds real features and coordinates.
- `node tools/shot.mjs out=shots/<module>/a.jpg only=sky,terrain,<module> views="corniche;x,y,z,yaw,pitch" time=14 q=medium` takes screenshots and prints stats and console errors. Then **Read the jpg and look at it critically**: ask what a picky art director would reject, fix it, look again. Views with negative y are metres above ground. Options: `time= weather= mode=ride at=x,z eval="js" size=`. Take several views per run: it queues behind other agents (3 browsers at a time).
- Name the modules you need in `only=`; others are being written at the same time and may be broken. Another module's errors are not yours.
- Pure logic goes in files without three.js, so it can be tested with `node --test`.
- Finish with zero console errors from your module, at least one look at noon and one at night, and your budgets met.
