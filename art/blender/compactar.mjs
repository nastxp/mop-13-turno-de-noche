// Compacta los GLB de Blender para el juego: cuantiza, reordena para la caché de vértices y comprime con meshopt.
// Uso: node art/blender/compactar.mjs   (necesita @gltf-transform/core, functions, extensions y meshoptimizer)
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, reorder, resample, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const from = join(root, 'glb'), to = join(root, '../../src/gfx/deck/models');
mkdirSync(to, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

async function pack(name) {
  const doc = await io.read(join(from, name + '.glb'));
  await doc.transform(dedup(), weld());
  await doc.transform(
    resample({ tolerance: 2e-4 }),
    prune({ keepAttributes: true, keepLeaves: true }),
    reorder({ encoder: MeshoptEncoder }),
    // Los personajes conservan la posición en coma flotante: varias prendas comparten un mismo esqueleto.
    quantize({ pattern: doc.getRoot().listSkins().length ? /^(?!POSITION)/ : /.*/, quantizePosition: 14, quantizeNormal: 9, quantizeTexcoord: 14, quantizeColor: 8, quantizeWeight: 8, quantizeGeneric: 12 }),
  );
  distant(doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = join(to, name + '.glb');
  await io.write(file, doc);
  const tris = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  console.log(name.padEnd(14), String(Math.round(tris)).padStart(8), 'triángulos', String(Math.round(statSync(file).size / 1024)).padStart(6), 'KB');
}

/** Versión lejana `nombre~`: otra lista de triángulos sobre los mismos vértices, casi sin coste de descarga. */
function distant(doc) {
  const buffer = doc.getRoot().listBuffers()[0];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const copy = doc.createMesh(mesh.getName() + '~');
    const scale = node.getWorldScale()[0];
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), col = p.getAttribute('COLOR_0');
      const n = pos.getCount(), P = new Float32Array(n * 3), A = new Float32Array(n * 6), e = [];
      for (let i = 0; i < n; i++) {
        P.set(pos.getElement(i, e).slice(0, 3).map((v) => v * scale), i * 3);
        A.set(nor.getElement(i, e).slice(0, 3), i * 6);
        A.set(col.getElement(i, e).slice(0, 3), i * 6 + 3);
      }
      const src = new Uint32Array(p.getIndices().getArray());
      const target = Math.floor((src.length * 0.22) / 3) * 3;
      const [out] = MeshoptSimplifier.simplifyWithAttributes(src, P, 3, A, 6, [0.35, 0.35, 0.35, 0.25, 0.25, 0.25], null, target, 0.007, ['ErrorAbsolute']);
      const index = doc.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(n > 65535 ? new Uint32Array(out) : new Uint16Array(out));
      const q = doc.createPrimitive().setMaterial(p.getMaterial()).setIndices(index);
      for (const s of p.listSemantics()) q.setAttribute(s, p.getAttribute(s));
      copy.addPrimitive(q);
    }
    const twin = doc.createNode(node.getName() + '~').setMesh(copy).setSkin(node.getSkin())
      .setTranslation(node.getTranslation()).setRotation(node.getRotation()).setScale(node.getScale());
    const parent = node.getParentNode();
    if (parent) parent.addChild(twin); else doc.getRoot().getDefaultScene().addChild(twin);
  }
}

// Se permite reconstruir familias sueltas sin eliminar los demás modelos publicados.
for (const f of readdirSync(from).filter((f) => f.endsWith('.glb'))) {
  const name = f.slice(0, -4);
  if (process.argv.length <= 2 || process.argv.slice(2).includes(name)) await pack(name);
}
