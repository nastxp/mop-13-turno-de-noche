import { fleet } from '../data/fleet';
import { esc } from '../core/util';
import { saves } from '../systems/SaveManager';
import { mp, DESKTOP, steam } from '../net/Net';
import './title.css';

// Siluetas de 16 × 16 que siguen la cuadrícula del logotipo.
const paths = {
  story: 'M3 1h2v1h2v2h2v1h2v2h2v2h-2v2H9v1H7v2H5v1H3z',
  exit: 'M2 1h8v2H4v10h6v2H2zM11 4l5 4-5 4V9H6V7h5z',
  mp: 'M3 2h5v5H3zM10 3h4v4h-4zM2 9h7v1h1v4H0v-3h1v-1h1zM11 9h3v1h1v1h1v3h-4v-4h-1z',
  modes: 'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM11 9h2v2h2v2h-2v2h-2v-2H9v-2h2z',
  profile: 'M3 1h10v2h2v12H1V3h2zM5 3v2h6V3zM6 7v3h4V7zM4 13h8v-1h-1v-1H5v1H4z',
  options: 'M6 0h4v2h2V1h2v2h1v2h-1v1h2v4h-2v2h1v1h-1v2h-2v-1h-2v2H6v-2H4v1H2v-2H1v-1h1v-2H0V6h2V4H1V3h1V1h2v1h2zM6 5v1H5v4h1v1h4v-1h1V6h-1V5z',
  help: 'M4 1h8v1h2v2h1v8h-1v2h-2v1H4v-1H2v-2H1V4h1V2h2zM5 4v3h2V5h2v2H7v3h2V9h2V4zM7 11v2h2v-2z',
  seed: 'M3 1h10v2h2v10h-2v2H3v-2H1V3h2zM4 4v2h2V4zM10 4v2h2V4zM7 7v2h2V7zM4 10v2h2v-2zM10 10v2h2v-2z',
};

function glyph(id: keyof typeof paths) {
  return `<svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd"><path d="${paths[id]}"/></svg>`;
}

export function titleScreen(night: string, seed: string) {
  const d = saves.data;
  const code = mp.session?.code;
  const xp = saves.xpForLevel(d.level);
  const action = (id: keyof typeof paths, title: string, line = '') =>
    `<button data-act="${id}" class="${id === 'story' ? 'primary' : ''}">${glyph(id)}
      <span>${title}${line ? `<small>${esc(line)}</small>` : ''}</span></button>`;

  return `<main class="title-screen">
    <div class="title-content">
      <header>
        <h1>MOP<span>-13</span></h1>
        <div class="night-title">Turno de noche${DESKTOP ? ' · PC' : ''}</div>
      </header>
      <nav aria-label="Menú principal">
        ${action('story', 'Historia', `Noche ${String(d.night).padStart(2, '0')} · ${night}`)}
        ${action('mp', 'Multijugador', code ? (steam ? 'Volver a la sala privada' : `Volver a la sala ${code}`) : (steam ? (steam.invited() ? 'Invitación pendiente' : 'Steam · Hasta 4 jugadores') : 'Cooperativo · Hasta 4 jugadores'))}
        ${action('modes', 'Más modos')}
        ${action('profile', 'Mi conserje')}
        ${action('options', 'Opciones')}
        ${action('help', 'Cómo jugar')}
      </nav>
      <button class="ship-choice" data-act="fleet">
        <span>Nave</span><strong>${fleet[d.settings.ship].name}</strong><small>${fleet[d.settings.ship].type}</small><b aria-hidden="true">›</b>
      </button>
      <div class="flight">
        <label class="camera-select">Vista
          <select aria-label="Vista de juego" data-k="camera">
            ${Object.entries({ deck: 'Cubierta 3D', pov: 'POV · Primera persona' })
              .map(([key,label]) => `<option value="${key}" ${key===d.settings.view?'selected':''}>${label}</option>`).join('')}
          </select>
        </label>
        <label class="seed-row">Semilla
        <input data-k="seed" maxlength="12" placeholder="Aleatoria" value="${esc(seed)}" spellcheck="false" autocomplete="off">
        </label>
      </div>
      <footer>
        <span>Nivel ${d.level}</span>
        <progress value="${d.xp}" max="${xp}" aria-label="Experiencia"></progress>
        ${d.xp}/${xp} XP
        <b>${d.credits} CR</b>
      </footer>
      ${DESKTOP ? `<div class="pc-row"><span>F11 · Pantalla completa</span>${action('exit', 'Salir al escritorio')}</div>` : ''}
      <div class="pad-keys">A Aceptar · B Volver · LB / RB Recorrer menú</div>
    </div>
  </main>`;
}
