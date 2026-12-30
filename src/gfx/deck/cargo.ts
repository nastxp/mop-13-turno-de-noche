/** Caché de contenido público. Una entrada por recurso lógico, nunca partidas, pases ni peticiones de red del juego. */
let database: Promise<IDBDatabase | null> | undefined;
function openCache() {
  return database ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      const job = indexedDB.open('mop13-hangar', 1);
      job.onupgradeneeded = () => job.result.createObjectStore('assets');
      job.onblocked = job.onerror = () => resolve(null);
      job.onsuccess = () => {
        job.result.onversionchange = () => { job.result.close(); database = undefined; };
        resolve(job.result);
      };
    } catch { resolve(null); }
  });
}

export function deadline<T>(task: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tiempo de preparación agotado')), ms);
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

async function cached(key: string, url: string) {
  const db = await openCache();
  if (!db) return;
  return new Promise<ArrayBuffer | undefined>((resolve) => {
    const read = db.transaction('assets').objectStore('assets').get(key);
    read.onsuccess = () => resolve(read.result?.url === url ? read.result.data : undefined);
    read.onerror = () => resolve(undefined);
  });
}

/** Vite ya versiona los nombres. Si el navegador borra o deniega el almacén, queda la caché HTTP. */
export async function cargo<T>(name: string, url: string, decode: (bytes: ArrayBuffer) => Promise<T>) {
  const durable = /\/assets\/[^/]+-[\w-]{8,}\.(glb|ktx2)$/.test(url) && /^https?:/.test(location.protocol);
  if (durable) {
    const bytes = await deadline(cached(name, url), 250).catch(() => undefined);
    if (bytes instanceof ArrayBuffer) {
      try { return await decode(bytes); } catch { /* copia antigua o incompleta */ }
    }
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 45000);
  let data: ArrayBuffer;
  try {
    const response = await fetch(url, { signal: abort.signal });
    if (!response.ok) throw new Error('No se pudo cargar ' + name);
    data = await response.arrayBuffer();
  } finally { clearTimeout(timer); }
  // El transcodificador de KTX2 transfiere el búfer al trabajador.
  const result = await decode(durable && url.endsWith('.ktx2') ? data.slice(0) : data);
  if (durable) {
    void openCache().then((db) => {
      db?.transaction('assets', 'readwrite').objectStore('assets').put({ url, data }, name);
    }).catch(() => {});
  }
  return result;
}

/** Limita el pico de memoria al abrir todos los GLB. Entre dos paquetes se puede pintar el menú. */
const waiting: (() => void)[] = [];
let active = 0;
export async function unpack<T>(work: () => Promise<T>) {
  if (active >= 3) await new Promise<void>((resume) => waiting.push(resume));
  else active++;
  try { return await work(); }
  finally {
    const next = waiting.shift();
    if (next) setTimeout(next, 0);
    else active--;
  }
}
