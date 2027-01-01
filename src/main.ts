import Phaser from 'phaser';
import './ui/style.css';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { ui } from './ui/UI';
import { saves } from './systems/SaveManager';
import { audio } from './systems/AudioManager';
import { dailyShift } from './core/shiftBonus';
import { randomSeedString } from './core/Rng';
import { SHIFT_SECONDS } from './config';
import { CHALLENGES, STORY } from './data/missions';
import { mp, NetSession, MP_AVAILABLE, steam } from './net/Net';
import { VoiceChat } from './net/Voice';
import { routeGuestMessages } from './net/Sync';
import { library } from './gfx/deck/models';
import type { ShiftConfig } from './types';

async function boot() {
  saves.load();
  ui.applySettings();
  const s = saves.data.settings;
  audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
  try {
    await Promise.race([
      Promise.all([document.fonts.load('700 16px "Chakra Petch"'), document.fonts.load('500 16px "Barlow"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* sin fuentes web: se usa monospace */ }

  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'game',
    backgroundColor: '#05040c',
    pixelArt: false,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: Math.max(640, window.innerWidth),
      height: Math.max(400, window.innerHeight),
      min: { width: 320, height: 240 },
    },
    scene: [BootScene, GameScene],
    disableContextMenu: true,
    banner: false,
  });

  const gameScene = () => game.scene.getScene('Game') as GameScene;

  // mantener el lienzo al tamaño real de la ventana (incluido el zoom/emulación del navegador)
  const syncSize = () => {
    const el = document.getElementById('game')!;
    const w = el.clientWidth, h = el.clientHeight;
    if (w > 0 && h > 0 && (w !== game.scale.width || h !== game.scale.height)) game.scale.resize(w, h);
  };
  window.addEventListener('resize', syncSize);
  setInterval(syncSize, 400);

  ui.handlers = {
    start: (mode, seed, opts = {}) => {
      audio.init();
      audio.startMusic();
      const d = saves.data;
      seed = seed || randomSeedString();
      let cfg: ShiftConfig;
      if (mode === 'diaria') {
        const { day, ship, seed, duration } = dailyShift();
        cfg = { mode, ship, daily: day, seed, duration, night: 1, difficulty: 1.15 };
      } else if (mode === 'historia') {
        const night = d.night;
        // tras la última noche, la campaña repite misiones cada vez más difíciles
        const mission = night <= STORY.length ? STORY[night - 1].mission : STORY[1 + ((night - 2) % (STORY.length - 1))].mission;
        cfg = { mode, night, seed, difficulty: Math.min(1.9, 0.8 + 0.11 * (night - 1)), duration: SHIFT_SECONDS, mission: mission ?? undefined };
      } else if (mode === 'desafio') {
        const ch = CHALLENGES.find((c) => c.id === opts.challenge) ?? CHALLENGES[0];
        cfg = { mode, night: 1, seed, difficulty: 1.15, duration: ch.duration ?? SHIFT_SECONDS, mission: ch.mission, rules: ch.rules, challenge: ch.id, challengeName: ch.name, challengeDesc: ch.desc };
      } else if (mode === 'zen') cfg = { mode, night: 1, seed, difficulty: 0.5, duration: null };
      else if (mode === 'caos') cfg = { mode, night: 1, seed, difficulty: 1.55, duration: SHIFT_SECONDS };
      else cfg = { mode: 'infinito', night: 1, seed, difficulty: 1, duration: null };
      cfg.ship ??= saves.data.settings.ship;
      // en una sala: el anfitrión simula para todos; un invitado que empieza solo abandona la sala
      const ses = mp.session;
      if (ses?.code && ses.isHost) cfg.netRole = 'host';
      else if (ses?.code) leaveSession();
      ui.close();
      game.scene.start('Game', cfg);
    },
    toMenu: () => {
      ui.close();
      const ses = mp.session;
      if (ses?.code && !ses.isHost) { ui.handlers.leaveRoom(); return; }
      if (ses?.code && ses.isHost) ses.sendTo('all', { k: 'lobby' });
      stopShift();
      if (ses?.code) ui.showLobby(); else ui.showMenu();
    },
    mpCreate: async (name) => {
      const ses = newSession();
      try { await ses.create(name, saves.data.look); }
      catch (e) { leaveSession(); throw e; }
      ui.showLobby();
    },
    mpJoin: async (code, name) => {
      const ses = newSession();
      try { await ses.join(code, name, saves.data.look); }
      catch (e) { leaveSession(); throw e; }
      ui.showLobby();
    },
    leaveRoom: () => {
      leaveSession();
      ui.close();
      stopShift();
      ui.showMenu();
    },
  };

  // La portada es autónoma. No simulamos tripulantes ni cargamos un mapa oculto.
  function stopShift() {
    if (ui.scene) game.scene.stop('Game');
    ui.scene = null;
    ui.showHud(false);
  }

  function leaveSession() {
    const ses = mp.session;
    stopBackgroundTicker();
    mp.voice?.destroy();
    mp.voice = null;
    mp.session = null;
    if (ses) { ses.onClosed = null; ses.leave(); }
  }

  /*
   * Pestaña del anfitrión en segundo plano: el navegador congela su bucle de juego y, con él, la nave de todos.
   * Un temporizador en un worker (que el navegador apenas frena) sigue avanzando la simulación mientras la pestaña está oculta.
   */
  let ticker: Worker | null = null;
  function startBackgroundTicker() {
    if (ticker || typeof Worker === 'undefined') return;
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33);'], { type: 'text/javascript' }));
      ticker = new Worker(url);
      URL.revokeObjectURL(url);
    } catch { ticker = null; return; }
    let last = performance.now();
    ticker.onmessage = () => {
      const now = performance.now();
      const sc = gameScene();
      if (!document.hidden || sc?.netRole !== 'host' || !sc.sys.isActive()) { last = now; return; }
      let dt = Math.min(now - last, 250);
      last = now;
      while (dt > 0) { const d = Math.min(dt, 40); game.step(now, d); dt -= d; }
    };
  }
  function stopBackgroundTicker() { ticker?.terminate(); ticker = null; }

  /** nueva sesión multijugador con sus avisos de sala */
  function newSession() {
    leaveSession();
    const ses = new NetSession();
    mp.session = ses;
    startBackgroundTicker();
    // chat de voz de la sala (el micrófono solo se abre cuando el jugador lo activa)
    const voice = steam ? null : new VoiceChat(ses);
    mp.voice = voice;
    if (voice) {
      voice.onChange = () => ui.onVoiceChange();
      voice.onLevels = () => ui.onVoiceLevels();
    }
    ses.onPeer = (p, on) => {
      if (!on) voice?.peerLeft(p.pid);
      ui.onRoomChange();
      gameScene().hostSync?.onPeer(p, on);
      if (ses.isHost && !gameScene().hostSync) ui.toast(on ? `${p.name} ha entrado en la sala` : `${p.name} ha salido de la sala`, 'task');
    };
    ses.onRecovery = attempt => {
      if (mp.session !== ses) return;
      if (attempt) { ui.toast('Reconectando a la sala · intento ' + attempt + ' de 4', 'alarm'); return; }
      const sc = gameScene();
      if (ses.isHost) sc.hostSync?.resync();
      else sc.clientSync?.recover();
      ui.toast('Conexión recuperada · ' + ses.code, 'task');
    };
    ses.onClosed = (reason) => {
      if (mp.session !== ses) return;
      leaveSession();
      ui.close();
      stopShift();
      ui.showMultiplayer('', reason);
    };
    // mensajes del anfitrión hacia este invitado (inicio de turno, vuelta a la sala, instantáneas…)
    routeGuestMessages(ses, {
      scene: gameScene,
      start: (cfg) => {
        if (ses.isHost) return;
        audio.init();
        audio.startMusic();
        ui.close();
        game.scene.start('Game', { ...cfg, netRole: 'client' });
      },
      lobby: () => {
        if (ses.isHost) return;
        ui.close();
        stopShift();
        ui.showLobby();
      },
    });
    return ses;
  }

  steam?.listen(m => {
    if (m.t !== 'invitation') return;
    const join = document.querySelector<HTMLButtonElement>('[data-act=join]');
    if (ui.modal === 'mp' && join && !mp.session) {
      join.disabled = false;
      join.textContent = 'Aceptar invitación';
    } else if (ui.modal === 'menu' && !mp.session) ui.showMultiplayer();
    else ui.toast('Invitación de Steam disponible en Multijugador', 'task');
  });
  // enlace compartido: ?sala=CODIGO abre directamente la pantalla para unirse
  const sala = new URLSearchParams(location.search).get('sala');
  if (steam?.invited() || (sala && MP_AVAILABLE)) {
    const code = (sala ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    const open = () => { if (ui.modal === 'menu') ui.showMultiplayer(code); else setTimeout(open, 150); };
    open();
  }

  // En un enlace directo el ejemplar ocupa el primer hueco de descarga del hangar.
  const challenge=new URLSearchParams(location.search).get('reto');
  if (!sala && challenge && ['ariete','coraza','cerco','ecos'].includes(challenge))
    library.preview(challenge==='ecos' ? 'rata' : 'invasor').catch(()=>{});
  setTimeout(() => library.prefetch(saves.data.settings.ship), 400);
  (window as any).__mop = { game, ui, saves, scene: gameScene, mp };
}

boot();
