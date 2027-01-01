// Compilación local autocontenida para jugar sin servidor ni CDN.
import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const {output} = await build({mode:'offline', build:{
  write:false, modulePreload:false, assetsInlineLimit: 8 * 1024 * 1024, chunkSizeWarningLimit: 48000
}});
const [script,...extra] = output.filter(x=>x.type==='chunk');
const css = output.find(x=>x.fileName.endsWith('.css'));
const page = output.find(x=>x.fileName==='index.html');
if (!page || !css || !script || extra.length || output.length!==3) throw Error('Se esperaban HTML, CSS y un módulo autocontenido. Archivos '+output.map(x=>x.fileName).join(', '));
const copyright = await Promise.all(['node_modules/three/LICENSE','node_modules/phaser/LICENSE.md',
  'node_modules/@fontsource/barlow/LICENSE','node_modules/@fontsource/chakra-petch/LICENSE',
  'src/gfx/deck/models/basis-LICENSE.txt'].map(file=>readFile(file,'utf8')));
const html = page.source
  .replace(/<link rel="preload"[^>]+>/g,'')
  .replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+css.source+'</style>')
  .replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">'+script.code.replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace(/<\/body>\s*<\/html>\s*$/,()=>'<template id="licencias"><pre>'+copyright.join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></template></body></html>');
if (html.includes('<script type="module" crossorigin') || !html.includes('<script type="module">')) throw Error('El módulo del juego no está incrustado');
await mkdir('dist-offline',{recursive:true});
await writeFile('dist-offline/MOP-13-Beta7.5.html',html);
