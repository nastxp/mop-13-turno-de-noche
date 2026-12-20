import {
  buildInfo,
  builds,
  kit,
  progress,
  readArchive,
  tapes,
  unlocked,
  type Build,
  type WatchState,
} from '../core/watch';
import { esc } from '../core/util';
import { validPass } from '../core/adviser';
import { ROOM_NAMES } from '../data/rooms';
import type { GameScene } from '../scenes/GameScene';
import type { ShipStyle } from '../data/fleet';
import type { Report } from '../systems/Evaluation';

const glyphs = {
  turbina:
    '<circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="2"/><path d="M16 14Q23 12 20 4M18 16Q20 23 28 20M16 18Q9 20 12 28M14 16Q12 9 4 12"/>',
  filtro: '<path d="M3 6H29L19 19V26L13 29V19Z M7 11H25 M11 16H21"/>',
  doble: '<path d="M4 10L13 5L22 10V21L13 26L4 21Z M11 10L20 5L29 10V21L20 26L11 21Z"/>',
};
const gauge = (id: Build, n: number) => {
  const k = kit(id, n);
  return [k.radius ? '+' + k.radius + ' % alcance' : '', k.saving ? '−' + k.saving + ' % llenado' : '']
    .filter(Boolean)
    .join(' · ');
};
const roman = ['I', 'II', 'III'];
const radio =
  '<svg aria-hidden="true" viewBox="0 0 34 20"><path d="M1 10h6l3-6 4 13 5-15 4 12 3-4h7"/></svg>';
export function watchBrief(w: GameScene) {
  const { watch } = w;
  if (!watch.enabled) return '<div class="watch-note">Guardia diaria · Equipamiento fijo para todos.</div>';
  if (w.netRole === 'client')
    return '<div class="watch-note">El anfitrión elige el pacto de la cuadrilla. Consulta el mapa durante el turno.</div>';
  const d = watch.archive;
  const signal = watch.data.signal;
  const ally = w.crew.find((c) => watch.knows(c));
  return `<section class="pact">
    <div class="pact-label"><b>Pacto de turno</b><span>Completa el objetivo y gana 1 favor</span></div>
    <div class="rigs">${builds
      .filter((id) => id !== 'doble' || unlocked(d))
      .map((id) => {
        const b = buildInfo[id];
        return `<button type="button" data-rig="${id}" aria-pressed="${id === watch.data.build}">
        <svg aria-hidden="true" viewBox="0 0 32 32">${glyphs[id]}</svg>
        <b>${b.name} ${roman[d[id]]}</b><span>${gauge(id, d[id])}</span><small>${b.goal}</small></button>`;
      })
      .join('')}</div>
    <div class="pact-footer">${
      signal
        ? `<span class="echo">${radio} Eco ${d.tapes + 1}/3 · ${esc(ROOM_NAMES[signal])}</span> · Toca el reloj o pulsa G en esa sala.`
        : unlocked(d)
          ? 'Los módulos mejoran al cumplir su pacto y terminar el turno.'
          : 'Desbloquea Doble núcleo con los dos pactos o una grabación de la caja negra.'
    }</div>
    ${ally ? `<div class="pact-footer">${esc(ally.name)} vuelve a bordo. Recuerda que le salvaste.</div>` : ''}
    </section>`;
}
export function pilot(w: GameScene) {
  if (!w.watch.enabled || w.netRole === 'client' || w.rules.has('zen')) return '';
  return `<details class="pilot"><summary>Piloto privado de IA · Opcional</summary>
    <p>La simulación funciona localmente. Con un pase, el servidor puede consultar a OpenAI hasta ocho veces por turno para elegir entre acciones del juego. Solo envía datos de la partida. El coste se carga a la cuenta de API del servidor.</p>
    <small>Deja el campo vacío para jugar en local. Nunca introduzcas tu clave de OpenAI.</small>
    <div class="pilot-access">
      <label>Pase de prueba <input type="password" minlength="16" maxlength="96" data-pass autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Solo pase del servidor"></label>
      <button type="button" data-act="check-pass">Comprobar pase</button>
    </div>
    <small role="status" data-pilot-status>La comprobación no consume consultas de IA.</small></details>`;
}

// Comprobación opcional del acceso. No envía una escena ni espera al proveedor.
export function bindPilot(root: HTMLElement) {
  const field = root.querySelector<HTMLInputElement>('[data-pass]');
  const button = root.querySelector<HTMLButtonElement>('[data-act="check-pass"]');
  const status = root.querySelector<HTMLElement>('[data-pilot-status]');
  if (!field || !button || !status) return;
  const hint = status.textContent;
  let pending: AbortController | undefined;
  field.addEventListener('input', () => {
    pending?.abort();
    pending = undefined;
    field.setCustomValidity('');
    button.disabled = false;
    status.textContent = hint;
  });
  button.addEventListener('click', async () => {
    const pass = field.value.trim();
    if (!validPass(pass)) {
      field.value = '';
      status.textContent = 'Usa un pase del juego de 16 a 96 caracteres. Nunca pegues la clave de OpenAI.';
      field.focus();
      return;
    }
    const controller = (pending = new AbortController());
    const timer = setTimeout(() => controller.abort(), 10000);
    button.disabled = true;
    status.textContent = 'Comprobando el pase…';
    try {
      const response = await fetch('/mp/adviser', {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pass, check: true }),
      });
      const data = await response.json();
      if (pending !== controller) return;
      if (response.ok && ['gpt-6-luna', 'gpt-6.1-terra'].includes(data?.model)) {
        status.textContent = 'Pase válido · ' + data.model + '. La primera consulta se hará durante el turno.';
      } else if (response.status === 401) {
        status.textContent = 'Pase incorrecto. Revisa el pase privado del juego.';
      } else if (response.status === 403) {
        status.textContent = 'El pase no está disponible en este dominio. Abre la web original del juego.';
      } else if (response.status === 503 && data?.missing?.includes('OPENAI_API_KEY')) {
        status.textContent = 'Pase válido. Falta OPENAI_API_KEY en el servidor. Puedes jugar en local.';
      } else {
        status.textContent = 'Piloto no disponible. Puedes jugar con IA local.';
      }
    } catch {
      if (pending === controller) status.textContent = 'No se pudo comprobar el pase. Puedes jugar en local.';
    } finally {
      clearTimeout(timer);
      if (pending === controller) {
        pending = undefined;
        button.disabled = false;
      }
    }
  });
  return () => {
    field.value = '';
    pending?.abort();
    pending = undefined;
  };
}
export function watchStatus(s: WatchState, ship: ShipStyle, advice: string) {
  const b = buildInfo[s.build];
  const signal = s.signal
    ? `<div class="echo">${radio} Eco ${s.part + 1}/2 · ${esc(ROOM_NAMES[s.signal])} · Reloj o G</div>`
    : s.part === 2
      ? `<div class="echo">${radio} ${esc(tapes[ship][s.tape] ?? 'Caja negra recuperada')}</div>`
      : '';
  const tally =
    s.build === 'doble'
      ? `${Math.min(s.pairs, 1)}/1 pareja · ${Math.min(s.rooms, 3)}/3 salas`
      : `${b.goal} · ${progress(s.build, s.rooms, s.pairs)}/${b.target}`;
  return `<div class="pact-label"><strong>${b.name} ${roman[s.level]} · ${s.done ? 'Cumplido ✓' : tally}</strong>
    <span>${s.pace === 'pulso' ? 'Ritmo alto' : s.pace === 'respiro' ? 'Respiro' : 'Calma'}</span></div>
    ${signal}<div>${s.news ? esc(s.news) + ' · ' : ''}${s.support} ayudas · ${advice}</div>`;
}
export function archiveText(ship: ShipStyle, data: Parameters<typeof readArchive>[0]) {
  const d = readArchive(data);
  if (!d.tapes) return '';
  return `<details class="tape-book"><summary>Caja negra · ${d.tapes}/3 grabaciones</summary>${tapes[ship]
    .slice(0, d.tapes)
    .map((t) => `<p>${esc(t)}</p>`)
    .join('')}</details>`;
}
export function watchReport(r: Report, ship: ShipStyle, data: Parameters<typeof readArchive>[0]) {
  const s = r.watch;
  if (!s || r.empty) return '';
  const saved = r.reason === 'time' || (r.reason === 'quit' && ['zen', 'infinito'].includes(r.mode));
  const d = readArchive(data),
    b = buildInfo[s.build];
  const next = s.done && saved && d[s.build] > s.level ? ' · Mejora a nivel ' + roman[d[s.build]] : '';
  return `<span>${b.name} · ${s.done ? 'Pacto cumplido' : 'Pacto pendiente'}${next} · ${s.support} ayudas</span>
    ${s.part === 2 ? `<span>${esc(tapes[ship][s.tape] ?? 'Caja negra')}${saved ? '' : ' · Sin guardar'}</span>` : ''}
    ${saved && s.done && d.tapes < 3 ? '<strong>Hay otra señal en el próximo turno de esta nave.</strong>' : ''}`;
}
