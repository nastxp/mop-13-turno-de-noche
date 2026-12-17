import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ico, helmet, png } from './steam-art.mjs';

// Composición del arte de portada del juego con un título vectorial. Las capturas se toman por separado en partida.
const out = join('dist-pc', 'store');
for (const folder of ['tienda', 'biblioteca', 'iconos']) mkdirSync(join(out, folder), { recursive: true });
const data = (mime, path) => 'data:' + mime + ';base64,' + readFileSync(path).toString('base64');
const cover = data('image/webp', 'src/ui/art/turno.webp');
const font = data('font/woff2', 'node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2');
function logo(compact = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 744 ${compact ? 156 : 220}" role="img" aria-label="MOP-13 · Turno de noche">
 <defs>
 <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".58" stop-color="#effaff"/><stop offset="1" stop-color="#a5becf"/></linearGradient>
 <linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffe076"/><stop offset=".6" stop-color="#ffbb27"/><stop offset="1" stop-color="#fb8511"/></linearGradient>
 </defs>
 <g fill="url(#steel)" stroke-linejoin="round" fill-rule="evenodd">
 <path d="M5 151V5H51L84 71L117 5H162V151H123V75L93 131H74L44 75V151Z"/>
 <path d="M202 5H293L318 30V126L293 151H202L177 126V30ZM227 39L217 49V107L227 117H268L278 107V49L268 39Z"/>
 <path d="M333 151V5H441L465 29V87L441 111H373V151ZM373 39V77H418L425 70V46L418 39Z"/>
 </g><g fill="url(#gold)">
 <path d="M480 65H538L527 96H469Z"/>
 <path d="M545 32L570 5H604V151H564V48H545Z"/>
 <path d="M621 5H714L738 29V63L723 77L738 92V127L714 151H614L626 117H692L699 110V98L693 92H643V62H692L699 55V46L692 39H621Z"/>
 </g>
 ${
   compact
     ? ''
     : `<path fill="#ffc346" d="M5 182H24L13 211H-1ZM31 182H50L39 211H20ZM57 182H76L65 211H46ZM679 182H698L687 211H668ZM705 182H724L713 211H694ZM731 182H745L734 211H720Z"/>
 <text x="100" y="212" fill="#ecf7ff" textLength="545" lengthAdjust="spacing" style="font:700 43px Chakra">TURNO DE NOCHE</text>`
 }
 </svg>`;
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  async function frame(name, width, height, body, transparent = false) {
    await page.setViewportSize({ width, height });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:Chakra;src:url('${font}') format('woff2');font-weight:700}
    body{margin:0;overflow:hidden;background:${transparent ? 'transparent' : '#020b12'}}
    img{position:absolute;width:100%;height:100%;object-fit:cover;object-position:center top}
    .shade{position:absolute;inset:0}.title{position:absolute;transform:translateY(-50%);filter:drop-shadow(0 3px 4px #00101e) drop-shadow(0 4px 12px #02070f)}
    svg{width:100%;display:block}
    </style>${body}`);
    await page.evaluate(async () => {
      await Promise.all([document.fonts.ready, ...Array.from(document.images, (x) => x.decode())]);
    });
    const isJpeg = name.endsWith('.jpg');
    await page.screenshot({
      path: join(out, name),
      omitBackground: transparent,
      ...(isJpeg ? { type: 'jpeg', quality: 98 } : { type: 'png' }),
    });
    console.log(name, width, height);
  }
  const art = (css = '') => `<img style="${css}" alt="" src="${cover}">`;
  const title = (width, left, top, small = false) =>
    `<div class="title" style="width:${width}%;left:${left}%;top:${top}%">${logo(small)}</div>`;
  const shade = (direction) =>
    `<div class="shade" style="background:linear-gradient(to ${direction},#020b15ed,transparent 55%)"></div>`;
  const landscape = art() + shade('right') + title(49, 4.7, 51);
  await frame('tienda/main.png', 1232, 706, landscape);
  await frame('tienda/header.png', 920, 430, landscape);
  await frame('tienda/small.png', 462, 174, art('width:84%;right:-2%') + shade('right') + title(61, 3, 53, true));
  await frame('tienda/vertical.png', 748, 896, art('object-position:90% top') + shade('top') + title(87, 6.5, 81));
  await frame('tienda/background.png', 1438, 810, art());
  await frame('biblioteca/capsule.png', 600, 900, art('object-position:85% top') + shade('top') + title(90, 5, 84));
  await frame('biblioteca/hero.png', 3840, 1240, art('width:151%;height:auto;right:0'));
  await frame('biblioteca/logo.png', 1280, 379, logo(), true);
  await frame('biblioteca/header.png', 920, 430, landscape);
  await frame('iconos/app.jpg', 184, 184, helmet);
  writeFileSync(join(out, 'iconos/shortcut.ico'), ico());
  writeFileSync(join(out, 'iconos/shortcut.png'), png(helmet, 256));
} finally {
  await browser.close();
}
