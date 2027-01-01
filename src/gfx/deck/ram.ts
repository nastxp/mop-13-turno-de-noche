import { TILE } from '../../config';
import type { GameScene } from '../../scenes/GameScene';
import { ramTileFree, type Run } from '../../systems/RamAttack';
import { amber, cyan, dark, type Parts, trim } from './parts';

/** El área marcada comparte eje, origen y anchura con la colisión del Ariete. */
export function drawRam(k:Parts, q:Run, w:GameScene, reduced:boolean) {
  const x=q.x/TILE,z=q.y/TILE,now=w.t;
  const left=q.until-now;
  k.origin(x,0,z);
  if (q.hitAt) {
    // Al ceder la pared los remaches salen por delante y caen sobre la cubierta.
    const dt=now-q.hitAt;
    if (!reduced && dt>=0 && dt<.57) {
      for(let j=0;j<10;j++) {
        const s=j%2 ? 1 : -1;
        const y=.42+j*.09+dt*(.5+(j%3)*.65)-5.8*dt*dt;
        if (y<.045) continue;
        k.part('box','alloy',j%3 ? trim : dark,s*(.19+(.55+.105*j)*dt),y,
          .18+dt*(1.85+Math.sin(j*1.6)),.093,.055,.028,dt*11,j+dt*9,dt*8);
      }
    }
    k.origin();
    return;
  }
  const alert=left<=3;
  const stripe=alert ? 0xff4430 : 0xffad27;
  const status=q.braced ? cyan : amber;
  const depth=q.length-.52;
  const lift=.021;
  for(const s of [-1,1]) {
    // Las marcas son piezas instanciadas. Se separan del reflejo y de la capa de sombras.
    k.part('box','light',stripe,s*13/TILE,lift,.2+depth/2,.029,.012,depth);
    for(let i=0;i<q.length-1;i++) {
      const leading=reduced ? false : Math.floor((now*3+i)%(q.length-1))===0;
      k.part('box','light',leading?0xffefb8:stripe,s*.165,lift+.002,.78+i,.405,.013,.067,0,-s*.55);
    }
  }
  if (q.braced || left<=2) {
    // Solo se marca la primera salida despejada desde la placa. Nunca sugerir
    // un paso a través de una taquilla o de un incendio recién propagado.
    for(let i=1;i<q.length;i++) {
      const row=q.ty+i;
      if(!ramTileFree(w,q.room,q.tx,row)) break;
      let marked=false;
      for(const s of [-1,1]) {
        if(!ramTileFree(w,q.room,q.tx+s,row)) continue;
        marked=true;
        const at=i-.45;
        k.part('box','light',cyan,1.08*s,.026,at,.42,.015,.066);
        for(const dir of [-1,1]) k.part('box','light',cyan,1.19*s,.029,at+.082*dir,.26,.014,.066,0,s*dir*.77);
      }
      if(marked) break;
    }
  }
  // Pistones, topes y pestillos que se cierran cuando termina la interacción.
  const deploy=q.braced ? (reduced ? 1 : Math.min(1,Math.max(0,(3-left)*4.5))) : 0;
  const compress=left<0 ? Math.max(0,(-left-.64)*1.1) : 0;
  const reach=.17+.21*deploy-compress;
  k.part('bevel','alloy',dark,0,.775,.076,.99,1.19,.166);
  for(const s of [-1,1]) {
    k.part('bevel','alloy',trim,s*.418,.776,.172,.158,1.224,.117);
    k.part('box','light',status,s*.423,.776,.238,.052,.77,.024);
    for(const dir of [-1,1]) {
      const y=.78+dir*.413;
      k.part('bevel','alloy',0x375369,.294*s,y,.13+reach*.46,.129,.15,reach);
      k.part('bevel','alloy',0x96a6a9,(.38-deploy*.105)*s,y,reach+.13,.179,.17,.121);
      k.part('box','light',status,(.38-deploy*.105)*s,y,reach+.199,.117,.05,.024);
    }
  }
  k.part('bevel','alloy',0x354655,0,.78,reach+.046,.728,1.08,.156);
  for(let i=0;i<5;i++) {
    k.part('bevel','alloy',i===2?dark:0x778389,0,.49+.145*i,reach+.116,.634,.123,.052);
    if(i!==2) k.part('box','light',status,0,.49+.145*i,reach+.149,.45,.023,.014);
  }
  k.part('box','light',status,0,.78,reach+.153,.215,.041,.016);
  if(!q.braced) k.part('box','light',status,0,.78,reach+.153,.041,.215,.016);
  k.halo(status,0,.79,reach+.166,.84,.59);
  k.origin();
}
