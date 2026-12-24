// Shadow map in two layers. The city stands still, so its depth is drawn into a map of its own now and then; every frame that map is
// copied and only what moves (bike, people, cars, trams, animals, market rides) is drawn on top. Saves most of the shadow cost.
const STILL = 29, MOVING = 30; // three.js layers used as tags; the camera only looks at layer 0, so they do not affect the picture
const MOVES = /^(bike|people|traffic|rail-vehicles|wildlife|quests|fly|landmark lift cabin|landmark funi)/;

/** Tags every shadow caster as moving or still. */
export function tag(scene) {
  const walk = (o, moving) => { if (o.castShadow) { o.layers.enable(moving ? MOVING : STILL); o.layers.disable(moving ? STILL : MOVING); } for (const c of o.children) walk(c, moving || c.matrixAutoUpdate); };
  for (const o of scene.children) walk(o, MOVES.test(o.name) || !!o.isMesh && o.matrixAutoUpdate);
}
export function cacheShadows({ renderer, scene }, sun) {
  const SM = renderer.shadowMap, draw = SM.render, sh = sun.shadow, gl = renderer.getContext(), props = renderer.properties, cache = { stale: true, on: true, redraws: 0 }; let still = null, live = null, tagged = -9;
  const clear = renderer.clear, copy = () => { // replaces the clear at the start of the second pass
    const a = props.get(still).__webglFramebuffer, b = props.get(live).__webglFramebuffer, n = still.width; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
    gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, b);
  };
  SM.render = function (lights, sc, cam) {
    if (sc !== scene || !cache.on || !lights.includes(sun)) { sh.camera.layers.mask = 1; if (sc === scene && live) sh.map = live; draw.call(SM, lights, sc, cam); if (sc === scene) live ??= sh.map; return; }
    if (!sh.needsUpdate) return; const only = [sun];
    if (cache.stale || !live) {
      const now = performance.now(); if (now - tagged > 1500) { tagged = now; tag(scene); }
      sh.camera.layers.mask = 1 << STILL; sh.map = still; draw.call(SM, only, sc, cam); still = sh.map; cache.redraws++;
      if (!live) { sh.map = null; sh.needsUpdate = true; draw.call(SM, only, sc, cam); live = sh.map; } // let three.js build an identical second map
      cache.stale = false;
    }
    sh.map = live; sh.needsUpdate = true; sh.camera.layers.mask = 1 << MOVING; renderer.clear = copy; try { draw.call(SM, only, sc, cam); } finally { renderer.clear = clear; }
  };
  return cache;
}
