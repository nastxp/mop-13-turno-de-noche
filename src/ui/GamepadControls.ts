import type { GameScene } from '../scenes/GameScene';
import { stickStrength } from '../core/motion';

interface Controls {
  overlay: HTMLElement;
  scene: () => GameScene | null;
  modal: () => string | null;
  back: () => void;
  pause: () => void;
  map: () => void;
  tasks: () => void;
}

// Distribución estándar de Gamepad API. Solo se captura un mando en este cliente.
export function bindGamepad(ui: Controls) {
  if (!navigator.getGamepads) return;
  let index = -1;
  let last = 0;
  let repeat = 0;
  let direction = 0;
  let active: GameScene | null = null;
  let focused = true;
  let blocked = true;
  let editing: { input: HTMLInputElement; original: string; cursor: number } | null = null;
  const root = document.documentElement;
  const hint = document.createElement('div');
  hint.id = 'pad-hint';
  hint.setAttribute('aria-live', 'polite');
  document.body.append(hint);

  function release() {
    if (active) active.pad = null;
    active = null;
  }
  function finishEditing(undo = false) {
    if (editing && undo) {
      editing.input.value = editing.original;
      editing.input.dispatchEvent(new Event('input'));
    }
    editing = null;
    hint.textContent = '';
  }
  function otherInput() {
    root.classList.remove('using-pad');
    finishEditing();
  }
  window.addEventListener('keydown', otherInput);
  window.addEventListener('pointerdown', otherInput);
  window.addEventListener('blur', () => {
    focused = false;
    release();
    blocked = true;
  });
  window.addEventListener('focus', () => {
    focused = true;
  });

  function poll(now: number) {
    requestAnimationFrame(poll);
    if (!focused || document.hidden) return;
    let pads;
    try {
      pads = navigator.getGamepads();
    } catch {
      return;
    }
    const pad = index < 0 ? Array.from(pads).find((p) => p?.connected && p.mapping === 'standard') : pads[index];
    if (!pad?.connected) {
      if (index >= 0) {
        const sc = ui.scene();
        const used = root.classList.contains('using-pad') || !!active;
        release();
        otherInput();
        if (used && sc) {
          sc.releaseInput();
          if (sc.netRole === 'solo') ui.pause();
        }
      }
      index = -1;
      blocked = true;
      direction = last = 0;
      return;
    }
    index = pad.index;
    const mask = pad.buttons.reduce((n, b, i) => (b.pressed || b.value >= 0.5 ? n | (1 << i) : n), 0);
    const held = (i: number) => !!(mask & (1 << i));
    const edges = mask & ~last;
    const pressed = (i: number) => !!(edges & (1 << i));
    last = mask;
    const [dx = 0, dy = 0, ax = 0, ay = 0] = pad.axes;
    const moving = !!stickStrength(Math.hypot(dx, dy));
    const aiming = !!stickStrength(Math.hypot(ax, ay));
    if (blocked) {
      // No aceptar una acción que ya se mantenía pulsada al conectar o recuperar el foco.
      blocked = !!mask || moving || aiming;
      return;
    }
    if (mask || moving || aiming) root.classList.add('using-pad');
    if (editing && (!editing.input.isConnected || editing.input !== document.activeElement)) finishEditing();
    const modal = ui.modal();
    if (modal) {
      release();
      const horizontal = held(14) ? -1 : held(15) ? 1 : Math.abs(dx) > 0.55 ? Math.sign(dx) : 0;
      const vertical = held(12) ? -1 : held(13) ? 1 : Math.abs(dy) > 0.55 ? Math.sign(dy) : 0;
      const dir = vertical * 2 || horizontal;
      const step = dir !== direction || now >= repeat;
      if (step) repeat = now + (dir === direction ? 115 : 370);
      direction = dir;
      if (editing) {
        if (pressed(1) || pressed(0)) return finishEditing(pressed(1));
        const { input, cursor } = editing;
        const alphabet =
          input.dataset.k === 'code' ? 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-';
        if (pressed(2)) {
          input.value = input.value.slice(0, cursor) + input.value.slice(cursor + 1);
          editing.cursor = Math.max(0, cursor - 1);
        } else if (step && dir) {
          if (vertical) {
            const i = alphabet.indexOf(input.value[cursor] ?? '');
            const char = alphabet[(Math.max(0, i) + vertical + alphabet.length) % alphabet.length];
            input.value = input.value.slice(0, cursor) + char + input.value.slice(cursor + 1);
          } else {
            editing.cursor = Math.min(input.maxLength - 1, Math.max(0, cursor + horizontal));
            input.value = input.value.padEnd(editing.cursor + 1, 'A');
          }
        } else return;
        input.dispatchEvent(new Event('input'));
        input.setSelectionRange(editing.cursor, editing.cursor + 1);
        return;
      }
      if (pressed(1) || (pressed(9) && modal === 'pause')) return ui.back();
      if (pressed(8) && modal === 'map') return ui.map();
      if (pressed(0)) {
        const el = document.activeElement;
        if (el instanceof HTMLInputElement && el.type === 'text' && !el.readOnly && el.maxLength > 0) {
          editing = { input: el, original: el.value, cursor: 0 };
          if (!el.value) el.value = 'A';
          el.setSelectionRange(0, 1);
          el.dispatchEvent(new Event('input'));
          hint.textContent = '↑↓ Letra   ←→ Posición   X Borrar   A Listo   B Cancelar';
        } else if (el instanceof HTMLSelectElement) {
          adjust(el, 1);
        } else if (el instanceof HTMLElement && ui.overlay.contains(el)) {
          el.click();
          blocked = true;
        } else navigate(ui.overlay, 1, true);
      } else if (pressed(4) || pressed(5)) navigate(ui.overlay, pressed(4) ? -1 : 1, true);
      else if (step && dir) navigate(ui.overlay, dir, false);
      if (Math.abs(ay) > 0.35) {
        const card = ui.overlay.querySelector('.card');
        if (card) card.scrollTop += ay * 10;
      }
      return;
    }
    direction = 0;
    const sc = ui.scene();
    if (!sc || sc.inputBlocked) return release();
    if (pressed(9) || pressed(8)) {
      release();
      return pressed(9) ? ui.pause() : ui.map();
    }
    if (pressed(1)) sc.acceptRush();
    if (pressed(3)) sc.deck?.toggle();
    if (pressed(4) || pressed(5)) sc.player.cycleTool(pressed(4) ? -1 : 1);
    if (pressed(12)) ui.tasks();
    if (pressed(15)) sc.scan();
    if (!moving && !aiming && !mask) return release();
    if (active !== sc) release();
    active = sc;
    sc.pad = {
      active: true,
      dx: moving ? dx : 0,
      dy: moving ? dy : 0,
      ax,
      ay,
      aimActive: aiming,
      interact: held(0),
      run: held(6) || held(10),
      use: held(7) || held(2),
    };
  }
  requestAnimationFrame(poll);
}

function adjust(el: HTMLSelectElement | HTMLInputElement, sign: number) {
  if (el instanceof HTMLSelectElement) el.selectedIndex = (el.selectedIndex + sign + el.length) % el.length;
  else if (sign > 0) el.stepUp();
  else el.stepDown();
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// Cruceta en el espacio de pantalla y LB/RB en orden de lectura, incluso dentro de listas largas.
function navigate(root: HTMLElement, dir: number, sequential: boolean) {
  const elements = Array.from(
    root.querySelectorAll<HTMLElement>('button:enabled, input:enabled:not([readonly]), select:enabled'),
  ).filter((el) => el.getClientRects().length && !el.closest('[inert]'));
  if (!elements.length) return;
  const current = document.activeElement as HTMLElement;
  const horizontal = Math.abs(dir) === 1;
  const sign = Math.sign(dir);
  const i = elements.indexOf(current);
  let target = i < 0 ? elements[0] : elements[(i + sign + elements.length) % elements.length];
  if (!sequential && i >= 0) {
    if (
      horizontal &&
      (current instanceof HTMLSelectElement || (current instanceof HTMLInputElement && current.type === 'range'))
    )
      return adjust(current, sign);
    const here = current.getBoundingClientRect();
    let score = Infinity;
    for (const candidate of elements) {
      const r = candidate.getBoundingClientRect();
      const x = r.x - here.x + (r.width - here.width) / 2;
      const y = r.y - here.y + (r.height - here.height) / 2;
      const distance = sign * (horizontal ? x : y);
      const side = Math.abs(horizontal ? y : x);
      const cost = distance + 2 * side;
      if (distance > 5 && cost < score) {
        score = cost;
        target = candidate;
      }
    }
  }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
