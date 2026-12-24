// GLSL for the dome, the shared fog, and rain and snow.
/* Fog is patched into three's own chunks, so every material in the game gets it: clear-air haze, mist lying in the gorges
   (denser towards y = 0, the Alzette), and haze that glows towards the sun on lit materials.
   It only reads fogColor / fogNear / fogFar, so ordinary custom shaders that use those uniforms still look right. */
import { smoothShadows } from '../buildings/shader.js';
export function patchChunks(C) {
  if (C.__letz) return; C.__letz = true;
  C.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth; varying vec3 vFogRay;
#endif`;
  C.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z; vFogRay = ( mvPosition * viewMatrix ).xyz; // world-space offset from the eye
#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogRay;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
  ${FOG_FN}
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = letzFog( vFogRay, cameraPosition, fogNear, fogFar );
  #endif
  vec3 letzFogCol = fogColor;
  #ifdef LETZ_LIGHTS
    #if NUM_DIR_LIGHTS > 0
      letzFogCol += directionalLights[ 0 ].color * letzGlow( dot( normalize( ( viewMatrix * vec4( vFogRay, 0.0 ) ).xyz ), directionalLights[ 0 ].direction ) );
    #endif
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, letzFogCol, fogFactor );
#endif`;
  C.lights_pars_begin = '#define LETZ_LIGHTS\n' + C.lights_pars_begin;
  // Fade shadows out near the border of the shadow box instead of cutting them with a line.
  // Every surface gets the even 3 x 3 filter: the noise of three's own one shows as dots on stone, render and paint.
  C.shadowmap_pars_fragment = smoothShadows(C.shadowmap_pars_fragment.replace(/(\) \* 0\.2;)/, `$1
        vec2 letzE = abs( shadowCoord.xy - 0.5 ) * 2.0; shadow = mix( shadow, 1.0, smoothstep( 0.82, 0.99, max( letzE.x, letzE.y ) ) );`));
}
export const FOG_FN = `
  float letzGlow( float d ) { d = max( d, 0.0 ); d *= d; d *= d; return 0.045 * d + 0.075 * d * d * d; }
  float letzFog( vec3 ray, vec3 eye, float n, float f ) {
    float L = length( ray ), x = L / f;
    float haze = 3.0 * x * sqrt( x );
    const float H = 26.0;
    float k = ray.y / H, a = exp( - clamp( eye.y / H, -1.0, 40.0 ) );
    float mist = a * ( abs( k ) < 0.001 ? 1.0 : ( 1.0 - exp( - clamp( k, -12.0, 40.0 ) ) ) / k ) * L / ( n * 3.0 );
    return 1.0 - exp( - haze - min( mist, 40.0 ) );
  }`;

export const domeVert = `varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; gl_Position.z *= 0.999999; }`;
export const domeFrag = `
varying vec3 vDir;
uniform sampler2D uNoise; uniform vec3 uZen, uHor, uTw, uLight, uLightDir, uSun, uMoon, uCloudLit, uCloudDark, uGround;
uniform float uAmbSat, uMurk, uCov, uVeil, uStars, uMoonI, uTime, uWindT, uEnv, uDisc;
${FOG_FN}
float hash3( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float cloud( vec2 u ) { // large shapes set where clouds are, two finer layers break up their edges
  float a = texture2D( uNoise, u * .061 ).r, b = texture2D( uNoise, u * .19 + vec2( .37, .11 ) ).g, c = texture2D( uNoise, u * .57 + vec2( uWindT * .11, .7 ) ).b;
  return a * .62 + b * .28 + c * .10;
}
void main() {
  vec3 d = normalize( vDir ); float up = max( d.y, 0.0 ), sd = dot( d, uSun ), px = max( length( fwidth( d ) ), .0009 );
  float g = letzGlow( dot( d, uLightDir ) );
  vec3 hor = uHor + uLight * g;
  float t = 1.0 - exp( - up * 4.6 ); t = mix( t, sqrt( up ), .28 );
  vec3 col = mix( hor, uZen + uLight * g * .5, smoothstep( 0.0, 1.0, t ) * .55 + t * .45 );
  vec2 sh = normalize( uSun.xz + 1e-5 ), dh = normalize( d.xz + 1e-5 ); float side = .5 + .5 * dot( sh, dh );
  float band = smoothstep( -.025, .06, d.y ) * exp( - up * 5.0 );
  col *= 1.0 - band * side * side * min( uTw.r, 1.0 ) * uVeil * .55; // the afterglow replaces the blue instead of turning it pink
  col += uTw * band * ( side * side * side + .05 ) * uVeil;
  col += vec3( .20, .10, .13 ) * uTw.r * exp( - ( up - .16 ) * ( up - .16 ) * 81.0 ) * pow( 1.0 - side, 2.0 ) * uVeil * .55; // pink band opposite the sun
  float clear = 1.0;
  if ( d.y > 0.004 ) {
    vec2 u = d.xz / ( d.y + .085 ) * 1.55 + vec2( uWindT, uWindT * .35 );
    float n = cloud( u ), lo = mix( .66, .26, uCov ), dens = smoothstep( lo, lo + mix( .17, .30, uCov ), n );
    float n2 = cloud( u - uLightDir.xz / ( max( uLightDir.y, .0 ) + .35 ) * .16 );
    float lit = clamp( .55 + ( n - n2 ) * 3.6 - ( n - lo ) * .55, 0.0, 1.0 );
    float edge = smoothstep( .004, .16, d.y ), a = dens * edge * mix( .78, 1.0, uCov );
    vec3 cc = mix( uCloudDark, uCloudLit, lit );
    cc += uLight * g * 2.2 * ( 1.0 - dens * .75 );               // silver lining
    cc += uTw * side * side * exp( - up * 3.0 ) * .75 * ( 1.0 - uCov * .8 ); // underside catches the afterglow
    cc = mix( hor, cc, smoothstep( .0, .30, d.y ) );
    col = mix( col, cc, a ); clear = 1.0 - a;
  }
  float murk = uMurk * exp( - up * 1.3 ); col = mix( col, hor, murk ); clear *= 1.0 - murk; // thick fog hides the clouds too
  if ( uEnv < .5 ) {
    if ( uStars > .002 && d.y > 0.0 ) {
      vec3 p = d * 92.0, id = floor( p ); float h = hash3( id );
      if ( h > .955 ) {
        vec3 c = normalize( id + .5 + ( vec3( hash3( id + 7.1 ), hash3( id + 3.7 ), hash3( id + 1.3 ) ) - .5 ) * .6 );
        float r = length( d - c ), m = fract( h * 97.0 ); m = m * m * m * m * m;
        float tw = .78 + .22 * sin( uTime * ( 1.5 + 3.0 * fract( h * 31.0 ) ) + h * 600.0 );
        col += mix( vec3( .72, .83, 1.0 ), vec3( 1.0, .86, .68 ), fract( h * 53.0 ) ) * ( .07 + 1.25 * m ) * tw * smoothstep( px * 1.25, px * .25, r ) * uStars * smoothstep( .02, .28, d.y ) * clear;
      }
    }
    if ( uMoonI > .001 ) {
      float md = dot( d, uMoon ), R = .0125, r = acos( clamp( md, -1.0, 1.0 ) ) / R;
      vec3 mc = vec3( .92, .95, 1.0 ) * uMoonI;
      col += mc * ( .055 * exp( - r * .16 ) + .022 * exp( - r * .035 ) ) * ( .35 + .65 * clear );
      if ( r < 1.15 ) {
        vec3 rt = normalize( cross( vec3( 0.0, 1.0, 0.0 ), uMoon ) ), tp = cross( uMoon, rt ); vec2 q = vec2( dot( d, rt ), dot( d, tp ) ) / R;
        float s = texture2D( uNoise, q * .11 + .31 ).r * .65 + texture2D( uNoise, q * .31 + .2 ).g * .35;
        col = mix( col, mc * ( 1.65 - 1.0 * smoothstep( .44, .62, s ) ) * ( 1.0 - .22 * r * r ), ( 1.0 - smoothstep( 1.0 - px * 60.0, 1.0 + px * 60.0, r ) ) * clear );
      }
    }
    float disc = smoothstep( .99988, .99994, sd ) + .035 * pow( max( sd, 0.0 ), 900.0 ) + .008 * pow( max( sd, 0.0 ), 120.0 );
    col += uSun.y > -.02 ? uDisc * disc * ( vec3( .5, .42, .3 ) * .4 + uLight ) * 5.0 * clear * clear * smoothstep( -.004, .012, d.y ) : vec3( 0.0 );
  } else { // ambient light: keep shade cool but never ink blue, the city bounces a lot of warm light back
    col = mix( col, uGround, smoothstep( .02, -.10, d.y ) ); col = mix( vec3( dot( col, vec3( .2126, .7152, .0722 ) ) ) * vec3( 1.02, 1.0, .97 ), col, uAmbSat );
  }
  col += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) * col * .02;
  gl_FragColor = vec4( max( col, 0.0 ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Drops live in a box that wraps around the camera, so the shader needs only a seed per drop and the clock. */
export const dropVert = `
attribute vec4 seed; uniform vec3 uBox, uShift, uVel, uCamVel; uniform float uAmt, uSnowy, uTime, uPix; varying vec2 vQ; varying float vA;
void main() {
  vec3 s = seed.xyz * uBox + uShift; float ph = seed.w * 6.2832;
  if ( uSnowy > .5 ) s += vec3( sin( uTime * .9 + ph ), .25 * sin( uTime * 1.7 + ph * 3.0 ), cos( uTime * .7 + ph * 2.0 ) ) * .45;
  vec3 r = mod( s - cameraPosition, uBox ) - uBox * .5, p = cameraPosition + r; float dist = length( r );
  vec3 look = r / max( dist, .01 ), ax = uSnowy > .5 ? vec3( 0.0, 1.0, 0.0 ) : normalize( uVel * ( .85 + .3 * seed.w ) - uCamVel );
  vec3 sideV = normalize( cross( ax, look ) + 1e-4 ); if ( uSnowy > .5 ) ax = cross( look, sideV );
  float want = uSnowy > .5 ? .011 + .017 * fract( seed.w * 17.0 ) : .0032, wid = max( want, dist * uPix ), len = uSnowy > .5 ? wid : .20 + .20 * seed.w;
  vQ = position.xy; vec3 e = abs( r ) / ( uBox * .5 );
  vA = ( want / wid ) * ( uSnowy > .5 ? 1.0 : .9 ) * smoothstep( 1.0, .75, max( e.x, max( e.y, e.z ) ) ) * smoothstep( .9, 2.8, dist ) * step( fract( seed.w * 7.31 ), uAmt );
  if ( vA < .004 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4( p + sideV * position.x * wid + ax * position.y * len, 1.0 );
}`;
export const dropFrag = `
uniform vec3 uCol; uniform float uSnowy; varying vec2 vQ; varying float vA;
void main() {
  float a = uSnowy > .5 ? smoothstep( 1.0, .35, length( vQ ) ) : ( 1.0 - vQ.x * vQ.x ) * smoothstep( 1.0, .2, abs( vQ.y ) ) * .55;
  gl_FragColor = vec4( uCol, a * vA );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
