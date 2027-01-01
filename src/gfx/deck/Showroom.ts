import * as T from 'three';
import type { HatStyle } from '../../data/crew';
import { fleet, type ShipStyle } from '../../data/fleet';
import { Parts, quarter } from './parts';
import { Pose } from './motion';
import { hangar } from './surfaces';
import { heroLook, janitor } from './people';
import { drawCreature } from './fauna';
import { bulkhead, Face } from './ship';
import { library, Paint } from './models';
import { saves } from '../../systems/SaveManager';
import { Hunt } from '../../core/posture';

export interface Exhibit {
  ship: ShipStyle;
  uniform?: string;
  hat?: HatStyle;
  specimen?: 'invasor' | 'centinela' | 'ariete' | 'rata' | 'glorp';
}

/** El vestuario y el catálogo usan la misma malla, los mismos materiales y el mismo equipo que la partida. */
export function showroom(canvas: HTMLCanvasElement, model: Exhibit, reduced: boolean) {
  const lite = saves.data.settings.lightMode;
  const context = canvas.getContext('webgl2', { antialias: !lite, alpha: false, powerPreference: 'high-performance' });
  if (!context) {
    canvas.replaceWith(
      Object.assign(document.createElement('p'), { textContent: 'Activa WebGL 2 para ver el modelo 3D.' }),
    );
    return () => {};
  }
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: !lite });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.06, 16);
  const kit = new Parts(scene);
  const pose = new Pose(0, 0, 0);
  const holder = {
    tool: 'fregona' as const,
    using: false,
    toolState: { charge: 0, cap: 1, dur: 1, broken: false },
    carrying: null,
  };
  let ship: ShipStyle | null = null;
  const env = hangar();
  scene.environment = env;
  scene.background = new T.Color(0x07121b);
  const depth = new T.Fog(0x07121b, 3.8, 7.3);
  scene.fog = depth;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(Math.min(lite ? 1 : 3, window.devicePixelRatio || 1));
  const key = new T.DirectionalLight(0xfff1de, 2.1);
  key.position.set(-3, 4, 4);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  key.castShadow = true;
  const shadowSize = lite ? 768 : matchMedia('(pointer: coarse)').matches ? 1024 : 2048;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .1, far: 14 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .008;
  key.shadow.bias = -.00012;
  const rim = new T.PointLight(0x89eaff, 7, 5);
  rim.position.set(1.05, 1.76, -0.85);
  const side = new T.PointLight(0xff863b, 3.8, 4);
  side.position.set(-1.28, 1.3, -0.67);
  scene.add(key, rim, side, new T.HemisphereLight(0xe4f6ff, 0x597698, 0.74));
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let yaw = -0.52;
  let drag: number | null = null;
  let dirty = true;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = e.clientX;
    },
    options,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (drag === null) return;
      yaw += (e.clientX - drag) * 0.017;
      drag = e.clientX;
      dirty = true;
    },
    options,
  );
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      drag = null;
    },
    options,
  );
  const parent = canvas.closest('.card')!;
  parent.querySelectorAll<HTMLElement>('[data-rotate]').forEach((button) =>
    button.addEventListener(
      'click',
      () => {
        yaw += (Number(button.dataset.rotate) * Math.PI) / 4;
        dirty = true;
      },
      options,
    ),
  );
  let detail = false, action = false, zoom = 0;
  parent.querySelectorAll<HTMLButtonElement>('[data-preview]').forEach(button => {
    button.addEventListener('click', () => {
      if (button.dataset.preview === 'zoom') detail = !detail;
      else action = !action;
      button.setAttribute('aria-pressed', String(button.dataset.preview === 'zoom' ? detail : action));
      dirty = true;
    }, options);
  });
  parent.addEventListener(
    'click',
    () => {
      dirty = true;
    },
    options,
  );
  const observer = new ResizeObserver(() => {
    dirty = true;
  });
  observer.observe(canvas);
  const status=document.createElement('span');
  status.className='model-loading';
  status.setAttribute('role','status');
  canvas.insertAdjacentElement('afterend',status);
  let requested='';
  function reveal(subject:string) {
    const ready=!!library.actor(subject);
    if(requested!==subject) {
      requested=subject;
      status.textContent='Cargando modelo 3D…';
      if (!ready) library.preview(subject).then(()=>{ dirty=true; }).catch(()=>{
        if(requested===subject) status.textContent='Vista previa no disponible';
      });
    }
    if (canvas.getAttribute('aria-busy')!==String(!ready)) {
      canvas.setAttribute('aria-busy',String(!ready));
      status.hidden=ready;
    }
    return ready;
  }
  let frame = 0,
    last = 0;
  function paint(now: number) {
    frame = requestAnimationFrame(paint);
    if (document.hidden || context!.isContextLost()) return;
    if (kit.refresh()) dirty = true;
    if (!dirty && (reduced || now - last < 1000 / 30)) return;
    dirty = false;
    const dt = reduced ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (
      canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(h * renderer.getPixelRatio())
    )
      renderer.setSize(w, h, false);
    const hull = fleet[model.ship];
    const sentinel = model.specimen === 'centinela';
    const ram=model.specimen==='ariete';
    const creature = sentinel || ram ? 'invasor' : model.specimen;
    rim.color.setHex(hull.lamp);
    side.color.setHex(hull.spill);
    camera.aspect = w / h;
    zoom = reduced ? Number(detail) : T.MathUtils.damp(zoom, Number(detail), 13, dt);
    const look = creature ? 0.67 + .13 * zoom : 0.8 + .438 * zoom;
    const full = Math.max(creature ? 3.32 : 3.61, (creature ? 3.34 : 2.22) / camera.aspect);
    const close = Math.max(creature ? 2.25 : 1.56, (creature ? 2.26 : 1.26) / camera.aspect);
    camera.position.set(0, creature ? 1.26 + .21 * zoom : 1.04 + .36 * zoom, T.MathUtils.lerp(full, close, zoom));
    // La pared retrocede en la bruma sin velar la cara al acercar el objetivo.
    depth.near = camera.position.z + .42;
    depth.far = camera.position.z + 2.92;
    camera.lookAt(0, look, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    kit.animation.tick(dt);
    const t = kit.animation.time;
    if (ship !== model.ship) {
      ship = model.ship;
      kit.repaint({ [Paint.Edge]: hull.edge, [Paint.Stripe]: hull.stripe });
      library.prefetch(ship, renderer);
    }
    kit.begin(camera, []);
    for (let i = -3; i <= 3; i++) {
      bulkhead(kit, model.ship, i, -2.16, Face.South, 0, Math.abs(i) === 1, true, true);
      for (let z = -1; z <= 3; z++) kit.model('suelo_' + model.ship, hull.deck, hull.lamp, i, -0.102, z);
    }
    kit.part('drum', 'alloy', 0x1e2d38, 0, -0.071, 0, 1.94, 0.127, 1.94);
    kit.part('drum', 'paint', 0x344555, 0, -0.019, 0, 1.79, 0.037, 1.79);
    kit.part('seal', 'light', hull.lamp, 0, -0.008, 0, 1.91, 1.91, 0.083, quarter);
    kit.shade(0, 0, 1.33, 1.28);
    pose.yaw = yaw + (drag === null ? Math.sin(t * 0.61) * 0.12 : 0);
    if (!reveal(creature ?? 'traje')) return;
    if (creature) {
      // Una secuencia breve muestra la anticipación y el apoyo al aterrizar.
      const cycle = t % 6;
      const cue = ram ? Hunt.Ram | (action || cycle<1.6 ? Hunt.Windup : cycle<2.1 ? Hunt.Pounce :
        cycle<2.45 ? Hunt.Impact : Hunt.Stalking | Hunt.Threat) : sentinel ? Hunt.Armored | (action ? Hunt.Exposed : Hunt.Stalking)
        : action ? Hunt.Windup | Hunt.Threat : cycle < 1.8 ? Hunt.Listening : cycle < 3.4 ? Hunt.Threat :
        cycle < 4.04 ? Hunt.Threat | Hunt.Windup : cycle < 4.32 ? Hunt.Pounce :
        cycle < 4.57 ? Hunt.Bite : 0;
      drawCreature(
        kit,
        pose,
        creature,
        pose,
        creature === 'invasor' ? 1 : 1.38,
        cue,
        model.ship,
        reduced,
      );
    } else {
      pose.use = reduced ? Number(action) : T.MathUtils.damp(pose.use, Number(action), 12, dt);
      pose.swing = reduced ? .84 : t * 7.5;
      holder.using = action;
      janitor(kit, pose, pose, heroLook(model.uniform!, model.hat!), holder, false, 0, 0, false);
    }
    kit.finish();
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(paint);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    status.remove();
    controller.abort();
    key.shadow.dispose();
    kit.dispose();
    env.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
