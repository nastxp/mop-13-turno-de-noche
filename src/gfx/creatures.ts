import { rampOf, RAMPS, Raster } from './raster';

/** Hojas de sprites HD de criaturas, robots y jefes. Todas miran a la derecha (se voltean en juego). */

function sheet(fw: number, fh: number, n: number, draw: (r: Raster, f: number) => void): HTMLCanvasElement {
  const out = new Raster(fw * n, fh);
  for (let f = 0; f < n; f++) {
    const r = new Raster(fw, fh);
    draw(r, f);
    r.grade({ sat: 0.82, dark: 0.86, grime: 0.12, tint: '#06140e' });
    r.rimLight('#eafff4', 0.4);
    r.outline('#020304', 0.75);
    out.blit(r, f * fw, 0);
  }
  return out.toCanvas();
}

function maw(r: Raster, x: number, y:number, radius:number) {
  r.blob(x,y,radius+1,radius+1,rampOf('#9a2c39',5),{spec:true});
  r.blob(x,y,radius,radius,['#100911','#25131a','#310d11']);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, u=Math.cos(a), v=Math.sin(a);
    const inner=radius*(i%2?.61:.39);
    r.line(x+u*radius,y+v*radius,x+u*inner,y+v*inner,i%2?'#bb9872':'#ffe6b4');
  }
}

export function glorpSheet(big: boolean) {
  const ramp = rampOf(big?'#897230':'#5c7935',7);
  return sheet(32,32,6,(r,f)=>{
    const squish=f===1||f===3||f===5;
    const h=squish?7:8.5, y=29-h, x=f===2||f===4?17:15;
    for(let i=0;i<6;i++){
      const v=x-9+3.3*i;
      r.capsule(v,y,v-3,y-h-2-i%2,1.3,RAMPS.dark);
      r.line(v-3,y-h-2-i%2,v-5,y-h-5-i%2,'#acba79');
    }
    r.blob(x,y,11+(squish?1:0),h,ramp,{spec:true});
    for(let j=0;j<5;j++){
      const v=x-9+j*4;
      r.capsule(v,y+2,v-1,y+h-1,1.6,ramp);
      r.line(v-1,y+h-1,v+(j%2?-4:3),29-f%2,'#8ba153');
      if(f!==5)r.p(x-6+j%2,y-4+j*1.6,big?'#ff611e':'#c5ed26');
    }
    maw(r,x+4,y-.5,f===4?6.6:f===5?3:5.25);
  });
}

/** «Rasgador»: invasor hostil. 0-1 caminar, 2-3 ataque, 4 herido, 5 muerto */
export function invaderSheet() {
  const body = rampOf('#385169',7);
  const belly = RAMPS.bone;
  return sheet(32, 32, 6, (r, f) => {
    const dead = f === 5;
    const hurt = f === 4;
    const bias = hurt ? 0.25 : 0;
    if (dead) {
      r.capsule(8, 25, 22, 25, 5, body, -0.1);
      r.blob(25, 24, 5, 4, body);
      for (const [x0, x1] of [[10, 8], [14, 13], [18, 19], [21, 23]]) r.capsule(x0, 21, x1, 15, 1.2, body);
      r.p(26, 22, '#14101c'); r.p(28, 22, '#14101c'); r.p(27, 23, '#14101c');
      return;
    }
    const step = f === 1 ? 1 : 0;
    r.capsule(9, 18, 3, 13 + step, 2, body, bias);
    for (const [hx, hy, fx] of [[10, 21, step ? 7 : 11], [13, 21, step ? 15 : 11], [19, 20, step ? 17 : 22], [21, 20, step ? 24 : 20]] as [number, number, number][]) {
      r.capsule(hx, hy, fx, 29, 1.6, body, bias - 0.1);
    }
    r.capsule(9, 18, 21, 16, 5.4, body, bias);
    r.shadeRect(11, 19, 10, 3, belly, (u) => 0.6 - u * 0.2, 1);
    for (let i = 0; i < 4; i++) r.line(10 + i * 3, 13, 11 + i * 3, 9, i % 2 ? '#d8cfb4' : '#a89c80');
    for (let i = 0; i < 5; i++) r.lineN(9 + i * 2.6, 14.5, 9.6 + i * 2.6, 20.5, '#4a5c6c');
    for (let i = 0; i < 3; i++) r.blob(7 - i * 1.7, 17 - i * 1.4 + step * 0.3, 1.3, 1.1, RAMPS.bone);
    const hx=f===2?20:f===3?25:22, hy=f===2?16:f===3?12:11+step;
    r.capsule(16,18,hx,hy,3.8,body);
    r.blob(hx,hy,5.6,4.6,body,{bias,spec:true});
    r.line(hx-3,hy-2,hx-7,hy-7,'#68849a');
    r.blob(hx+2,hy+3,4,f===3?3:2,RAMPS.dark);
    for(let i=0;i<4;i++)r.line(hx+i*1.6,hy+1,hx+.6+i*1.6,hy+3+i%2,'#ffe6b4');
    r.line(hx,hy-2,hx+4,hy-.5,hurt?'#08080a':'#fe4918');
    const elbow=f===2?13:19, claw=f===3?29:22, v=f===2?19:f===3?9:16;
    r.capsule(15,18,elbow,7,1.55,rampOf('#981f34',5));
    r.capsule(elbow,7,claw,v,1.35,body);
    r.line(claw,v,claw+1,v+4,'#c7af86');
    r.line(claw+1,v+4,claw-2,v+6,'#ffe3bd');
  });
}

/** Babosa gigante: 4 fotogramas de reptación */
export function slugSheet() {
  const ramp = rampOf('#946c46',7);
  const mantle = rampOf('#484348',6);
  return sheet(40, 24, 4, (r, f) => {
    const sq = f % 2 === 0 ? 0 : 1;
    r.blob(19, 16 + sq * 0.5, 16 - sq, 6 + sq * 0.5, ramp, { spec: true });
    r.blob(16, 12 + sq * 0.5, 9.5, 5, mantle, { spec: true });
    for (let i = 0; i < 4; i++) r.line(10 + i * 4, 9 + sq, 11 + i * 4, 15 + sq, mantle[1]);
    for(let i=0;i<5;i++){
      const x=9+i*4, h=6+Math.sin(f*Math.PI/2+i);
      r.capsule(x,13,x-2,h,1.6,mantle);
      r.line(x-2,h,x-4,h-3,'#9b8763');
    }
    r.capsule(29,13,31,6+sq,1.1,mantle);
    r.line(31,6+sq,36,4+sq,'#ffdea2');
    maw(r,32,14+sq,4.65);
  });
}

export function ratSheet() {
  const fur=rampOf('#65463c',7);
  return sheet(24,24,4,(r,f)=>{
    const step=f===1?1:-1, head=f===2||f===3?16:13;
    r.line(7,15,2,17,'#90534c');
    r.line(2,17,1,11+step,'#90534c');
    r.line(1,11+step,3,7+step,'#ad6960');
    for(const x of [7,15])for(const s of [-1,1]){
      const foot=x+s*step*(x>10?3:-3);
      r.capsule(x,15,foot,20,1,fur);
      r.line(foot,20,foot+2,21,'#d89877');
    }
    for(let i=0;i<6;i++)r.line(8+i*1.5,12,5+i*1.5,6+i%2,'#503636');
    r.blob(10,13,6.6,5.7,fur,{bias:f===3?.24:0});
    r.capsule(16,head,13,head-7,1.65,fur);
    r.line(16,head-2,13,head-7,'#984941');
    r.blob(16,head,4.5,3.9,fur);
    r.capsule(16,head,21,head+1,1.9,fur);
    r.blob(19,head+2,2.7,1.5,RAMPS.dark);
    r.line(20,head+1,21,head+4,'#ffe5ab');
    r.line(17,head-2,19,head-1,f===3?'#3e2525':'#ff2a0a');
    r.p(18,head-1,'#ffbe53');
    r.p(22,head+1,'#0e0710');
    r.lineN(20,head,23,head-2,'#d5b68f');
    for(let i=0;i<3;i++)r.lineN(9+2*i,12,7+2*i,15,'#976852');
  });
}

/** Insecto devoracables (enjambre) */
export function insectSheet() {
  const shell = rampOf('#7a3a2a', 6);
  return sheet(16, 16, 2, (r, f) => {
    for (const y of [6, 9, 12]) { r.line(4, y, 1, y + (f ? 1 : -1), '#2a1a14'); r.line(12, y, 15, y + (f ? -1 : 1), '#2a1a14'); }
    r.blob(8, 9, 4, 5.4, shell, { spec: true });
    r.rect(8, 5, 1, 8, shell[1]);
    if (f) { r.blend(3, 6, '#c8f0ff', 0.6); r.blend(12, 6, '#c8f0ff', 0.6); r.blend(2, 7, '#c8f0ff', 0.5); r.blend(13, 7, '#c8f0ff', 0.5); }
    r.blob(8, 3.5, 2.5, 2, shell);
    r.line(7, 2, 5, 0, '#2a1a14'); r.line(9, 2, 11, 0, '#2a1a14');
    r.p(7, 3, '#e8f040'); r.p(9, 3, '#e8f040');
  });
}

/** Aspiradora robótica: rebelde (LED rojo) o de limpieza (LED cian) */
export function vacuumBotSheet(rogue: boolean) {
  return sheet(24, 20, 2, (r, f) => {
    r.cylinder(12, 8, 10, 4, 5, rogue ? rampOf('#4a3a4a', 7) : RAMPS.metal, rogue ? rampOf('#6a5a6a', 7) : RAMPS.steel);
    r.rect(4, 13, 16, 1, rogue ? '#e83a4a' : '#ffd23f');
    const led = rogue ? (f ? '#ff2040' : '#801020') : (f ? '#5af0ff' : '#1a8aa0');
    r.blob(12, 7, 2.4, 1.6, [led, led, led]);
    r.p(11, 7, '#ffffff');
    if (rogue) { r.line(7, 5, 10, 6, '#14101c'); r.line(17, 5, 14, 6, '#14101c'); }
    r.rect(2 + f, 16, 3, 1, '#c8d0e0'); r.rect(19 - f, 16, 3, 1, '#c8d0e0');
  });
}

/** Reina del Moho (jefe): 3 fotogramas de pulso */
export function moldQueenSheet() {
  const base = rampOf('#4a6a32', 7);
  const cap = rampOf('#a8406a', 7);
  return sheet(64, 64, 3, (r, f) => {
    const p = f === 1 ? 1 : f === 2 ? -1 : 0;
    r.blob(32, 48, 27 + p, 13, base, { spec: true });
    for (let i = 0; i < 9; i++) r.blob(8 + i * 6, 54 + (i % 2) * 2, 3, 2.5, base);
    r.capsule(32, 46, 32, 26, 6, base);
    r.blob(19, 31, 10 + p, 6, cap, { spec: true });
    r.blob(45, 27, 12 + p, 7, cap, { spec: true });
    r.blob(32, 17, 10 + p, 7, cap, { spec: true });
    for (const [x, y] of [[16, 29], [22, 32], [42, 24], [48, 28], [29, 14], [35, 16]]) r.blob(x, y, 1.6, 1.4, RAMPS.white);
    maw(r,32,37,8.5+p);
    for (const [x, y] of [[10, 44], [54, 42], [14, 52], [50, 52]]) r.blob(x, y, 3.5 + p * 0.6, 3.5 + p * 0.6, RAMPS.yellow, { spec: true });
  });
}

/** Rey Aspirador (jefe): 0 normal, 1 aspirando, 2 dañado */
export function vacuumKingSheet() {
  const body = rampOf('#5a4a6a', 8);
  return sheet(56, 48, 3, (r, f) => {
    r.cylinder(28, 14, 20, 6, 22, body, rampOf('#7a6a8a', 8));
    for (let x = 10; x < 46; x += 6) { r.rect(x, 34, 3, 2, '#ffd23f'); r.rect(x + 3, 34, 3, 2, '#14101c'); }
    r.shadeRect(14, 26, 28, 6, RAMPS.dark, (u, v) => 0.2 + v * 0.1, 2);
    for (let x = 16; x < 40; x += 3) r.p(x, 26, '#c8d0e0');
    r.shadeRect(15, 16, 26, 4, RAMPS.dark, () => 0.2, 1);
    const eye = f === 2 ? '#ff8a3a' : '#ff2040';
    r.rect(18, 17, 6, 2, eye); r.rect(32, 17, 6, 2, eye);
    r.line(17, 15, 24, 17, '#14101c'); r.line(39, 15, 32, 17, '#14101c');
    r.capsule(46, 22, 54, 10, 3, RAMPS.metal);
    r.blob(54, 8, 3.5, 3, RAMPS.steel);
    r.blob(28, 9, 5, 2.5, rampOf('#ff4d5a', 5), { spec: true });
    if (f === 1) for (let i = 0; i < 6; i++) r.blend(18 + i * 4, 30 + (i % 2), '#c8f0ff', 0.6);
    if (f === 2) { r.line(20, 22, 26, 30, '#ffe24a'); r.line(36, 20, 30, 28, '#ffe24a'); r.blob(44, 12, 3, 3, RAMPS.dark); }
  });
}

/** Cadáver tapado con manta térmica (la tripulación caída) */
export function bodyBagCanvas() {
  const r = new Raster(32, 18);
  const bag = rampOf('#3a4a7a', 6);
  r.shadeRect(2, 3, 28, 12, bag, (u, v) => 0.75 - u * 0.3 - v * 0.3, 5);
  r.blob(6, 9, 4.5, 5, bag, { spec: true });
  for (let x = 10; x < 28; x += 4) r.line(x, 4, x, 14, bag[1]);
  r.rect(14, 3, 2, 12, '#ffd23f');
  r.outline('#08060f', 0.7);
  return r.toCanvas();
}

/** Alma de dibujos animados que sube al morir alguien (tono cómico) */
export function ghostCanvas() {
  const r = new Raster(20, 24);
  const g = ['#6a7aa8', '#9aa8d0', '#c8d4ee', '#eef4ff', '#ffffff'];
  r.blob(10, 9, 7, 7.5, g, { spec: true });
  r.shadeRect(3, 9, 14, 9, g, (u, v) => 0.85 - u * 0.3 - v * 0.2);
  for (let x = 3; x < 17; x += 4) r.blob(x + 2, 18, 2, 2, g);
  r.rect(7, 8, 2, 3, '#2a2a4a'); r.rect(12, 8, 2, 3, '#2a2a4a');
  r.rect(9, 13, 2, 2, '#2a2a4a');
  r.outline('#08060f', 0.5);
  return r.toCanvas();
}

export { col } from './raster';
