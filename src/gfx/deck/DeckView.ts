import { fleet } from '../../data/fleet';
import { cotLayout, sleepingPlace, slipPose } from '../../core/posture';
import * as T from 'three';
import { blend, integrateAxis, stickStrength } from '../../core/motion';
import type { GameScene } from '../../scenes/GameScene';
import { saves } from '../../systems/SaveManager';
import { hangar } from './surfaces';
import { Parts, quarter } from './parts';
import { buildDeck } from './ship';
import { buildCast } from './crew';
import { Atmosphere } from './atmosphere';
import { IncidentLight } from './incident';
import { DeckReflection } from './reflection';
import { MobileBudget } from './mobile';
import { library, Paint } from './models';
import { deadline } from './cargo';
import { prepareSuit } from './people';
import { Cadence } from '../../core/cadence';

const clamp = T.MathUtils.clamp;
const floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
const solar = new T.Vector3(-4, 9, -2.6);
const lightAxes = new T.Matrix4().lookAt(solar, new T.Vector3(), new T.Vector3(0, 1, 0));
const toLight = lightAxes.clone().invert();

/** Vista local. Las distancias de Three se miden en casillas, las de la simulación en píxeles. */
export class DeckView {
  private scene = new T.Scene();
  private get hull() {
    return fleet[this.world.shipStyle];
  }
  private camera = new T.PerspectiveCamera(43, 1, 0.032, 64);
  private parts = new Parts(this.scene);
  private reflection: DeckReflection;
  private atmosphere: Atmosphere;
  private ray = new T.Raycaster();
  private ndc = new T.Vector2();
  private pos = new T.Vector3();
  private env = hangar();
  private sun = new T.DirectionalLight(0xfff0d7, 2);
  private fill = new T.HemisphereLight(0xcbeaff, 0x597698, 0.6);
  private rim = new T.PointLight(0x70daff, 7, 6);
  private spill = new T.PointLight(0xff8a42, 4, 6);
  private lamp = new T.SpotLight(0xf4fbff, 5, 8, 0.57, 0.72, 1.5);
  private w = 0;
  private h = 0;
  private distance = 7.72;
  private zoomTarget = this.distance;
  private follow = new T.Vector2();
  private huntFrame = 0;
  private huntOffset = 0;
  private ramOffset = 0;
  private turnH = 0;
  private turnV = 0;
  private incident = new IncidentLight();
  private alarmTint = new T.Color(0xff2e1d);
  private shotTint = new T.Color(0xff673a);
  private bounce = new T.PointLight(0xff7a34, 3.8, 6);
  private ceiling = new T.PointLight(0xbcdeff, 5, 6.6);
  private lightLevel = 1;
  private yaw = quarter;
  private pitch = -0.245;
  private controller = new AbortController();
  private dirty = true;
  readonly lightMode = saves.data.settings.lightMode;
  readonly adaptive = new MobileBudget(!this.lightMode && saves.data.settings.mobileAuto &&
    navigator.maxTouchPoints > 0 && (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) <= 1024));
  private notice?: HTMLDivElement;
  private lastCue = 0;
  private sequence() {
    const w = this.world, cue = w.logbook?.cue;
    const age = cue ? w.t - cue.t : 99;
    if (!cue || w.ui.modal || w.over || !w.started || age < 0 || age > 2.8) {
      if (this.notice) this.notice.hidden=true;
      return 0;
    }
    if (!this.notice) {
      this.notice=document.createElement('div');
      this.notice.className='emergency-cut';
      this.notice.setAttribute('role','status');
      document.body.append(this.notice);
    }
    if (this.lastCue !== cue.n) {
      this.lastCue=cue.n;
      const title=document.createElement('strong');
      title.textContent=cue.title;
      const detail=document.createElement('span');
      detail.textContent=cue.tag;
      this.notice.replaceChildren(title,detail);
    }
    this.notice.hidden=false;
    const u = Math.max(0, Math.min(1, age/.38, (2.8-age)/.72));
    const a = u*u*(3-2*u);
    this.notice.style.opacity=String(a);
    if (saves.data.settings.reduceFx || w.inputBlocked || w.player.isDown) return 0;
    return a;
  }
  private pending: WebGLSync | null = null;
  private elapsed = 0;
  private cadence = { deck: new Cadence(), pov: new Cadence() };

  /** Solo se consulta al pedir el informe local. Algunos navegadores ocultan el nombre de la GPU. */
  displayInfo() {
    const gl = this.renderer.getContext(), canvas = this.renderer.domElement;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
    return {
      renderer: renderer || gl.getParameter(gl.RENDERER) || 'sin identificar',
      width: canvas.width, height: canvas.height,
    };
  }

  pauseStats() {
    const { deck, pov } = this.cadence;
    deck.suspend();
    pov.suspend();
    return { deck: deck.stats(), pov: pov.stats(), compressed: !!(this.parts.finishes.grain instanceof T.CompressedArrayTexture) };
  }
  private rooms = new Map<string, T.Box3>();
  pov: boolean;
  /** Aviso para quien entra en una partida empezada antes de tener todos los modelos. */
  private loading: HTMLElement | null = null;
  private retry = 0;
  private preparation?: Promise<void>;
  stage: 'cargo' | 'light' | 'deck' | 'ready' = 'cargo';

  static open(world: GameScene): DeckView | null {
    if (world.view !== 'deck' && world.view !== 'pov') return null;
    const canvas = document.createElement('canvas');
    const antialias = !saves.data.settings.lightMode;
    const context = canvas.getContext('webgl2', { antialias, alpha: false, powerPreference: 'high-performance' });
    if (!context) return null;
    try {
      const renderer = new T.WebGLRenderer({ canvas, context, antialias });
      return new DeckView(world, renderer);
    } catch (error) {
      console.warn('WebGL 2 no se pudo iniciar', error);
      context.getExtension('WEBGL_lose_context')?.loseContext();
      return null;
    }
  }

  private constructor(
    private world: GameScene,
    private renderer: T.WebGLRenderer,
  ) {
    this.atmosphere = new Atmosphere(this.scene, world);
    this.reflection = new DeckReflection(this.scene, world.map, this.camera, renderer);
    this.pov = world.view === 'pov';
    this.parts.repaint({ [Paint.Edge]: this.hull.edge, [Paint.Stripe]: this.hull.stripe });
    library.prefetch(world.shipStyle, renderer);
    for (const r of world.map.rooms) {
      this.rooms.set(
        r.id,
        new T.Box3(new T.Vector3(r.x - 1, -1, r.y - 1), new T.Vector3(r.x + r.w + 1, 4, r.y + r.h + 1)),
      );
    }
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    this.sun.color.setHex(this.hull.sun);
    this.fill.color.setHex(this.hull.fill);
    this.spill.color.setHex(this.hull.spill);
    this.ceiling.color.setHex(this.hull.fill);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    this.scene.environment = this.env;
    this.scene.background = new T.Color(this.hull.air);
    this.scene.fog = new T.FogExp2(this.hull.air, (this.pov ? 0.114 : 0.036) * this.hull.fog);
    this.sun.castShadow = true;
    const shadowSize = this.lightMode ? 768 : this.adaptive.shadowSize;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.reflection.surface.visible = !this.lightMode;
    this.sun.shadow.radius = 2;
    Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 28 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.018;
    this.sun.shadow.bias = -0.00015;
    this.scene.add(
      this.bounce,
      this.ceiling,
      this.sun,
      this.sun.target,
      this.fill,
      this.rim,
      this.spill,
      this.lamp,
      this.lamp.target,
    );
    const overlay = renderer.domElement;
    overlay.id = 'deck-view';
    overlay.setAttribute('aria-hidden', 'true');
    const canvas = world.game.canvas;
    canvas.after(overlay);
    const { signal } = this.controller;
    overlay.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.pending = null;
        this.unlock();
        world.ui.pauseFromOutside();
        world.ui.toast('Se ha interrumpido la vista 3D. Esperando a la tarjeta gráfica.');
      },
      { signal },
    );
    overlay.addEventListener(
      'webglcontextrestored',
      () => {
        this.dirty = true;
        world.ui.toast('Vista 3D recuperada.');
      },
      { signal },
    );
    const live = () => world.started && !world.over && !world.ui.modal && !world.inputBlocked;
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!live() || this.pov) return;
        this.zoomTarget = clamp(this.zoomTarget + Math.sign(e.deltaY) * 0.6, 4.65, 13);
      },
      { signal },
    );
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!live() || !this.pov || e.button !== 0 || document.pointerLockElement || !canvas.requestPointerLock) return;
        // El arrastre y las teclas también funcionan en navegadores sin bloqueo de ratón.
        try {
          canvas.requestPointerLock()?.catch(() => {});
        } catch {
          /* sin permiso */
        }
      },
      { signal },
    );
    document.addEventListener(
      'mousemove',
      (e) => {
        if (!live() || !this.pov || (document.pointerLockElement !== canvas && !(e.buttons & 1))) return;
        this.turn(e.movementX * 0.00265, -e.movementY * 0.00265);
      },
      { signal },
    );
    window.addEventListener('blur', () => this.unlock(), { signal });
    document.addEventListener('visibilitychange', () => {
      this.cadence.deck.suspend();
      this.cadence.pov.suspend();
    }, { signal });
    document.body.classList.toggle('first-person', this.pov);
    this.resize();
  }

  toggle() {
    this.unlock();
    this.cadence.deck.suspend();
    this.cadence.pov.suspend();
    this.pov = !this.pov;
    this.turnH = this.turnV = 0;
    this.follow.set(this.world.player.x / 16, this.world.player.y / 16);
    const p = this.world.player;
    this.yaw = this.world.t < 4 ? quarter : Math.atan2(p.aim.x, p.aim.y);
    this.world.view = this.pov ? 'pov' : 'deck';
    document.body.classList.toggle('first-person', this.pov);
    this.resize();
  }

  private resize() {
    this.adaptive.reset();
    this.w = Math.max(1, this.world.scale.width);
    this.h = Math.max(1, this.world.scale.height);
    (this.scene.fog as T.FogExp2).density = (this.pov ? 0.114 : 0.036) * this.hull.fog;
    this.camera.aspect = this.w / this.h;
    // La cámara alta nunca se acerca al suelo. Aprovechar su rango de profundidad
    // separa la pintura, las gotas y el metal incluso con un búfer de 16 bits.
    this.camera.near = this.pov ? 0.065 : 0.65;
    this.camera.fov = this.pov ? (this.w < this.h ? 82 : 72) : 43;
    this.camera.updateProjectionMatrix();
    const scale = Math.min(
      this.adaptive.ratio(this.w, this.h, devicePixelRatio || 1),
      this.lightMode ? Math.min(1, Math.sqrt(921600 / (this.w * this.h))) : Infinity,
      this.renderer.capabilities.maxTextureSize / Math.max(this.w, this.h),
      Math.sqrt((3840 * 2160) / (this.w * this.h)),
    );
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(this.w, this.h, false);
    if (!this.lightMode) this.reflection.resize(this.w * scale, this.h * scale, this.adaptive.reflectionScale);
    this.dirty = true;
  }

  private unlock() {
    if (document.pointerLockElement === this.world.game.canvas) document.exitPointerLock();
    this.world.mouseDown = false;
    this.world.touch.use = false;
  }

  private turn(yaw: number, pitch: number) {
    this.yaw -= yaw;
    this.pitch = clamp(this.pitch + pitch, -1.23, 0.93);
  }

  /** Dirección relativa a la cámara. Las flechas permiten girar sin capturar el ratón. */
  firstPersonInput(dx: number, dy: number, dt: number) {
    const { keys, analog: touch, inputBlocked } = this.world;
    const len = touch.aimActive ? Math.hypot(touch.ax, touch.ay) : 0;
    const gain = len ? Math.pow(stickStrength(len), 1.4) / len : 0;
    const h = Number(keys.RIGHT.isDown) - Number(keys.LEFT.isDown) + touch.ax * gain;
    const v = Number(keys.UP.isDown) - Number(keys.DOWN.isDown) - touch.ay * gain;
    if (inputBlocked) {
      this.turnH = this.turnV = 0;
    } else {
      const horizontal = integrateAxis(this.turnH, clamp(h, -1, 1), h ? 22 : 38, dt);
      const vertical = integrateAxis(this.turnV, clamp(v, -1, 1), v ? 22 : 38, dt);
      this.turnH = horizontal.speed;
      this.turnV = vertical.speed;
      this.turn(horizontal.distance * 2.45, vertical.distance * 1.67);
    }
    const x = Math.sin(this.yaw),
      y = Math.cos(this.yaw);
    return { dx: -y * dx - x * dy, dy: x * dx - y * dy, aim: { x, y } };
  }

  worldToScreen(x: number, y: number, height?: number) {
    const p = this.pos.set(x / 16, height ?? 0, y / 16).project(this.camera);
    if (!Number.isFinite(p.z) || p.z > 1 || p.z < -1) {
      // Oculta rótulos detrás del casco. Las alertas necesitan una dirección en el borde.
      if (height !== undefined) return { x: -2 * this.w, y: -2 * this.h };
      const dx = x - this.world.player.x,
        dy = y - this.world.player.y;
      const side = (-Math.cos(this.yaw) * dx + Math.sin(this.yaw) * dy) / (Math.hypot(dx, dy) || 1);
      return { x: (0.5 + side) * this.w, y: 1.5 * this.h };
    }
    return { x: ((1 + p.x) * this.w) / 2, y: ((1 - p.y) * this.h) / 2 };
  }

  screenToWorld(px: number, py: number) {
    this.ndc.set((2 * px) / this.w - 1, 1 - (2 * py) / this.h);
    this.ray.setFromCamera(this.ndc, this.camera);
    const p = this.ray.ray.intersectPlane(floor, this.pos);
    return p ? { x: p.x * 16, y: p.z * 16 - 6 } : { x: this.world.player.x, y: this.world.player.y };
  }

  /** En primera persona una puerta cerrada oculta por completo la sala contigua. */
  private visibleRooms(origin: string) {
    if (!this.pov) return [];
    const queue = [origin];
    for (const id of queue) {
      for (const d of this.world.map.doors) {
        if (d.locked || (d.open === 0 && Number(d.sprites[0]?.frame.name || 0) === 0)) continue;
        const next = d.a === id ? d.b : d.b === id ? d.a : null;
        if (next && !queue.includes(next)) queue.push(next);
      }
    }
    return queue.map((id) => this.rooms.get(id)!);
  }

  private waitForModels() {
    const { shipStyle, started } = this.world;
    if (library.isReady(shipStyle)) {
      this.loading?.remove();
      this.loading = null;
      return;
    }
    if (performance.now() - this.retry > 5000) {
      this.retry = performance.now();
      library.prefetch(shipStyle);
    }
    if (!started) return;
    if (!this.loading) {
      this.loading = document.createElement('div');
      this.loading.className = 'deck-loading';
      this.renderer.domElement.after(this.loading);
    }
    this.loading.textContent = `Cargando la nave · ${Math.round(library.progress(shipStyle) * 100)} %`;
  }

  /** El briefing y el botón de fichar comparten la misma preparación y el mismo contexto WebGL. */
  prepare() {
    return this.preparation ??= this.prime().catch(error => {
      this.preparation = undefined;
      this.stage = 'cargo';
      throw error;
    });
  }

  private async prime() {
    await library.ready(this.world.shipStyle);
    const signal = this.controller.signal;
    if (signal.aborted) return;
    this.stage = 'light';
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    if (signal.aborted) return;
    const other = prepareSuit(this.parts, saves.data.look.uniform, saves.data.look.hat, this.pov);
    this.render('prepare');
    const gpu = this.renderer;
    const gl = gpu.getContext() as WebGL2RenderingContext;
    if (gl.isContextLost()) throw new Error('WebGL interrumpido');
    gpu.initTexture(this.parts.finishes.grain);
    gpu.initRenderTarget(this.reflection.surface.getRenderTarget());
    // Un controlador sin compilación paralela puede terminar el trabajo al pintar.
    this.scene.add(other);
    try {
      if (gpu.extensions.has('KHR_parallel_shader_compile'))
        await deadline(gpu.compileAsync(this.scene, this.camera), 5000).catch(() => {});
      else gpu.compile(this.scene, this.camera);
    } finally { other.removeFromParent(); }
    if (signal.aborted) return;
    this.stage = 'deck';
    gpu.render(this.scene, this.camera);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) {
      gl.flush();
      const end = performance.now() + 5000;
      while (!signal.aborted && performance.now() < end && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
        await new Promise<void>(resolve => setTimeout(resolve, 16));
      if (!signal.aborted) gl.deleteSync(fence);
    }
    if (signal.aborted) return;
    if (gl.isContextLost()) throw new Error('WebGL interrumpido');
    this.stage = 'ready';
  }

  /** Una actualización explícita debe reflejar también cambios de posición o de gravedad fuera del bucle. */
  render(mode: 'frame' | 'immediate' | 'prepare' = 'immediate') {
    const w = this.world;
    const cadence = this.pov ? this.cadence.pov : this.cadence.deck;
    if (mode === 'frame' && (w.ui.modal || w.sys.isPaused() || document.hidden)) {
      cadence.suspend();
      this.adaptive.reset();
    }
    const shot = this.sequence();
    if (mode === 'frame' && !w.started && this.stage !== 'ready') return;
    this.waitForModels();
    if (this.w !== w.scale.width || this.h !== w.scale.height) this.resize();
    if (w.ui.modal && document.pointerLockElement === w.game.canvas) this.unlock();
    if (this.parts.refresh()) this.dirty = true;
    if (mode === 'frame' && !this.dirty && (!w.started || w.over || w.sys.isPaused())) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if ((mode === 'frame' && document.hidden) || gl.isContextLost()) return;
    const playing = w.started && !w.over && !w.sys.isPaused();
    this.elapsed = playing ? Math.min(this.elapsed + w.game.loop.delta / 1000, 0.05) : 0;
    // Si la GPU sigue con el fotograma anterior, Phaser puede procesar la entrada
    // sin encolar vistas antiguas. Un cambio de cámara o de tamaño se dibuja siempre.
    if (this.pending) {
      if (mode === 'frame' && !this.dirty && gl.clientWaitSync(this.pending, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(this.pending);
      this.pending = null;
    }
    // Contamos imágenes que se van a dibujar, no llamadas omitidas por la GPU.
    // Reasignar el lienzo aquí evita dejar en blanco el último cuadro al pausar.
    if (mode === 'frame' && playing && !this.loading && !w.ui.modal && this.adaptive.sample(performance.now()))
      this.resize();
    this.dirty = false;
    const p = w.player,
      x = p.x / 16,
      z = p.y / 16;
    const fx = !saves.data.settings.reduceFx,
      cam = this.camera;
    const dt = this.elapsed;
    this.elapsed = 0;
    const anim = this.parts.animation;
    anim.tick(dt);
    const t = anim.time;
    const pose = anim.pose(
      p,
      x,
      z,
      p.isDown && !p.dead ? p.fallYaw : Math.atan2(p.aim.x, p.aim.y),
      0,
      p.using,
      p.dead ? quarter : 0,
      p.floatOff / 16,
    );
    pose.stride = p.gaitPhase * Math.PI;
    const h = pose.float;
    if (this.pov) {
      const bob = fx ? (pose.lift - 0.011 * pose.weight) * 0.83 + Math.sin(t * 2.35) * 0.0023 : 0;
      const slip = p.isDown && !p.dead ? slipPose(p.fallPhase) : null;
      const bed = sleepingPlace(p.sprite, w.map.props);
      const cot = bed && cotLayout(bed);
      const eye = cot ? cot.neck + 0.26 : slip ? slip.eye : 1.335 + h + bob - 1.01 * Math.sin(pose.roll);
      // El origen de Phaser está en las botas. El casco necesita espacio para
      // pasar junto a pilares y marcos, también al andar de lado.
      const tx = Math.floor(x),
        tz = Math.floor(z);
      const cx = clamp(
        x,
        tx + (w.map.isWalkable(tx - 1, tz) ? 0 : 0.34),
        tx + (w.map.isWalkable(tx + 1, tz) ? 1 : 0.66),
      );
      const cz = clamp(
        z,
        tz + (w.map.isWalkable(tx, tz - 1) ? 0 : 0.34),
        tz + (w.map.isWalkable(tx, tz + 1) ? 1 : 0.66),
      );
      const pitch = clamp(this.pitch + (fx && slip ? slip.look : 0), -1.23, 1.22);
      if (cot) {
        cam.position.set(cot.x, eye, cot.z + cot.pillow);
        cam.lookAt(cot.x, eye + 0.69, cot.z + 0.44);
      } else {
        cam.position.set(cx, eye, cz);
        cam.lookAt(cx + Math.sin(this.yaw), eye + Math.tan(pitch), cz + Math.cos(this.yaw));
        if (fx) cam.rotateZ(slip ? slip.roll : 0.005 * pose.across + 0.0027 * pose.weight * Math.sin(pose.stride));
      }
    } else {
      const k = !dt || !fx || Math.hypot(this.follow.x - x, this.follow.y - z) > 1.65 ? 1 : blend(21, dt);
      this.follow.x += (x - this.follow.x) * k;
      this.follow.y += (z - this.follow.y) * k;
      this.distance += (this.zoomTarget - this.distance) * (dt && fx ? blend(15, dt) : 1);
      const d = this.distance * Math.max(1, Math.min(1.38, 0.84 / cam.aspect));
      // Plano breve hacia el incidente sin quitar el control ni abandonar al conserje.
      const cue = w.logbook?.cue;
      // En vertical han de caber los dos flancos. La cámara no persigue a una sola
      // criatura al cruzarse, ni suma el zoom del aviso al del encuentro.
      const hunt = w.pack?.echo;
      let wide = 0, center = 0;
      if (fx && cam.aspect < .93 && hunt && hunt.until > w.t && !p.isDown) {
        const a = hunt.a.x / 16 - x, b = hunt.b.x / 16 - x;
        const nearest = Math.min(Math.hypot(a, hunt.a.y/16 - z), Math.hypot(b, hunt.b.y/16 - z));
        wide = (1 - T.MathUtils.smoothstep(nearest, 4.5, 7)) * (1 - T.MathUtils.smoothstep(cam.aspect, .62, .93));
        center = clamp((a + b) * .15, -.62, .62) * wide;
      }
      // Encuadra los dos extremos del carril sin seguir al animal ni girar la cámara.
      const ram=w.ram?.current;
      let shift=0;
      if (ram && !p.isDown && fx) {
        const across=ram.x/16-x, along=ram.y/16+ram.length*.5-z;
        const distance=Math.hypot(across,Math.max(0,Math.abs(along)-ram.length*.5));
        const framing=1-T.MathUtils.smoothstep(distance,2.4,5.6);
        if (framing>wide) {
          wide=framing;
          center=clamp(across*.48,-1.15,1.15)*framing;
          // Reserva la parte superior para el reloj y la radio en móviles pequeños.
          const limit = innerWidth <= 559 ? clamp((innerHeight-440)/115, .65, 2.5) : 2.5;
          shift=clamp(along,-2.36,limit)*framing;
        }
      }
      const pull = fx && dt ? blend(5, dt) : 1;
      this.ramOffset += (shift-this.ramOffset)*pull;
      this.huntFrame += (wide - this.huntFrame) * pull;
      this.huntOffset += (center - this.huntOffset) * pull;
      const dx = this.huntOffset + (cue ? clamp(cue.x/16 - x, -2.4,2.4) * .28 * shot * (1-this.huntFrame) : 0);
      const dz = this.ramOffset + (cue ? clamp(cue.y/16 - z, -1.6,1.6) * .25 * shot * (1-this.huntFrame) : 0);
      const dolly = d * (1 + Math.max(shot * .115, this.huntFrame * .21));
      cam.position.set(this.follow.x + dx, dolly * .736, this.follow.y + dolly * .676 + dz);
      cam.lookAt(this.follow.x + dx, .56, this.follow.y + dz);
    }
    cam.updateMatrixWorld();
    const room = w.map.roomAtPx(p.x, p.y) ?? 'pasillo';
    const target = w.emerg.blackoutT > 0 ? 0.06 : w.ship.roomLight(room);
    this.lightLevel += (target - this.lightLevel) * (dt ? blend(7, dt) : 1);
    const level = this.lightLevel;
    const power = level > 0.35;
    const supply = T.MathUtils.smoothstep(level,.18,.52);
    const pulse = fx ? 0.83 + 0.17 * Math.sin(t * 5) : 1;
    this.scene.environmentIntensity = 0.04 + 0.32 * level;
    this.parts.finishes.rim.setHex(this.hull.rim).multiplyScalar(0.13 * level);
    this.ceiling.position.set(x + Math.sin(this.yaw) * 4, 2.25, z + Math.cos(this.yaw) * 4);
    this.ceiling.intensity = this.pov ? 5.2 * level : 0;
    this.incident.update(this.bounce,w,room,x,z,this.hull.spill,level,t,dt,fx);
    // Centrar en texeles completos en el espacio del sol. La misma esquina
    // de la nave conserva su muestra de sombra cuando la cámara avanza.
    const shadow = this.sun.shadow;
    const unit = (shadow.camera.right - shadow.camera.left) / shadow.mapSize.x;
    const anchor = this.sun.target.position.set(x, 0, z).applyMatrix4(toLight);
    anchor.multiplyScalar(1 / unit).round().multiplyScalar(unit).applyMatrix4(lightAxes);
    this.sun.position.copy(anchor).add(solar);
    this.sun.intensity = 1.48 * level * this.hull.brightness;
    this.fill.intensity = 0.085 + level * 0.29;
    this.rim.position.set(x + 1.24, 2.1, z - 1.42);
    this.rim.intensity = T.MathUtils.lerp(2*pulse,8.8*level,supply);
    this.rim.color.setHex(this.hull.rim).lerp(this.alarmTint,1-supply);
    if (shot) { this.rim.color.lerp(this.shotTint,shot); this.rim.intensity += 7*shot; }
    this.spill.position.set(x - 2.66, 1.6, z + 0.7);
    this.spill.intensity = T.MathUtils.lerp(1.6*pulse,6.4,supply);
    const lampY = this.pov ? cam.position.y : 1.34 + h;
    this.lamp.position.set(x, lampY, z);
    this.lamp.target.position.set(
      x + p.aim.x * 2.3,
      this.pov ? lampY + 2.3 * Math.tan(this.pitch) : 0,
      z + p.aim.y * 2.3,
    );
    this.lamp.intensity = T.MathUtils.lerp(15,this.pov ? 4.7 : 3.7,supply);
    const span = this.pov ? 17 : Math.min(24, Math.ceil(this.distance * cam.aspect * 0.58) + 3);
    const k = this.parts;
    k.begin(cam, this.visibleRooms(room), x, z);
    const echo = w.watch?.enabled && w.started && !w.over ? w.watch.data.signal : null;
    buildDeck(k, w.shipStyle, w.map, x, z, span, power, t, this.pov, w.pairs, echo, fx, w.ship.gravity, w.t, w.players);
    buildCast(k, w, this.pov ? cam.position.x : x, this.pov ? cam.position.z : z, span, this.pov, this.yaw, pose);
    this.atmosphere.update(k, w, room, x, z, this.pov, level, fx);
    k.finish();
    if (!this.lightMode) this.reflection.update(w, fx ? t : 0, fx);
    if (mode === 'prepare') return;
    this.renderer.render(this.scene, cam);
    if (playing) this.pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (mode === 'frame' && playing && !w.ui.modal && !this.loading) cadence.draw(performance.now());
  }

  destroy() {
    this.notice?.remove();
    this.unlock();
    this.controller.abort();
    document.body.classList.remove('first-person');
    this.renderer.domElement.remove();
    this.loading?.remove();
    if (this.pending) (this.renderer.getContext() as WebGL2RenderingContext).deleteSync(this.pending);
    this.atmosphere.dispose();
    this.reflection.dispose();
    this.parts.dispose();
    this.sun.shadow.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
