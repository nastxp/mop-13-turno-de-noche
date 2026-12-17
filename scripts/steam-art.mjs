import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Los símbolos se dibujan en una retícula de 64 unidades y se exportan también en versión bloqueada.
const glyphs = {
  fregona_letal: 'M12 48l18-18 7 7-18 18z M31 31l22-22M14 48l-4-10M21 54l5 3M43 32l10-5M43 40l12 5M24 24l-5-11',
  cazador:
    'M16 40Q9 15 32 15Q55 15 48 40L42 36 37 44 31 37 24 44 19 36Z M25 26v2M39 26v2M18 45Q32 61 46 45M11 20l5 4M53 20l-5 4',
  bombero:
    'M30 7Q48 21 41 30Q48 29 49 23Q63 52 33 56Q6 54 14 29Q15 36 22 36Q18 19 30 7ZM32 30Q48 49 32 55Q17 49 32 30Z',
  impecable: 'M32 6L37 24 54 30 37 36 32 55 26 36 10 30 26 24Z M48 7v11M43 12h10M13 44v10M8 49h10',
  resbalon:
    'M26 21a6 6 0 1 1 0-12a6 6 0 1 1 0 12ZM25 28l10 11 14-16 6 3M14 36l11-8 12-4M35 39l-15 2-6 7M25 51h20M37 57h18',
  heroe: 'M31 55C28 49 4 35 9 20C13 8 26 9 32 18C38 9 51 8 55 20C60 35 36 49 31 55Z M32 23v16M24 31h16',
  profesional: 'M10 24h28l-3 29H14ZM15 25Q24 6 33 25M19 39h10M24 34v10M40 11Q43 21 52 18Q62 39 44 40Q51 32 43 26Z',
  trampa: 'M12 50l18-39h4l18 39zM32 24v11M32 42v1M9 55h46',
  astronauta:
    'M15 42V28Q15 11 32 11Q49 11 49 28V42L40 50H24ZM20 26Q32 20 44 26V37Q32 43 20 37ZM11 29v9M53 29v9M21 55h22M26 31l6-2',
  sellador: 'M22 10h20l13 22-13 22H22L9 32ZM32 20l-8 11 14 3-7 11M22 17h1M41 47h1M16 32h1M47 32h1',
  mecenas: 'M10 13h44v38H10ZM15 18h34v28H15ZM16 41l12-12 9 10 6-5 5 5M40 25h1',
  manos_limpias: 'M13 33l12 13 27-29M15 12v12M9 18h12M47 39v14M40 46h14',
  forense: 'M19 9h26l6 8v29l-7 9H20l-7-9V17ZM26 14h12v8H26ZM31 30v14M24 37h14M21 49h22',
  exterminador: 'M10 19l11 8 11-16 11 16 11-8-5 24H15ZM17 51h30M32 26l4 5-4 5-4-5Z',
  curandero: 'M17 31l9-10h13l5 9v23H17ZM24 15h15v6M20 10h23v5H20ZM30 32v13M24 39h12M49 10h6M50 17l5 3',
  arqueologo:
    'M12 11h29l8 9v6M40 11v10h9M22 52H12V11M20 21h11M20 28h6M46 39a9 9 0 1 1-18 0a9 9 0 1 1 18 0ZM44 46l10 10',
  calcetin: 'M27 9h20v27Q49 43 41 47L22 56Q14 58 10 50Q6 42 17 38L27 33ZM27 17h20M46 34Q33 34 37 48M15 40Q25 39 25 54',
  profeta:
    'M10 22Q32 1 54 22Q32 42 10 22ZM38 22a6 6 0 1 1-12 0a6 6 0 1 1 12 0ZM12 37h40Q48 49 39 49l3 6H22l3-6Q16 49 12 37Z',
  trampero:
    'M10 31v13l14 11h16l14-11V31L44 42 39 33 32 43 25 33 20 42ZM12 20l6-6 6 6-6 6ZM27 14l5-6 5 6-5 6ZM40 20l6-6 6 6-6 6Z',
  legado: 'M37 8L17 35h15l-6 21 22-29H34ZM10 15l6 5M48 43l6 5M10 47l6-3M49 19l5-3',
  sin_bajas: 'M32 8l19 8v12Q51 45 32 56Q13 45 13 28V16ZM22 31l7 7 13-15',
  eterno: 'M31 31C18 6 1 24 10 39Q19 50 32 32Q45 14 54 25C63 40 46 58 33 33ZM25 12l7-5 7 5M25 52l7 5 7-5',
  dron: 'M15 27l9-9h16l9 9v13l-9 7H24l-9-7ZM26 33a6 6 0 1 1 12 0a6 6 0 1 1-12 0ZM9 26v13M55 26v13M21 46l-5 7M43 46l5 7M32 18V9M27 9h10',
  zen: 'M32 45Q15 26 32 9Q49 26 32 45ZM24 28L9 22Q8 44 32 47Q56 44 55 22L40 28M13 54h38',
};
const svg = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${d}</svg>`;
export const helmet = svg(`<defs>
<linearGradient id="y" x2=".28" y2="1"><stop stop-color="#fff5a8"/><stop offset=".3" stop-color="#ffbf27"/><stop offset=".85" stop-color="#dd6507"/><stop offset="1" stop-color="#813106"/></linearGradient>
<linearGradient id="glass" x2="0" y2="1"><stop stop-color="#32869a"/><stop offset=".42" stop-color="#153446"/><stop offset=".47" stop-color="#061421"/><stop offset="1" stop-color="#102737"/></linearGradient></defs>
<path fill="url(#y)" stroke="#071723" stroke-width="5" d="M12 49Q17 6 64 6Q111 6 116 49L123 54V87L111 95 98 116 64 123 30 116 17 95 5 87V54Z"/>
<path fill="#09202c" d="M46 8H82L77 22H51Z M24 96L44 104V115L27 110ZM104 96L84 104V115L101 110Z"/>
<path fill="#03111a" d="M15 47Q26 25 64 25Q102 25 113 47V80Q108 98 64 99Q20 98 15 80Z"/>
<path fill="url(#glass)" stroke="#59e3ee" stroke-width="4" d="M23 51Q29 33 64 33Q99 33 105 51V77Q101 90 64 90Q27 90 23 77Z"/>
<path d="M32 54Q36 43 55 42" stroke="#dcfeff" stroke-width="5" stroke-linecap="round" fill="none"/>
<path fill="#a2fbff" d="M7 56H14V79H7ZM114 56H121V79H114Z"/>
<path fill="#f3a528" d="M63 74L90 47 95 52 68 79ZM57 67l-5-5 9-9 5 5ZM84 76l-5-5 9-9 5 5Z"/>
<path d="M50 108h28M53 114h22" stroke="#41230f" stroke-width="3.7"/>`);
function badge(key, idx, locked) {
  const ink = locked ? '#8092a0' : ['#72f4d0', '#ffbe47', '#8fe4ff', '#e1b5ff'][Math.floor(idx / 6)];
  const line = locked ? '#53626b' : ink;
  const frame = 'M36 5H92L123 36V92L92 123H36L5 92V36Z';
  return svg(`<defs><linearGradient id="a" x2=".2" y2="1"><stop stop-color="#2a3e4c"/><stop offset=".52" stop-color="#10202b"/><stop offset="1" stop-color="#040d16"/></linearGradient></defs>
 <rect width="128" height="128" fill="#060b10"/><path d="${frame}" fill="url(#a)" stroke="${line}" stroke-width="3"/>
 <path d="M37 10H91L118 37V91L91 118H37L10 91V37Z" stroke="#9bbdca" stroke-opacity=".33" fill="none"/>
 <path d="M6 48v32M122 48v32" stroke="${line}" stroke-width="7"/><circle cx="64" cy="63" r="44" stroke="${ink}" stroke-opacity=".27" stroke-width="1" stroke-dasharray="2 7" fill="none"/>
 <g transform="translate(15 14) scale(1.53)" stroke-linejoin="round" stroke-linecap="round" fill="none">
 <path d="${glyphs[key]}" stroke="#07121b" stroke-width="6"/><path d="${glyphs[key]}" stroke="${ink}" stroke-width="3.3"/></g>
 ${locked ? '<path d="M90 95V88A9 9 0 1 1 108 88V95" fill="none" stroke="#c0d0db" stroke-width="4"/><rect x="83" y="93" width="32" height="24" rx="4" fill="#c0d0db" stroke="#101c29" stroke-width="3"/><path d="M99 100v9" stroke="#0c1a21" stroke-width="5"/>' : '<path d="M50 111h28l-6 7H56Z" fill="' + line + '"/>'}`);
}
export const png = (source, width) => new Resvg(source, { fitTo: { mode: 'width', value: width } }).render().asPng();
export function ico() {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const chunks = sizes.map((n) => png(helmet, n));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const pos = 6 + 16 * i;
    head[pos] = head[pos + 1] = size % 256;
    head.writeUInt16LE(1, pos + 4);
    head.writeUInt16LE(32, pos + 6);
    head.writeUInt32LE(chunks[i].length, pos + 8);
    head.writeUInt32LE(offset, pos + 12);
    offset += chunks[i].length;
  });
  return Buffer.concat([head, ...chunks]);
}
export function exportArt(root, catalog) {
  const dir = join(root, 'logros');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, 'MOP-13.ico'), ico());
  writeFileSync(join(root, 'MOP-13.png'), png(helmet, 256));
  Object.entries(catalog).forEach(([key, api], idx) => {
    if (!Object.hasOwn(glyphs, key)) throw Error('Falta el símbolo de ' + key);
    for (const locked of [false, true])
      writeFileSync(join(dir, api + (locked ? '_locked' : '') + '.png'), png(badge(key, idx, locked), 256));
  });
}
