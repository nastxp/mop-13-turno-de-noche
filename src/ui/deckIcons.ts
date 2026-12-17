// Pictogramas vectoriales del instrumental. El valor procedente de la red solo selecciona una clave.
const marks: Record<string, string> = {
  fregona: 'M35 6L20 30M29 9l8 5M13 25l14 9-5 8-17-10 5-7zM11 30l-3 5m8-3-4 6m8-4-3 6',
  espuma: 'M15 17h17l2 5v17H13V22zM20 17v-6h10v6M25 11V7h11l3 5M20 29h7m-3-3v7M14 23h18M14 35h18M17 8Q6 10 8 26',
  aspiradora: 'M8 36v-9l4-7h19v16H8zm18-16V8h11v21l-6 2M38 29v11m-5 0h10M14 26h11M16 33a4 4 0 1 0 .1 0',
  desinfectante: 'M17 8h20v7H24v4l7 6v14H12V25l6-6zM28 17l5 5M21 27v8m-4-4h8M6 11h6M8 6l4 2',
  crio: 'M24 4v40M7 14l34 20M7 34l34-20M18 8l6 6 6-6M18 40l6-6 6 6M8 22l8-2-2-8m20 0-2 8 8 2M8 26l8 2-2 8m20 0-2-8 8-2',
  trampa: 'M6 20l5 7 6-8 7 9 7-9 6 8 5-7-5 16H11zM8 14l8-6h16l8 6M22 10v10',
  robot: 'M6 23l7-7h22l7 7v9l-7 6H13l-7-6zM7 26h34M16 31h5m5 0h5M24 16V9h7',
  fire: 'M20 5c1 10-12 13-11 24a15 15 0 0 0 30 0c0-6-4-12-7-14l-2 8C31 15 26 9 20 5zM22 26q-8 9 1 14 9-4-1-14z',
  breach: 'M6 9h15l-5 12 11 4-6 14H6zM29 9h13v30H29l6-16-11-4z',
  panel: 'M6 9h36v29H6zM13 18h10m-10 6h7m10-6h4m-21 7v6h21',
  gravity: 'M24 4v28m-8-8 8 8 8-8M6 29v9h36v-9',
  pipe: 'M5 8h19v10H5zM24 10q16 0 16 15v15H28V25q0-5-4-5M25 30h18',
  toilet: 'M8 22h33q-1 12-11 12v6H16v-7q-8-1-8-11zm0 0V7h10v15m1-5h19',
  criatura: 'M24 7 10 14l-3 16 11 10 6-8 6 8 11-10-3-16zM12 19l7 5m17-5-7 5M15 10l-5-6m23 6 5-6',
  rata: 'M5 33l10-15h14l13 13-7 5H17zM17 19Q9 5 5 16l5 10m12-8q0-12 9-6l-1 7m-3 7 3 1',
  insecto: 'M24 10q-12 2-9 18t9 11q9 0 9-16T24 10zm0 6v20M14 20l-8-7m8 13-9 3m11 1-7 9M34 20l8-7m-8 13 9 3m-11 1 7 9',
  reactor: 'M24 4l17 10v20L24 44 7 34V14zM24 15l8 5v8l-8 5-8-5v-8z',
  rescue: 'M18 6h12v12h12v12H30v12H18V30H6V18h12z',
  corpse: 'M10 26V15l9-8h10l9 8v11l-7 4v9H17v-9zm5-7 5 3m13-3-5 3M22 36v4m5-4v4',
  inspector: 'M16 10H9v31h28V10h-7M17 6h14v9H17zM16 27l5 5 10-11',
  power: 'M27 5 9 26h13l-3 17 20-25H26z',
  bin: 'M9 13h30M13 13l2 27h18l2-27M19 11V6h10v5M21 21v11m6-11v11',
  virus: 'M24 12a12 12 0 1 0 .1 0M24 5v7m0 24v7M4 24h8m24 0h8M10 10l6 6m16 16 6 6M10 38l6-6m16-16 6-6M19 23h1m8 4h1',
  task: 'M6 24l12 12 24-25',
  coin: 'M24 5a19 19 0 1 0 .1 0M30 17a9 9 0 1 0 0 14',
  shield: 'M24 5 8 11v12q1 10 16 19 15-9 16-19V11zM16 23l6 6 11-12',
  secret: 'M24 5 42 23 24 42 6 23zM24 16v9m0 6v1',
  cloro: 'M7 16h34v22H7zM24 16V7h6M14 23v6m20-6v6M18 33h12',
  alarm: 'M24 5 44 40H4zM24 18v10m0 5v1',
  egg: 'M24 6c-7 0-15 17-15 23a15 13 0 0 0 30 0C39 23 31 6 24 6zM11 28l7-6 6 5 9-7',
  dark: 'M30 5a19 19 0 1 0 13 26Q19 35 30 5z',
  party: 'M11 34l7-24 21-4v23m-23-8 22-4M7 30a5 5 0 1 0 .1 0m26-6a5 5 0 1 0 .1 0',
  art: 'M5 8h38v32H5zM6 34l11-12 8 8 6-6 11 10M32 15v2',
};
const alias: Record<string, string> = {
  superfregona: 'fregona',
  moho: 'virus',
  boss: 'criatura',
  creature: 'criatura',
  invasor: 'criatura',
  storm: 'power',
};
const cache = new Map<string, string>();
function url(id: string) {
  if (cache.has(id)) return cache.get(id)!;
  const path = marks[alias[id] || id] || marks.alarm;
  const tone = ['fire', 'invasor', 'boss', 'rescue', 'corpse', 'breach', 'alarm'].includes(id)
    ? '#ff7552'
    : ['fregona', 'aspiradora', 'coin', 'secret', 'power', 'party'].includes(id)
      ? '#ffb23b'
      : '#64dbdd';
  const face =
    id === 'mop13'
      ? '<path fill="url(#metal)" d="M5 23Q5 3 24 3T43 23V32L34 43H14L5 32Z"/><rect x="7" y="12" width="34" height="22" rx="10" fill="#162435" stroke="#051218" stroke-width="2"/><path d="M11 23Q10 14 24 15L16 21Z" fill="#b0edff"/><path d="M19 8H29M18 38H30" stroke="#121f2b" stroke-width="3"/>'
      : `<path d="${path}" fill="none" stroke="url(#metal)" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="metal" x2=".28" y2="1"><stop stop-color="#fff"/><stop offset=".48" stop-color="${id === 'mop13' ? '#ffbf35' : tone}"/><stop offset="1" stop-color="${id === 'mop13' ? '#b76016' : tone}"/></linearGradient></defs>${face}</svg>`;
  const src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  cache.set(id, src);
  return src;
}
export function icon(name: string, cls = '') {
  const id =
    name === 'mop13' ||
    Object.prototype.hasOwnProperty.call(marks, name) ||
    Object.prototype.hasOwnProperty.call(alias, name)
      ? name
      : 'alarm';
  return `<img class="instrument ${cls}" data-icon="${id}" src="${url(id)}" alt="">`;
}
