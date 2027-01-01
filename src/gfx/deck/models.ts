import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { cargo, deadline, unpack } from './cargo';
import type { ShipStyle } from '../../data/fleet';

/** Modelos creados en Blender (art/blender). Cada archivo se descarga y prepara una sola vez. */
const urls = import.meta.glob('./models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const grainUrl = new URL('./models/grano.webp', import.meta.url).href;
const compressedUrl = new URL('./models/grano.ktx2', import.meta.url).href;
const fileOf = (name: string) => urls['./models/' + name + '.glb'];

/** Geometría de una pieza fija, con su versión lejana y su cristal si lo tiene. */
export interface Solid {
  opaque?: T.BufferGeometry;
  glass?: T.BufferGeometry;
  opaqueFar?: T.BufferGeometry;
  glassFar?: T.BufferGeometry;
}

// Los índices alternativos comparten vértices con el traje cosido. Se usan solo fuera de la vista directa.
export const silhouettes = new WeakMap<T.BufferGeometry, T.BufferAttribute>();

/** Personaje con esqueleto: prendas sueltas que comparten huesos y clips. */
export class Skinned {
  garments = new Map<string, T.BufferGeometry>();
  clips = new Map<string, T.AnimationClip>();
  private outfits = new Map<string, T.BufferGeometry>();

  constructor(
    readonly bones: T.Bone[],
    readonly inverses: T.Matrix4[],
    /** Padre del primer hueso: conserva su transformación al clonar. */
    readonly armature: T.Object3D,
  ) {}

  /** Funde las prendas en una sola malla. `only` deja las piezas que mueve un grupo de huesos. */
  outfit(names: string[], far: boolean, only?: RegExp) {
    const key = names.join() + far + (only?.source ?? '');
    let geo = this.outfits.get(key);
    if (!geo) {
      const armored = names[0] === 'cuerpo_eclipse';
      const parts = names.map(n => n === 'cuerpo_eclipse' ? 'cuerpo' : n)
        .map((n) => this.garments.get(n + (far ? '~' : '')) ?? this.garments.get(n)).filter((g) => !!g);
      if (!parts.length) return undefined;
      geo = merge(parts, only && new Set(this.bones.flatMap((b, i) => (only.test(b.name) ? [i] : []))));
      if (armored) eclipse(geo);
      if (!far && !only) {
        const low = names.map(n => n === 'cuerpo_eclipse' ? 'cuerpo' : n)
          .map(n => this.garments.get(n + '~') ?? this.garments.get(n)).filter(g => !!g);
        if (low.length === parts.length && low.every((g,i) => g.index && g.attributes.position === parts[i].attributes.position)) {
          const count = low.reduce((total,g) => total + g.index!.count, 0);
          if (count < geo.index!.count) {
            const indices = geo.attributes.position.count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
            let at = 0, offset = 0;
            for (const g of low) {
              const index = g.index!;
              for (let j = 0; j < index.count; j++) indices[at++] = offset + index.getX(j);
              offset += g.attributes.position.count;
            }
            silhouettes.set(geo, new T.BufferAttribute(indices, 1));
          }
        }
      }
      this.outfits.set(key, geo);
    }
    return geo;
  }
}

/** Corte reforzado de Eclipse. Remodela la copia ya cosida, conservando el esqueleto,
 * el agarre de los guantes, las suelas y el ajuste del gorro. No se dibuja un traje debajo. */
function eclipse(geo: T.BufferGeometry) {
  const pos = geo.getAttribute('position'), surface = geo.getAttribute('_surf');
  const normal = geo.getAttribute('normal'), n = new T.Vector3();
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), side = Math.abs(x);
    const shoulder = smooth(y, .76, .99) * (1 - smooth(y, 1.06, 1.16));
    const guards = smooth(y, .11, .26) * (1 - smooth(y, .51, .65));
    const visor = smooth(y, 1.15, 1.27) * (1 - smooth(y, 1.41, 1.51));
    const sleeve = smooth(side, .28, .36) * (1 - smooth(side, .45, .51));
    const width = 1 + .19 * shoulder + .11 * guards + .085 * visor + .036 * sleeve;
    const depth = 1 + .12 * shoulder + .17 * guards + .17 * sleeve + .055 * visor;
    pos.setXYZ(i, x * width, y, z * depth);
    n.fromBufferAttribute(normal, i);
    n.set(n.x / width, n.y, n.z / depth).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    const tag = Math.round(surface.getW(i) * 256);
    if ((tag >> 4) !== 1 || shoulder + guards + sleeve < .28) continue;
    surface.setX(i, .29);
    surface.setY(i, .69);
    surface.setW(i, (2 * 16 + (tag & 15)) / 256);
  }
}

const solids = new Map<string, Solid>();
const anchors = new Map<string, T.Vector3>();
const actors = new Map<string, Skinned>();
const pending = new Map<string, Promise<void>>();
const progress = new Map<string, number>();
let version = 0;

const common = ['traje', 'equipo', 'nave_comun', 'muebles', 'residuos'];
const fauna = ['rata', 'invasor', 'insecto', 'glorp', 'babosa', 'reina', 'robots'];

type Typed = Float32Array | Int16Array | Uint16Array | Int8Array | Uint8Array | Uint32Array;

/** Atributo contiguo, sin el relleno que introduce la cuantización. Las normales pasan a cuatro componentes. */
function plain(a: T.BufferAttribute | T.InterleavedBufferAttribute) {
  const inter = (a as T.InterleavedBufferAttribute).isInterleavedBufferAttribute
    ? (a as T.InterleavedBufferAttribute)
    : null;
  const src = (inter ? inter.data.array : a.array) as Typed;
  const stride = inter ? inter.data.stride : a.itemSize,
    offset = inter ? inter.offset : 0;
  const size = a.itemSize === 3 && !(src instanceof Float32Array) ? 4 : a.itemSize;
  if (!inter && size === a.itemSize) return new T.BufferAttribute(src, size, a.normalized);
  const out = new (src.constructor as Uint8ArrayConstructor)(a.count * size);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * size + c] = src[i * stride + offset + c];
  return new T.BufferAttribute(out, size, a.normalized);
}

function merge(parts: T.BufferGeometry[], only?: Set<number>) {
  const geo = new T.BufferGeometry();
  const total = parts.reduce((n, p) => n + p.getAttribute('position').count, 0);
  for (const name of ['position', 'normal', 'uv', 'color', '_surf', 'skinIndex', 'skinWeight']) {
    const list = parts.map((p) => plain(p.getAttribute(name) as T.BufferAttribute));
    const { array, itemSize, normalized } = list[0];
    const out = new (array.constructor as Uint8ArrayConstructor)(total * itemSize);
    let at = 0;
    for (const a of list) {
      out.set(a.array as Uint8Array, at);
      at += a.array.length;
    }
    geo.setAttribute(name, new T.BufferAttribute(out, itemSize, normalized));
  }
  const index: number[] = [];
  let base = 0;
  const bones = geo.getAttribute('skinIndex'),
    weights = geo.getAttribute('skinWeight');
  // El mismo vértice puede participar en decenas de triángulos. Calcular su peso una sola vez.
  const share = only && new Float32Array(total);
  if (only && share) {
    for (let v = 0; v < total; ++v)
      for (let c = 0; c < 4; c++) if (only.has(bones.getComponent(v, c))) share[v] += weights.getComponent(v, c);
  }
  for (const p of parts) {
    const src = p.index!;
    for (let i = 0; i < src.count; i += 3) {
      const a = src.getX(i) + base,
        b = src.getX(i + 1) + base,
        c = src.getX(i + 2) + base;
      if (!share || share[a] + share[b] + share[c] > 1.6) index.push(a, b, c);
    }
    base += p.getAttribute('position').count;
  }
  if (only) {
    // Recortar también los atributos. La vista de brazos no conserva otro cuerpo entero en la GPU.
    const remap = new Int32Array(total).fill(-1);
    let used = 0;
    for (let i = 0; i < index.length; i++) {
      const v = index[i];
      if (remap[v] < 0) remap[v] = used++;
      index[i] = remap[v];
    }
    for (const [name, attribute] of Object.entries(geo.attributes)) {
      const { array, itemSize, normalized } = attribute;
      const out = new (array.constructor as Uint8ArrayConstructor)(used * itemSize);
      for (let v = 0; v < total; ++v) {
        if (remap[v] < 0) continue;
        for (let c = 0; c < itemSize; ++c) out[remap[v] * itemSize + c] = array[v * itemSize + c];
      }
      geo.setAttribute(name, new T.BufferAttribute(out, itemSize, normalized));
    }
  }
  geo.setIndex(index);
  return geo;
}

/** Deshace la cuantización: los lotes instanciados necesitan coordenadas reales. */
function bake(mesh: T.Mesh, shared: Map<object, T.BufferGeometry>) {
  const src = mesh.geometry;
  const p = src.getAttribute('position');
  const geo = new T.BufferGeometry();
  // La versión lejana usa los mismos vértices: se comparten también en la GPU.
  let full = shared.get(p);
  if (!full) {
    full = new T.BufferGeometry();
    const pos = new Float32Array(p.count * 3);
    const v = new T.Vector3();
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
    full.setAttribute('position', new T.BufferAttribute(pos, 3));
    for (const name of ['normal', 'uv', 'color', '_surf'])
      full.setAttribute(name, plain(src.getAttribute(name) as T.BufferAttribute));
    // Acabado satinado en el reborde estrecho de cada mamparo. Distribuye el
    // reflejo del foco móvil entre varios píxeles. La textura del panel y el
    // cristal de la ventana conservan su propio material. Ambas distancias
    // comparten los atributos y el ajuste se hace una sola vez al cargar.
    const cap = mesh.name.startsWith('tapa_');
    const wall = mesh.name.startsWith('muro_');
    if (cap || wall) {
      const surface = full.getAttribute('_surf');
      for (let i = 0; i < p.count; i++) {
        const height = pos[i * 3 + 1];
        const rim = cap ? height < 0 || Math.abs(pos[i * 3 + 2]) > .41 : height > 1.53;
        if (rim) surface.setX(i, Math.max(.72, surface.getX(i)));
      }
    }
    full.computeBoundingSphere();
    shared.set(p, full);
  }
  for (const name in full.attributes) geo.setAttribute(name, full.attributes[name]);
  geo.setIndex(src.index);
  geo.boundingSphere = full.boundingSphere;
  return geo;
}

let workers: boolean | undefined;
async function loadFile(name: string) {
  if (workers === undefined) {
    workers = false;
    try {
      MeshoptDecoder.useWorkers(navigator.hardwareConcurrency >= 6 ? 2 : 1);
      workers = true;
    } catch { /* navegadores sin Worker o con políticas restrictivas */ }
  }
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const url = fileOf(name);
  if (!url) throw new Error('Falta el modelo ' + name);
  const gltf = await cargo(name, url, async (bytes) => {
    progress.set(name, 0.6);
    if (workers) {
      try { return await deadline(loader.parseAsync(bytes, ''), 6500); }
      catch {
        workers = false;
        try { MeshoptDecoder.useWorkers(0); } catch { /* ya está cerrado */ }
      }
    }
    return loader.parseAsync(bytes, '');
  });
  gltf.scene.updateMatrixWorld(true);
  const shared = new Map<object, T.BufferGeometry>();
  gltf.scene.traverse((o) => {
    // El cargador numera los nombres repetidos de Blender ("invasor.001").
    const id = o.name.replace(/001(?=~?$)/, '');
    const mesh = o as T.SkinnedMesh;
    if (mesh.isSkinnedMesh) {
      const key = name === 'equipo' ? id.replace('~', '') : name;
      let rig = actors.get(key);
      if (!rig) {
        const { bones, boneInverses } = mesh.skeleton;
        // Las dos fregonas repiten nombres de hueso y el cargador numera los segundos.
        if (name === 'equipo') for (const b of bones) b.name = b.name.replace(/_\d$/, '');
        rig = new Skinned(bones, boneInverses, bones[0].parent!);
        for (const clip of gltf.animations) rig.clips.set(clip.name.split('|').pop()!, clip);
        actors.set(key, rig);
      }
      rig.garments.set(id, mesh.geometry);
    } else if ((o as T.Mesh).isMesh) {
      const far = id.endsWith('~');
      const full = far ? id.slice(0, -1) : id;
      const base = full.replace(/_vidrio$/, '');
      const entry = solids.get(base) ?? {};
      entry[full === base ? (far ? 'opaqueFar' : 'opaque') : far ? 'glassFar' : 'glass'] = bake(o as T.Mesh, shared);
      solids.set(base, entry);
    } else if (/_agarre_[LR]$/.test(id)) {
      anchors.set(id, o.getWorldPosition(new T.Vector3()));
    }
  });
  progress.set(name, 1);
  version++;
}

function request(name: string): Promise<void> {
  let job = pending.get(name);
  if (!job) {
    progress.set(name, 0);
    job = unpack(() => loadFile(name)).catch((error) => {
      pending.delete(name);
      throw error;
    });
    pending.set(name, job);
  }
  return job;
}

const manifests = new Map<ShipStyle, string[]>();
function forShip(ship: ShipStyle) {
  let list = manifests.get(ship);
  if (!list) {
    list = ['nave_' + ship, ...common, ...fauna];
    manifests.set(ship, list);
  }
  return list;
}

export const library = {
  preview(subject: string) {
    return request(subject);
  },
  /** Descarga anticipada desde la portada. Un fallo se reintenta al empezar el turno. */
  prefetch(ship: ShipStyle, renderer?: T.WebGLRenderer) {
    for (const name of forShip(ship)) request(name).catch(() => {});
    if (renderer) grain(renderer).catch(() => {});
  },
  async ready(ship: ShipStyle) {
    await Promise.all([...forShip(ship).map(request), grain()]);
  },
  isReady: (ship: ShipStyle) => forShip(ship).every((n) => progress.get(n) === 1) && grainReady,
  progress(ship: ShipStyle) {
    const names = forShip(ship);
    return names.reduce((n, name) => n + (progress.get(name) ?? 0), Number(grainReady)) / (names.length + 1);
  },
  get version() {
    return version;
  },
  solid: (name: string) => solids.get(name),
  anchor: (name: string) => anchors.get(name),
  actor: (name: string) => actors.get(name),
};

// ─────────────────────────── material ───────────────────────────

let grainJob: Promise<void> | null = null;
let grainReady = false;
let compressed: T.CompressedArrayTexture | undefined;
let grainPixels: Uint8Array<ArrayBuffer> | null = null;
const SIZE = 512,
  LAYERS = 8;

/** Ocho capas con pirámide de mipmaps. Una textura por contexto, sin crear un segundo lienzo WebGL. */
async function transcode(renderer: T.WebGLRenderer) {
  const loader = new KTX2Loader().setWorkerLimit(1).detectSupport(renderer);
  try {
    const texture = await deadline(cargo('grano', compressedUrl, bytes =>
      new Promise<T.CompressedTexture>((resolve, reject) => loader.parse(bytes, resolve, reject))), 8000);
    if (!(texture instanceof T.CompressedArrayTexture) || texture.image.width !== SIZE ||
        texture.image.height !== SIZE || texture.image.depth !== LAYERS || texture.mipmaps.length !== 10 ||
        Number(texture.format) === T.RGBAFormat) throw new Error('Formato de textura no acelerado');
    compressed = texture;
  } finally { loader.dispose(); }
}

function grain(renderer?: T.WebGLRenderer) {
  const accelerated = renderer && ['WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_s3tc',
    'WEBGL_compressed_texture_astc', 'EXT_texture_compression_bptc'].some(ext => renderer.extensions.has(ext));
  return grainJob ??= (renderer && accelerated ? transcode(renderer).catch(webp) : webp()).then(() => {
    grainReady = true;
    version++;
  }).catch(error => { grainJob = null; throw error; });
}

async function webp() {
  const image = new Image();
  await deadline(new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('No se pudo cargar el grano de los materiales'));
    image.src = grainUrl;
  }), 15000);
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE * LAYERS;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('Memoria insuficiente para las texturas');
  g.drawImage(image, 0, 0);
  grainPixels = new Uint8Array(g.getImageData(0, 0, SIZE, SIZE * LAYERS).data.buffer as ArrayBuffer);
  c.width = c.height = 0;
}

/** Zonas recoloreables. Los números coinciden con PAINT en art/blender/kit.py. */
export const Paint = { Uniform: 1, Accent: 2, Skin: 3, Hair: 4, Hat: 5, Light: 6, Helmet: 7, Edge: 8, Stripe: 9 } as const;
export type Palette = Partial<Record<number, number>>;

const vertexHead = /* glsl */ `
attribute vec4 _surf;
attribute vec4 color;
#ifdef USE_INSTANCING
attribute vec3 aSecond;
#endif
uniform vec3 uPaint[10];
varying vec4 vTone;
varying vec3 vSurf;
varying vec2 vGrainUv;
flat varying int vLayer;
`;
const vertexBody = /* glsl */ `
int tag = int(_surf.w * 256.0 + 0.5);
int zone = tag / 16;
vLayer = tag - zone * 16;
vec3 paint = zone == 0 ? vec3(1.0) : uPaint[zone];
#ifdef USE_INSTANCING_COLOR
if (zone == 1) paint = instanceColor.rgb;
if (zone == 2 || zone == 6) paint = aSecond;
#endif
vTone = vec4(color.rgb * mix(vec3(1.0), paint, _surf.z), color.a);
vSurf = _surf.xyz;
vGrainUv = (uv - 0.5) * 32.0;
`;
const fragmentHead = /* glsl */ `
varying vec4 vTone;
varying vec3 vSurf;
varying vec2 vGrainUv;
flat varying int vLayer;
uniform mediump sampler2DArray uGrain;
uniform float uGlow;
uniform vec3 uRim;
uniform vec3 uHaze;
uniform vec4 uShafts[3];
vec3 grainTexel;
// Integral exacta de densidad parabólica en un elipsoide, recortada entre el
// ojo y la superficie visible. El alto y la caída siguen la luminaria real.
float shaft(vec3 start, vec3 ray, float reach, vec4 source) {
  vec3 p = (start - source.xyz) * vec3(1.47, .71, 1.03);
  float b = dot(p, ray);
  float h2 = 1.0 - dot(p, p) + b * b;
  if (h2 <= 0. || source.w <= 0.) return 0.;
  float h = sqrt(h2);
  float a = max(b, -h);
  float c = min(b + reach, h);
  if (a >= c) return 0.;
  return source.w * (c - a) * (h2 - (c*c + c*a + a*a) / 3.);
}
mat3 grainFrame(vec3 eye, vec3 n, vec2 st) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye);
  vec2 st0 = dFdx(st), st1 = dFdy(st);
  vec3 q1p = cross(q1, n), q0p = cross(n, q0);
  vec3 t = q1p * st0.x + q0p * st1.x;
  vec3 b = q1p * st0.y + q0p * st1.y;
  float det = max(dot(t, t), dot(b, b));
  float s = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(t * s, b * s, n);
}
`;

// Patrón de filtrado constante para superficies duras. El giro por píxel de pantalla
// del filtro PCF hace centellear los bordes metálicos finos al desplazar la cámara.
const shadowFilter = T.ShaderChunk.shadowmap_pars_fragment.replace(
  /interleavedGradientNoise\( gl_FragCoord\.xy \)/g, '0.381966',
);

// Luces con un radio físico mínimo, para que el punto móvil no queme el metal al rozarlo.
const areaLight = T.ShaderChunk.lights_pars_begin.replace(
  'max( pow( lightDistance, decayExponent ), 0.01 )',
  '( pow( lightDistance, decayExponent ) + 0.16 )',
);

export class Finish {
  grain: T.DataArrayTexture | T.CompressedArrayTexture;
  private sampler: { value: T.Texture };
  private cache = new Map<string, T.MeshStandardMaterial>();
  private seen = -1;
  readonly rim = new T.Color(0x000000);
  readonly haze = new T.Color(0);
  readonly shafts = Array.from({ length: 3 }, () => new T.Vector4(0, 0, 0, 0));

  constructor() {
    this.grain = new T.DataArrayTexture(new Uint8Array(4 * LAYERS).fill(128), 1, 1, LAYERS);
    this.grain.wrapS = this.grain.wrapT = T.RepeatWrapping;
    this.sampler = { value: this.grain };
    this.refresh();
  }

  /** Devuelve true cuando llega un modelo o el grano y hay que volver a dibujar. */
  refresh() {
    if (this.seen === version) return false;
    if (compressed && this.grain.image.width === 1) {
      this.grain.dispose();
      this.grain = compressed.clone();
      this.grain.wrapS = this.grain.wrapT = T.RepeatWrapping;
      this.grain.minFilter = T.LinearMipmapLinearFilter;
      this.grain.magFilter = T.LinearFilter;
      this.grain.anisotropy = 8;
      this.grain.needsUpdate = true;
      this.sampler.value = this.grain;
    } else if (grainPixels && this.grain.image.width === 1 && this.grain instanceof T.DataArrayTexture) {
      this.grain.dispose();
      this.grain.image = { data: grainPixels, width: SIZE, height: SIZE, depth: LAYERS };
      this.grain.minFilter = T.LinearMipmapLinearFilter;
      this.grain.magFilter = T.LinearFilter;
      this.grain.generateMipmaps = true;
      this.grain.anisotropy = 8;
      this.grain.needsUpdate = true;
    }
    this.seen = version;
    return true;
  }

  /** Un material por paleta. Todos comparten el mismo programa de GPU. */
  material(palette: Palette = {}, glass = false, open = false) {
    const key = `${glass}${open}${JSON.stringify(palette)}`;
    let m = this.cache.get(key);
    if (m) return m;
    const paint = Array.from({ length: 10 }, (_, i) => new T.Color(palette[i] ?? 0xffffff));
    m = new T.MeshStandardMaterial({ roughness: 1, metalness: 1 });
    // Mangas cortadas: se ve su interior en lugar de un hueco.
    if (open) m.side = T.DoubleSide;
    if (glass) {
      m.transparent = true;
      m.depthWrite = false;
      m.envMapIntensity = 1.5;
    }
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uPaint = { value: paint };
      shader.uniforms.uGrain = this.sampler;
      shader.uniforms.uGlow = { value: 2.6 };
      shader.uniforms.uRim = { value: this.rim };
      shader.uniforms.uHaze = { value: this.haze };
      shader.uniforms.uShafts = { value: this.shafts };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + vertexHead)
        .replace('#include <color_vertex>', '#include <color_vertex>\n' + vertexBody);
      let f = shader.fragmentShader
        .replace('#include <shadowmap_pars_fragment>', shadowFilter)
        .replace('#include <lights_pars_begin>', areaLight)
        .replace('#include <common>', '#include <common>\n' + fragmentHead)
        .replace(
          '#include <color_fragment>',
          `grainTexel = vLayer == 0 ? vec3(0.5, 0.5, 1.0) : texture(uGrain, vec3(vGrainUv, float(vLayer))).rgb;
          diffuseColor.rgb = vTone.rgb * mix(1.0, grainTexel.b * 1.16, 0.85);
          // La lámina de la visera conserva reflejos de color aun en las zonas oscuras.
          if (vLayer == 0 && vSurf.x < .12 && vSurf.y > .82)
            diffuseColor.rgb = max(diffuseColor.rgb, vec3(.022, .059, .095));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp(vSurf.x + (0.86 - grainTexel.b) * 0.34, 0.045, 1.0);',
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
        .replace(
          '#include <normal_fragment_maps>',
          `if (vLayer != 0) {
            vec3 bump = vec3((grainTexel.rg * 2.0 - 1.0) * vec2(0.85, 0.85), 1.0);
            normal = normalize(grainFrame(-vViewPosition, normal, vGrainUv) * bump);
          }
          // Filtrar los brillos subpíxel en biseles y microrrelieve.
          vec3 gx = dFdx(normal), gy = dFdy(normal);
          float variance = min(.085, .16 * (dot(gx, gx) + dot(gy, gy)));
          roughnessFactor = min(1., sqrt(roughnessFactor * roughnessFactor + variance));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `totalEmissiveRadiance += vTone.rgb * vTone.a * uGlow;
          totalEmissiveRadiance += uRim * vTone.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);`,
        );
      if (glass)
        f = f.replace(
          '#include <opaque_fragment>',
          `float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.4);
          diffuseColor.a = clamp(0.07 + 0.42 * edge + dot(totalSpecular, vec3(0.32)), 0.0, 0.92);
          #include <opaque_fragment>`,
        );
      else f = f.replace(
        '#include <opaque_fragment>',
        `if (uShafts[0].w + uShafts[1].w + uShafts[2].w > 0. && cameraPosition.y > 0.) {
          vec3 delta = -vViewPosition * mat3(viewMatrix);
          vec3 path = delta * vec3(1.47, .71, 1.03);
          float extent = max(length(path), .001);
          vec3 ray = path / extent;
          float cloud = 0.;
          for (int i = 0; i < 3; i++) cloud += shaft(cameraPosition, ray, extent, uShafts[i]);
          float distanceToEye = length(delta);
          cloud *= (distanceToEye / extent) * smoothstep(.5, 1.8, distanceToEye);
          outgoingLight = mix(outgoingLight, uHaze, 1. - exp(-cloud));
        }
        #include <opaque_fragment>`,
      );
      shader.fragmentShader = f;
    };
    m.customProgramCacheKey = () => (glass ? 'mop-vidrio' : 'mop');
    this.cache.set(key, m);
    return m;
  }

  dispose() {
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
    this.grain.dispose();
  }
}
