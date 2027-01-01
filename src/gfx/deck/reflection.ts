import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { GameScene } from '../../scenes/GameScene';
import { Wetness } from './wetness';
import { Tile, type ShipMap } from '../../world/ShipMap';

// El plano termina en cada mamparo, incluidos los que se pliegan al pasar el jugador.
// Las coordenadas de la segunda dimensión se invierten al tumbar la malla.
function plates(map: ShipMap) {
  const pos: number[] = [],
    indices: number[] = [],
    polish: number[] = [];
  for (let z = 0; z < map.h; ++z) {
    for (let x = 0; x < map.w; ++x) {
      const tile = map.tile(x, z);
      if (tile !== Tile.Floor && tile !== Tile.Door) continue;
      const i = pos.length / 3;
      const room = map.roomAt[map.idx(x, z)];
      const coating =
        tile === Tile.Door
          ? 1
          : room === 'hidroponico'
            ? 0.19
            : room === 'dormitorios' || room === 'ingenieria'
              ? 0.42
              : 1;
      polish.push(coating, coating, coating, coating);
      pos.push(x, -z, 0, x, -z - 1, 0, x + 1, -z - 1, 0, x + 1, -z, 0);
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aPolish', new T.Float32BufferAttribute(polish, 1));
  geo.setIndex(indices);
  return geo;
}

// Acabado cepillado. El ruido está anclado al metal y se filtra en la distancia.
function patina() {
  const bytes = new Uint8Array(256 * 256 * 4);
  let seed = 113;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24;
  for (let i = 0; i < bytes.length;) {
    const stripe = random();
    for (let j = 0; j < 256; j++) {
      bytes[i++] = random();
      bytes[i++] = (random() * 3 + stripe) / 4;
      bytes[i++] = random();
      bytes[i++] = 255;
    }
  }
  const map = new T.DataTexture(bytes, 256, 256);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const shader = {
  name: 'Acero pulido',
  uniforms: {
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    color: { value: null },
    uWear: { value: null },
    uTime: { value: 0 },
    uBoot: { value: [new T.Vector4(0,0,0,0), new T.Vector4(0,0,0,0), new T.Vector4(0,0,0,0)] },
    uWater: { value: null },
    uGrid: { value: new T.Vector2() },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    attribute float aPolish;
    varying vec4 vMirror;
    varying vec2 vDeck;
    varying float vPolish;
    void main() {
      vPolish = aPolish;
      vMirror = textureMatrix * vec4(position, 1.);
      vDeck = vec2(position.x, -position.y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec4 vMirror;
    varying vec2 vDeck;
    varying float vPolish;
    uniform sampler2D tDiffuse;
    uniform sampler2D uWear;
    uniform sampler2D uWater;
    uniform vec2 uGrid;
    uniform float uTime;
    uniform vec4 uBoot[3];
    void main() {
      vec3 view = normalize(cameraPosition - vec3(vDeck.x, 0., vDeck.y));
      float fresnel = pow(1. - abs(view.y), 3.);
      vec3 grain = texture2D(uWear, vDeck * vec2(.37, .82)).rgb - .5;
      vec2 stain = texture2D(uWear, vDeck * .019).rg - .5;
      vec2 film = texture2D(uWater, (vDeck + stain * .085) * uGrid).rg;
      float wet = smoothstep(.085, .76, film.r);
      float rim = smoothstep(.055, .185, film.r) * (1. - smoothstep(.185, .36, film.r));
      vec2 slope = vec2(dFdx(film.g), dFdy(film.g));
      // El frente de la onda se aleja del surtidor. El gradiente está acotado también a ras del suelo.
      vec2 ripple = clamp(slope, vec2(-.04), vec2(.04)) * .34 * sin(film.g * 37. + uTime * 12.) * smoothstep(.05, .3, film.g);
      // La onda altera el reflejo solo donde queda película de agua.
      if (wet > .02) for (int i=0; i<3; ++i) {
        vec4 drop = uBoot[i];
        vec2 delta = vDeck - drop.xy;
        float d = length(delta);
        float front = d - drop.z;
        float band = 1. - smoothstep(.015,.102,abs(front));
        ripple += delta / max(.06,d) * (.009 * drop.w * wet * band * sin(29.*front));
      }
      vec2 edge = abs(fract(vDeck) - .5);
      float plate = 1. - smoothstep(.461, .495, max(edge.x, edge.y));
      vec2 uv = vMirror.xy / vMirror.w;
      float blur = mix(.0045 + .003 * grain.z, .0008, wet);
      uv += ripple + (grain.xy + .5 * stain) * blur * 3.;
      vec2 dx = vec2(blur, 0.), dy = vec2(0., blur * 1.6);
      vec3 light = texture2D(tDiffuse, uv).rgb * .32;
      light += (texture2D(tDiffuse, uv + dx).rgb + texture2D(tDiffuse, uv - dx).rgb
             + texture2D(tDiffuse, uv + dy).rgb + texture2D(tDiffuse, uv - dy).rgb) * .17;
      float coverage = 1. - smoothstep(9., 16., distance(cameraPosition.xz, vDeck));
      float coat = mix((.145 + grain.z * .065) * plate, .43, wet);
      light += vec3(.045, .15, .235) * wet + vec3(.155, .39, .50) * rim;
      gl_FragColor = vec4(light, coverage * mix(vPolish, 1., wet) * min(.68, coat + fresnel * .36 * plate));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** Una sola captura especular por fotograma. El oblicuo de Reflector recorta lo que queda bajo la cubierta. */
export class DeckReflection {
  readonly surface: Reflector;
  private wear = patina();
  readonly wet: Wetness;
  private film: T.DataTexture;
  private uniforms: T.ShaderMaterial['uniforms'];

  constructor(scene: T.Scene, map: ShipMap, camera: T.Camera, renderer: T.WebGLRenderer) {
    const floor = (this.surface = new Reflector(plates(map), {
      shader,
      multisample: 0,
      clipBias: 0.0001,
      textureWidth: 1,
      textureHeight: 1,
    }));
    const target = floor.getRenderTarget();
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float'))
      target.texture.type = T.UnsignedByteType;
    floor.name = 'Reflejo de cubierta';
    floor.getReflectionCamera(camera).layers.set(0);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.006;
    floor.renderOrder = -5;
    const material = floor.material as T.ShaderMaterial;
    material.transparent = true;
    material.depthWrite = false;
    this.uniforms = material.uniforms;
    this.uniforms.uWear.value = this.wear;
    this.wet = new Wetness(map.w, map.h);
    this.film = new T.DataTexture(this.wet.pixels, this.wet.width, this.wet.height, T.RGFormat);
    this.film.minFilter = this.film.magFilter = T.LinearFilter;
    this.film.needsUpdate = true;
    this.uniforms.uWater.value = this.film;
    this.uniforms.uGrid.value.set(1 / map.w, 1 / map.h);
    scene.add(floor);
  }

  resize(w: number, h: number, quality = .75) {
    const scale = Math.min(quality, (quality < .75 ? 960 : 1440) / Math.max(w, h));
    this.surface.getRenderTarget().setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
  }

  update(w: GameScene, time: number, motion = true) {
    const boots = this.uniforms.uBoot.value as T.Vector4[];
    let active = 0;
    if (motion && w.ship.gravity) {
      const prints = w.player.boots?.prints;
      if (prints) for (let i=prints.length-1;i>=0 && active<boots.length;--i) {
        const mark = prints[i], age = w.t - mark.time;
        if (age>.6) break;
        if (mark.splash && age>=0) boots[active++].set(mark.x, mark.z, .08+age*1.48, (1-age/.6)*mark.wet);
      }
    }
    while (active < boots.length) boots[active++].w = 0;
    this.uniforms.uTime.value = time;
    if (w.ship.gravity) {
      for (const f of w.map.fixtures)
        if (f.leaking && !f.patched && f.frozenT <= w.t && Number(f.sprite?.frame.name) !== 3)
          this.wet.add(f.tx + 0.5, f.ty + 2, 1.05, 1, true);
      // Los mismos trazos que consulta la física. Incluye la predicción local del invitado.
      for (const trail of w.cleaning.wet) this.wet.add(trail.x / 16, trail.y / 16, .55, trail.t / 4);
      for (const d of w.dirt.list)
        if (d.type === 'agua') this.wet.add(d.x / 16, d.y / 16, Math.min(1.06, 0.22 + 0.5 * Math.sqrt(d.amount)), 1);
    }
    if (this.wet.finish()) this.film.needsUpdate = true;
  }

  dispose() {
    this.surface.removeFromParent();
    this.surface.geometry.dispose();
    this.surface.dispose();
    this.wear.dispose();
    this.film.dispose();
  }
}
