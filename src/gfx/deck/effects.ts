import * as T from 'three';
import type { EmoteId } from '../../types';
import { EMOTES } from '../sprites';

/** Figuras del sombreador de partículas. */
export const Mote = { Glow: 0, Smoke: 1, Flame: 2, Streak: 3, Chip: 4, Emote: 5, Bubble: 6, Star: 7 } as const;
type Kind = (typeof Mote)[keyof typeof Mote];

const vertexShader = /* glsl */ `
attribute vec3 iPos;
attribute vec4 iShape;
attribute vec4 iTone;
attribute vec2 iMode;
varying vec2 vUv;
varying vec4 vTone;
flat varying int vKind;
varying float vFrame;
varying float vSeed;
varying float vAdd;
void main() {
  vKind = int(iMode.x + 0.5);
  vFrame = iShape.w;
  vSeed = fract(iPos.x * 3.71 + iPos.z * 5.13);
  vAdd = iMode.y;
  vTone = iTone;
  vUv = position.xy + 0.5;
  vec2 p = position.xy;
  float c = cos(iShape.z), s = sin(iShape.z);
  vec4 eye;
  if (vKind == 2) {
    // La llama se levanta del suelo y gira solo en horizontal hacia la cámara.
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), 0.42));
    eye = viewMatrix * vec4(iPos + right * p.x * iShape.x + up * (p.y + 0.5) * iShape.y, 1.0);
  } else {
    eye = viewMatrix * vec4(iPos, 1.0);
    eye.xy += mat2(c, s, -s, c) * (p * iShape.xy);
  }
  gl_Position = projectionMatrix * eye;
}`;

const fragmentShader = /* glsl */ `
uniform float uTime;
uniform sampler2D uEmotes;
varying vec2 vUv;
varying vec4 vTone;
flat varying int vKind;
varying float vFrame;
varying float vSeed;
varying float vAdd;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  vec3 rgb = vTone.rgb;
  float a = vTone.a;
  if (vKind == 0) {
    float f = max(0.0, 1.0 - r);
    a *= f * f;
  } else if (vKind == 1) {
    float n = fbm(vUv * 3.0 + vSeed * 40.0 + vec2(0.0, -uTime * 0.3));
    a *= smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9);
    rgb *= 0.72 + 0.5 * n;
  } else if (vKind == 2) {
    vec2 p = vec2(q.x, vUv.y);
    float n = fbm(vec2(p.x * 2.1 + vSeed * 30.0, p.y * 2.4 - uTime * 2.3));
    float sway = (noise(vec2(vSeed * 30.0, p.y * 1.6 - uTime * 1.7)) - 0.5) * 0.7 * p.y;
    float width = mix(0.72, 0.05, pow(p.y, 0.72)) * (0.72 + 0.66 * n);
    float body = smoothstep(width, width * 0.35, abs(p.x + sway)) * smoothstep(0.0, 0.26, p.y);
    body *= smoothstep(1.0, 0.55, p.y + (n - 0.5) * 0.6);
    float heat = body * (1.25 - p.y) * (0.6 + n);
    rgb = mix(vec3(0.62, 0.05, 0.01), vec3(1.0, 0.34, 0.03), smoothstep(0.12, 0.55, heat));
    rgb = mix(rgb, vec3(1.0, 0.8, 0.32), smoothstep(0.72, 1.3, heat));
    a *= body;
  } else if (vKind == 3) {
    a *= smoothstep(1.0, 0.0, abs(q.x)) * smoothstep(1.0, 0.2, abs(q.y));
    rgb = mix(rgb, vec3(1.0), 0.55 * smoothstep(0.5, 0.0, abs(q.x)));
  } else if (vKind == 4) {
    a *= step(max(abs(q.x), abs(q.y)), 0.92);
    rgb *= 0.78 + 0.3 * vUv.y;
  } else if (vKind == 5) {
    vec4 t = texture2D(uEmotes, vec2((vFrame + vUv.x) / 12.0, vUv.y));
    rgb = t.rgb;
    a *= t.a;
  } else if (vKind == 6) {
    float shell = smoothstep(1.0, 0.94, r);
    float edge = smoothstep(0.55, 1.0, r);
    float glint = smoothstep(0.3, 0.0, length(q - vec2(-0.38, 0.42)));
    a *= shell * (0.28 + 0.6 * edge + glint);
    rgb = mix(rgb, vec3(1.0), glint + 0.35 * edge);
  } else {
    float cross = max(0.0, 1.0 - abs(q.x) * 9.0 * (0.3 + r)) + max(0.0, 1.0 - abs(q.y) * 9.0 * (0.3 + r));
    a *= clamp(cross * (1.0 - r) + pow(max(0.0, 1.0 - r * 2.2), 2.0) * 1.5, 0.0, 1.0);
    rgb = mix(rgb, vec3(1.0), 0.5);
  }
  if (a < 0.004) discard;
  // Alfa premultiplicado: la misma pasada admite humo opaco y luz aditiva.
  gl_FragColor = vec4(rgb * a, a * (1.0 - vAdd));
}`;

/** Bocadillos nítidos a cualquier distancia. Conservan el orden de la hoja de la simulación. */
function emotes() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S * EMOTES.length;
  c.height = S;
  const g = c.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round';
  const ring: Partial<Record<EmoteId, string>> = {
    alert: '#ff5a48', anger: '#ff4d3a', fear: '#a97bff', heart: '#ff7ab4', disgust: '#a5e04e', sweat: '#6fd6ff',
    zzz: '#7fb3ff', question: '#6fd6ff', dizzy: '#ffc83f', sparkle: '#ffd866', note: '#8ff0c4', dots: '#b9c8d2',
  };
  EMOTES.forEach((id, i) => {
    g.save();
    g.translate(i * S + S / 2, 0);
    const tone = ring[id] ?? '#ffffff';
    const bubble = () => {
      g.beginPath();
      g.moveTo(-10, 100);
      g.lineTo(0, 118);
      g.lineTo(10, 100);
      g.roundRect(-52, 8, 104, 93, 30);
    };
    g.fillStyle = '#0c1720ee';
    bubble();
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = tone;
    g.beginPath();
    g.roundRect(-50, 10, 100, 89, 28);
    g.stroke();
    g.fillStyle = g.strokeStyle = tone;
    g.lineWidth = 9;
    const line = (...p: number[]) => {
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]);
      g.stroke();
    };
    const dot = (x: number, y: number, r: number) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    const text = (s: string, size: number, x: number, y: number) => {
      g.font = `bold ${size}px "Chakra Petch",sans-serif`;
      g.textAlign = 'center';
      g.fillText(s, x, y);
    };
    if (id === 'alert') text('!', 88, 0, 85);
    else if (id === 'question') text('?', 80, 0, 82);
    else if (id === 'anger')
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.beginPath();
        g.arc(a * 32, 54 + b * 32, 20, a > 0 ? (b > 0 ? Math.PI : Math.PI / 2) : b > 0 ? -Math.PI / 2 : 0, a > 0 ? (b > 0 ? 1.5 * Math.PI : Math.PI) : b > 0 ? 0 : Math.PI / 2);
        g.stroke();
      }
    else if (id === 'sweat') {
      g.beginPath();
      g.moveTo(0, 22);
      g.bezierCurveTo(12, 44, 26, 56, 26, 68);
      g.arc(0, 68, 26, 0, Math.PI);
      g.bezierCurveTo(-26, 56, -12, 44, 0, 22);
      g.fill();
      g.fillStyle = '#ffffffcc';
      dot(-9, 70, 6);
    } else if (id === 'disgust') {
      dot(0, 54, 32);
      g.fillStyle = g.strokeStyle = '#17240c';
      g.lineWidth = 6;
      line(-18, 40, -7, 47, -18, 52);
      line(18, 40, 7, 47, 18, 52);
      line(-18, 70, -9, 64, 0, 70, 9, 64, 18, 70);
    } else if (id === 'heart') {
      g.beginPath();
      g.moveTo(0, 88);
      g.bezierCurveTo(-54, 50, -32, 14, 0, 38);
      g.bezierCurveTo(32, 14, 54, 50, 0, 88);
      g.fill();
    } else if (id === 'zzz') {
      line(-30, 48, -4, 48, -30, 78, -4, 78);
      g.lineWidth = 7;
      line(8, 24, 28, 24, 8, 46, 28, 46);
    } else if (id === 'note') {
      dot(-14, 74, 12);
      dot(20, 68, 12);
      line(-5, 74, -5, 32, 29, 25, 29, 68);
    } else if (id === 'fear') {
      dot(0, 52, 32);
      g.fillStyle = '#140d24';
      dot(-12, 46, 8);
      dot(12, 46, 8);
      g.beginPath();
      g.ellipse(0, 70, 8, 11, 0, 0, 7);
      g.fill();
    } else if (id === 'dizzy') {
      g.beginPath();
      for (let a = 0; a < 15; a += 0.2) g.lineTo(Math.cos(a) * a * 2.1, 54 + Math.sin(a) * a * 2.1);
      g.lineWidth = 7;
      g.stroke();
    } else if (id === 'sparkle')
      for (const [x, y, r] of [[-6, 56, 32], [26, 28, 14]]) {
        g.beginPath();
        for (let k = 0; k < 8; k++) g.lineTo(x + Math.cos((k * Math.PI) / 4) * (k % 2 ? r * 0.27 : r), y + Math.sin((k * Math.PI) / 4) * (k % 2 ? r * 0.27 : r));
        g.fill();
      }
    else for (const x of [-26, 0, 26]) dot(x, 56, 9);
    g.restore();
  });
  const t = new T.CanvasTexture(c);
  // El sombreador escribe directamente en el lienzo: los colores ya están en sRGB.
  t.colorSpace = T.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Humo, chispas, fuego y bocadillos en una sola llamada de dibujo. */
export class Motes {
  private geo = new T.InstancedBufferGeometry();
  private max = 1024;
  private data = {
    iPos: new T.InstancedBufferAttribute(new Float32Array(this.max * 3), 3),
    iShape: new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4),
    iTone: new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4),
    iMode: new T.InstancedBufferAttribute(new Float32Array(this.max * 2), 2),
  };
  private n = 0;
  private atlas = emotes();
  private material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uTime: { value: 0 }, uEmotes: { value: this.atlas } },
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  });
  private mesh: T.Mesh;

  constructor(scene: T.Scene) {
    const quad = new T.PlaneGeometry();
    this.geo.setIndex(quad.index);
    this.geo.setAttribute('position', quad.getAttribute('position'));
    for (const [name, a] of Object.entries(this.data)) {
      a.setUsage(T.DynamicDrawUsage);
      this.geo.setAttribute(name, a);
    }
    this.mesh = new T.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.layers.set(1);
    scene.add(this.mesh);
  }

  begin() {
    this.n = 0;
  }

  add(
    kind: Kind,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: number,
    alpha: number,
    additive = 0,
    rotation = 0,
    frame = 0,
  ) {
    if (this.n >= this.max || alpha < 0.01) return;
    const i = this.n++;
    const { iPos, iShape, iTone, iMode } = this.data;
    iPos.setXYZ(i, x, y, z);
    iShape.setXYZW(i, w, h, rotation, frame);
    iTone.setXYZW(i, ((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, alpha);
    iMode.setXY(i, kind, additive);
  }

  finish(time: number) {
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.material.uniforms.uTime.value = time;
    for (const a of Object.values(this.data)) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose() {
    this.geo.dispose();
    this.material.dispose();
    this.atlas.dispose();
  }
}
