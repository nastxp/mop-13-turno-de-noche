import type { GameScene } from '../scenes/GameScene';
import type { Creature } from '../entities/Creature';
import type { Crew } from '../entities/Crew';
import type { Player } from '../entities/Player';
import type { Move, Offer } from '../core/adviser';
import { twin } from '../core/twinDoors';

export interface Option {
  actor: Crew | Creature;
  target: Player | Creature | Crew;
  offer: Offer;
  priority: number;
  caption?: string;
  delivery?: { ally: Crew; target: Player };
  run: () => boolean;
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lastDodge = new WeakMap<Creature, number>();
export function visible(w: GameScene, a: Point, b: Point) {
  const count = Math.ceil(distance(a, b) / 4);
  for (let i = 1; i < count; i++)
    if (w.map.isSolidPx(a.x + ((b.x - a.x) * i) / count, a.y + ((b.y - a.y) * i) / count)) return false;
  return true;
}
export function opportunities(w: GameScene, vacuum: number, spray: number, waiting: boolean) {
  const out: Option[] = [];
  if (w.ship.zeroG || w.emerg.partyT > 0) return out;
  const players = w.players.filter((p) => p.active && !p.dead && !p.hidden);
  const fauna = w.creatures.filter(
    (c) =>
      c.alive &&
      !c.hidden &&
      !c.stunned &&
      ['wander', 'seek', 'chase', 'eat'].includes(c.state) &&
      !c.lungeT &&
      !c.windupT &&
      c !== w.bosses.glorp,
  );
  const safe = w.watch.data.pace !== 'respiro' && !w.rules.has('zen');
  for (const c of w.crew) {
    if (
      !c.available ||
      c.hidden ||
      c.isGuest ||
      c.prof === 'inspector' ||
      !['idle', 'walk'].includes(c.state) ||
      c.frozenT > 0 ||
      c.foamedT > 0 ||
      c.disease ||
      c.slugT > 0 ||
      c.sleepwalkT > 0 ||
      c.rageT > 0
    )
      continue;
    const room = c.room();
    if (!room) continue;
    const bond = Math.min(100, Math.max(0, Math.round(c.relation)));
    const offer = (action: Move, t: Point): Offer => ({
      role: c.prof,
      room,
      action,
      bond,
      distance: Math.ceil(distance(c, t) / 16),
    });
    const foe = fauna.find(
      (f) => w.map.roomAtPx(f.x, f.y) === room && distance(c, f) < 92 && visible(w, c, f),
    );
    if (foe && c.prof !== 'seguridad' && c.organic && c.fear < 42) {
      out.push({
        actor: c,
        target: foe,
        offer: offer('avisar', foe),
        priority: c.health < 35 ? 102 : 74,
        caption: c.name + ' ha dado la alarma en ' + w.map.room(room).name + '.',
        run() {
          c.startFlee('creature');
          return c.state === 'flee';
        },
      });
      continue;
    }
    const pressure = w.emerg.pressure;
    if (pressure && pressure.pipe.room === room && c.sayCd <= 0 && ['cientifica', 'robot', 'ingeniero'].includes(c.prof)) {
      const p = players.find(p => w.map.roomAtPx(p.x, p.y) === room && visible(w, c, p));
      if (p) {
        const line = pressure.pipe.frozenT > w.t ? 'El hielo nos da tiempo. Repara la tubería.'
          : w.watch.knows(c) ? 'Te cubro. Usa el pulverizador de frío en la fuga.'
          : c.prof === 'robot' ? 'Riesgo eléctrico. Aplica frío a la tubería.' : '¡Congela el escape antes de que alcance el panel!';
        out.push({ actor: c, target: p, offer: offer('avisar', p), priority: 87,
          caption: c.name + ' · ' + line, run() { c.say(line, true); return true; } });
      }
    }
    if (waiting || c.angerUntil > w.t || c.relation < 30 || w.emerg.roomThreat(room) > 0 || c.fear > 30) continue;
    for (const p of players) {
      if (w.map.roomAtPx(p.x, p.y) !== room || distance(c, p) > 100 || !visible(w, c, p)) continue;
      const help = (move: Move, priority: number, line: string) => {
        out.push({
          actor: c,
          target: p,
          offer: offer(move, p),
          priority: priority + bond / 25 - distance(c, p) / 50,
          delivery: { ally: c, target: p },
          run() {
            if (!c.goNear(p.x, p.y, true)) return false;
            c.releaseSpot();
            c.activity = null;
            c.state = 'walk';
            c.say(w.watch.knows(c) ? 'Te debo una. ¡Voy!' : line, true);
            return true;
          },
        });
      };
      if (c.prof === 'medica' && p.hp < p.maxHp * 0.8)
        help('curar', p.hp < 40 ? 110 : 94, 'Quédate cerca. Traigo el botiquín.');
      if (
        (c.prof === 'ingeniero' || c.prof === 'robot') &&
        [p.tools.fregona, p.tools.aspiradora].some((t) => t.charge > t.cap * 0.64 && !t.broken)
      ) {
        help('descargar', 69, c.organic ? 'Te cambio el depósito.' : 'Iniciando trasvase. No te agites.');
      }
      if (p.isLocal && p.stamina < 40 && (c.prof === 'cocinero' || w.watch.knows(c)))
        help('relevar', 56, 'Un segundo. Traigo café.');
      if (w.t > 18 && c.sayCd <= 0 && ['capitan', 'cientifica', 'robot'].includes(c.prof)) {
        const match = w.map.rooms.find(
          (r) => r.slot >= 0 && w.pairs.level(r.slot) < 2 && w.pairs.level(twin(r.slot)) === 2,
        );
        if (match) {
          const line = `${match.def!.short} nos da ${match.slot < 4 ? 'Turbo' : 'Agarre'}. ¿La haces tú?`;
          out.push({
            actor: c,
            target: p,
            offer: offer('guiar', p),
            priority: 24 + bond / 25,
            caption: c.name + ' · ' + line,
            run() {
              c.say(line, true);
              return true;
            },
          });
        }
      }
    }
  }
  if (!safe) return out;
  for (const f of fauna) {
    if (f.packRole || f.rageT > 0 || (f.state === 'eat' && f.species !== 'rata')) continue;
    const room = w.map.roomAtPx(f.x, f.y);
    if (!room) continue;
    for (const p of players) {
      const dist = distance(f, p);
      if (dist < 28 || dist > 100 || w.map.roomAtPx(p.x, p.y) !== room || !visible(w, f, p)) continue;
      const rat = f.species === 'rata' || f.species === 'babosa';
      const exposed =
        p.using &&
        ((p.tool === 'aspiradora' && vacuum >= 4) ||
          (['espuma', 'crio', 'desinfectante'].includes(p.tool) && spray >= 4));
      const trap = w.traps.some((t) => !t.caught && distance(t, f) < 38 && visible(w, f, t));
      const hunter = ['invasor', 'rogue', 'glorp'].includes(f.species) && f.aggressive && f.state === 'chase';
      if (!(rat && (exposed || trap)) && !(hunter && exposed && dist > 45)) continue;
      const left = p.aim.x * (f.y - p.y) - p.aim.y * (f.x - p.x) >= 0 ? 1 : -1;
      const nx = (f.x - p.x) / dist,
        ny = (f.y - p.y) / dist,
        offset = rat ? 19 : -12;
      // Una salida lateral transitable. Nunca cambiar la posición ni alterar el daño del ataque.
      // En los pasillos estrechos basta con apartarse una casilla.
      sidestep: for (const stride of [31, 16])
        for (const side of lastDodge.get(f) === left ? [-left, left] : [left, -left]) {
          const tx = Math.floor((f.x + nx * offset - ny * side * stride) / 16);
          const ty = Math.floor((f.y + ny * offset + nx * side * stride) / 16);
          const tile = w.map.tileCenter(tx, ty);
          if (
            !w.map.isWalkable(tx, ty) ||
            w.map.roomAtPx(tile.x, tile.y) !== room ||
            !visible(w, f, tile) ||
            w.emerg.fireAt(tx, ty) ||
            w.dirt.near(tile.x, tile.y, 13).some(d => d.electrified) ||
            w.traps.some((t) => !t.caught && distance(t, tile) < 23)
          )
            continue;
          out.push({
            actor: f,
            target: p,
            offer: {
              action: rat ? 'esquivar' : 'flanquear',
              room,
              role: f.species,
              bond: 0,
              distance: Math.ceil(dist / 16),
            },
            priority: rat ? 58 : 62,
            caption: rat
              ? 'La plaga esquiva tus herramientas. Prueba a cambiar de ángulo.'
              : 'Movimiento lateral en ' + w.map.room(room).name + '.',
            run() {
              if (!f.sidestepping(tx, ty)) return false;
              lastDodge.set(f, side);
              w.soundAt(rat ? 'skitter' : 'stalk', f.x, f.y, .7, rat ? .23 : .87);
              return true;
            },
          });
          break sidestep;
        }
    }
  }
  return out;
}
