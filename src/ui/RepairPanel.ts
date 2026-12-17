import {
  contactCount,
  E,
  hint,
  liveContacts,
  N,
  nextBolt,
  output,
  S,
  W,
  watts,
  type RepairBoard,
  type RepairKind,
} from '../core/maintenance';
import { audio } from '../systems/AudioManager';
import './repair.css';

const instructions: Record<RepairKind, [string, string, string, string]> = {
  drain: [
    'Saneamiento',
    'Desatascar inodoro',
    'Bombea o purga hasta alcanzar la presión marcada. Después pulsa Descargar.',
    'La válvula de seguridad ha bloqueado la descarga. Ajusta la presión.',
  ],
  circuit: [
    'Distribución',
    'Restablecer corriente',
    'Gira los contactos para unir la entrada de arriba a la izquierda con la salida de abajo a la derecha. Alimenta todas las piezas.',
    '',
  ],
  pipe: [
    'Hidráulica',
    'Cerrar la fuga',
    'Apunta las tres marcas hacia arriba. Cada volante gira también el de su derecha. Empieza por el izquierdo.',
    '',
  ],
  hull: [
    'Casco exterior',
    'Sellar la brecha',
    'Aprieta los pernos por parejas opuestas. Sigue la estrella del sello desde la luz de posición.',
    'Ese perno deformaría el parche. Busca la luz intermitente.',
  ],
  reactor: [
    'Refrigeración',
    'Purgar el reactor',
    'Activa los módulos que sumen la potencia solicitada. Vuelve a pulsar un módulo para desconectarlo.',
    'Exceso de potencia. Desconecta algún módulo.',
  ],
};

function button(i: number, name: string, content: string, cls = '', attrs = '') {
  return `<button type="button" class="part ${cls}" data-part="${i}" aria-label="${i + 1}. ${name}" ${attrs}>${content}<kbd>${i + 1}</kbd></button>`;
}
const draw = (inner: string, box = '0 0 100 100') =>
  `<svg viewBox="${box}" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">${inner}</svg>`;
const list = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');

function circuit(b: RepairBoard) {
  const live = liveContacts(b.cells);
  const directions = [
    [N, '50 0'],
    [E, '100 50'],
    [S, '50 100'],
    [W, '0 50'],
  ] as const;
  const tiles = b.cells
    .map((v, i) => {
      if (!v) return '<span class="blank"><i></i></span>';
      const path = directions
        .filter(([pin]) => pin & v)
        .map(([, end]) => `M50 50L${end}`)
        .join('');
      const pins = ['norte', 'este', 'sur', 'oeste'].filter((_, j) => v & (1 << j)).join(' y ');
      return button(
        i,
        `Contacto ${pins}${live.has(i) ? ', con corriente' : ''}`,
        draw(`
    <circle cx="50" cy="50" r="36" stroke="#69808a" stroke-dasharray="2 7" stroke-width="2"/>
    <path d="${path}" stroke="#03090e" stroke-width="20"/><path d="${path}" stroke-width="10"/>
    <circle cx="50" cy="50" r="12" fill="#19272d" stroke-width="5"/><path d="M46 54L54 46" stroke-width="3"/>`),
        live.has(i) ? 'powered' : '',
      );
    })
    .join('');
  return `<div class="relay"><i class="terminal in">IN</i>${tiles}<i class="terminal out">OUT</i></div>`;
}

function drain(b: RepairBoard) {
  const angle = (v: number) => -115 + (230 * v) / 12;
  const gauge = draw(
    `
   <circle cx="100" cy="93" r="85" fill="#172a32" stroke="#798d92" stroke-width="3"/>
   <circle cx="100" cy="93" r="77" fill="#08171d" stroke="#030c0f" stroke-width="7"/>
   <g transform="rotate(${angle(b.target)} 100 93)"><path d="M100 20V39" stroke="#63efbf" stroke-width="13"/><path d="M93 9h14l-7 8Z" fill="#7cffd2" stroke="none"/></g>
   ${list(13, (i) => `<g transform="rotate(${angle(i)} 100 93)"><path d="M100 26V${i % 2 ? 32 : 37}" stroke="${i === b.target ? '#022622' : '#a9c5cc'}" stroke-width="2"/></g>`)}
   <path d="M100 31L104 96H96Z" transform="rotate(${angle(b.cells[0])} 100 93)" fill="#ffb745" stroke-width="0"/>
   <circle cx="100" cy="93" r="8" fill="#b8c8cc" stroke="#284651" stroke-width="3"/>
   <text x="100" y="130" text-anchor="middle" fill="#f3f8f8" stroke="none" style="font: bold 22px var(--px)">${b.cells[0]} bar</text>
   <text x="100" y="149" text-anchor="middle" fill="#6ef5c6" stroke="none" style="font: bold 11px var(--px)">META · ${b.target} bar</text>`,
    '0 0 200 184',
  );
  return `<div class="pump">${gauge}<div>${button(0, 'Bombear tres bares', 'Bombear <b>+3</b>')}${button(1, 'Purgar dos bares', 'Purgar <b>−2</b>')}${button(2, 'Descargar', 'Descargar', b.target === b.cells[0] ? 'ready' : '')}</div></div>`;
}

function pipe(b: RepairBoard) {
  return `<div class="valves">${b.cells
    .map((v, i) =>
      button(
        i,
        `Volante ${i + 1} a las ${v * 3 || 12}`,
        draw(`
    <path d="M50 8L44 0H56Z" fill="#b9fff0" stroke="none"/>
    <circle cx="50" cy="53" r="38" fill="#10232a" stroke="#526870" stroke-width="6"/>
    <g transform="rotate(${v * 90} 50 53)">
     <circle cx="50" cy="53" r="31" stroke-width="7"/>
     <path d="M20 53H80M50 23V83" stroke-width="6"/>
     <circle cx="50" cy="53" r="8" fill="#08171d" stroke-width="4"/>
     <path d="M50 13V34" stroke="#fff" stroke-width="7"/>
    </g>`),
        v === 0 ? 'powered' : '',
      ),
    )
    .join('')}</div>`;
}

function hull(b: RepairBoard) {
  const next = nextBolt(b);
  return `<div class="patch">${draw(`<circle cx="50" cy="50" r="44" stroke="#6b909e" stroke-width=".8" />
    <circle cx="50" cy="50" r="25" fill="#1d353f" stroke="#55707a" stroke-width="2"/>
    ${list(3, (i) => `<path d="M50 12V88" transform="rotate(${60 * i} 50 50)" stroke-dasharray="1 3" stroke="${i === next % 3 ? '#ffc558' : '#83a4aa'}" stroke-width="1.25"/>`)}
    <path d="M44 40l8 7-5 5 10 8" stroke="#051014" stroke-width="4"/>`)}
    ${list(6, (i) => {
      const a = (i * Math.PI) / 3;
      return button(
        i,
        b.cells[i] ? 'Perno fijado' : i === next ? 'Fijar este perno' : 'Perno libre',
        draw(
          `<path d="M12 50L31 16H69L88 50L69 84H31Z" fill="#30444e" stroke-width="7"/><path d="${b.cells[i] ? 'M32 50l12 12 23-26' : 'M36 64L64 36'}" stroke-width="8"/>`,
        ),
        b.cells[i] ? 'powered' : i === next ? 'ready' : '',
        `style="left:${50 + 37 * Math.sin(a)}%;top:${50 - 37 * Math.cos(a)}%" ${b.cells[i] ? 'disabled' : ''}`,
      );
    })}</div>`;
}

function reactor(b: RepairBoard) {
  const v = output(b);
  return `<div class="bank"><div class="meter ${v > b.target ? 'over' : ''}"><strong>${v}</strong> / ${b.target} MW</div>
    <div class="segments">${list(31, (i) => `<i class="${i < v ? 'lit' : ''} ${i === b.target - 1 ? 'goal' : ''}"></i>`)}</div>
    <div class="breakers">${watts.map((n, i) => button(i, `${n} megavatios`, `<b>${n}</b><i></i>`, b.cells[i] ? 'powered' : '', `aria-pressed="${!!b.cells[i]}"`)).join('')}</div></div>`;
}

function status(b: RepairBoard) {
  const count = b.cells.filter(Boolean).length;
  switch (b.kind) {
    case 'circuit':
      return `${liveContacts(b.cells).size} de ${contactCount(b)} contactos con tensión`;
    case 'pipe':
      return `${3 - count} de 3 válvulas alineadas`;
    case 'hull':
      return `${count} de 6 pernos fijados`;
    case 'drain':
      return b.cells[0] === b.target ? 'Presión correcta · Descarga ahora' : `Presión objetivo · ${b.target} bar`;
    case 'reactor':
      return `Potencia objetivo · ${b.target} MW`;
  }
}
const diagrams = { drain, circuit, pipe, hull, reactor };
export const repairShell = `<section class="card maintenance" role="dialog" aria-modal="true" aria-labelledby="jobTitle"></section>`;
type Send = (ticket: number, revision: number, index: number) => void;

/** Representación local. El turno y la resolución de cada trabajo pertenecen al anfitrión. */
export class RepairPanel {
  private board?: RepairBoard;
  private last = -1;
  private guide = false;
  constructor(
    private el: HTMLElement,
    private send: Send,
    private practice = false,
  ) {
    el.addEventListener('click', (event) => {
      const target = (event.target as Element).closest('button');
      if (!target || target.disabled || !this.board) return;
      if (target.hasAttribute('data-guide')) {
        this.guide = !this.guide;
        this.hint();
      } else this.send(this.board.ticket, this.last, Number(target.dataset.part ?? -1));
    });
  }

  update(b: RepairBoard) {
    if (this.last === b.revision && this.board?.ticket === b.ticket) return;
    const prev = (document.activeElement as HTMLElement)?.dataset?.part;
    if (this.board) audio.sfx(b.fault ? 'error' : b.kind === 'drain' ? 'pour' : 'repair');
    this.board = b;
    this.last = b.revision;
    const [label, title, detail, error] = instructions[b.kind];
    this.el.dataset.repair = b.kind;
    this.el.dataset.revision = String(b.revision);
    this.el.innerHTML = `<header><span>USC · ${label}</span><b>${this.practice ? 'Práctica libre' : 'Turno en curso'}</b></header>
      <div class="station-grid"><div class="instrument">${diagrams[b.kind](b)}</div>
        <div class="service"><div class="eyebrow">MOP-13 / Mantenimiento</div><h2 id="jobTitle">${title}</h2>
          <p>${detail}</p><div class="readout ${b.fault ? 'bad' : ''}" role="status">${b.fault ? error : status(b)}</div>
          <div class="repair-actions"><button data-guide>Guía</button><button data-act="back">Cancelar</button></div>
          <small>1–9 · Accionar &nbsp; Esc · Salir</small>
        </div></div>`;
    this.hint();
    const parts = this.parts();
    (parts.find((el) => el.dataset.part === prev) ?? parts[0])?.focus({ preventScroll: true });
  }
  private parts() {
    return Array.from(this.el.querySelectorAll<HTMLButtonElement>('[data-part]:enabled'));
  }
  private hint() {
    const btn = this.el.querySelector<HTMLButtonElement>('[data-guide]')!;
    const index = this.guide ? hint(this.board!) : null;
    btn.setAttribute('aria-pressed', String(this.guide));
    btn.textContent = index === null ? 'Activar guía' : `Guía · Pulsa ${index + 1}`;
    this.parts().forEach((el) => el.classList.toggle('guided', Number(el.dataset.part) === index));
  }

  key(e: KeyboardEvent) {
    const key = e.key;
    if (key === 'Escape') this.el.querySelector<HTMLButtonElement>('[data-act=back]')?.click();
    else if (/^[1-9]$/.test(key)) {
      if (!e.repeat)
        this.parts()
          .find((el) => Number(el.dataset.part) === Number(key) - 1)
          ?.click();
    } else if (key.startsWith('Arrow') || key === 'Tab') {
      const buttons = Array.from(this.el.querySelectorAll<HTMLButtonElement>('button:enabled'));
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const dir = key === 'ArrowLeft' || key === 'ArrowUp' || (key === 'Tab' && e.shiftKey) ? -1 : 1;
      buttons[(i + dir + buttons.length) % buttons.length]?.focus();
    } else if (key === 'Enter' || key === ' ') {
      if (!e.repeat && this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).click();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
}
