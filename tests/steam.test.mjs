import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { steamRoom, lobbyArg, activity } from '../desktop/steam.cjs';
import { inventory } from '../scripts/steam-check.mjs';
import { steamIds } from '../scripts/pc-build.mjs';
import { ico, png, helmet } from '../scripts/steam-art.mjs';

const lobbyId = 109775240000000001n;
const player = (steamId64) => ({ steamId64 });
const events = Object.fromEntries(
  ['P2PSessionRequest', 'P2PSessionConnectFail', 'GameLobbyJoinRequested', 'SteamServersConnected'].map((k, i) => [
    k,
    i,
  ]),
);
// Simula solo la interfaz nativa. El protocolo, el control de acceso y la compresión son los del cliente.
function setup() {
  const members = new Set(),
    boxes = new Map(),
    meta = new Map();
  let time = 0,
    joinable = true;
  function client(n) {
    const id = 76561198000000000n + BigInt(n);
    const queue = [],
      out = [],
      presence = [],
      accepted = [],
      dialogs = [],
      handlers = {};
    boxes.set(id, queue);
    const lobby = {
      id: lobbyId,
      getMembers: () => [...members].map(player),
      getOwner: () => player([...members][0]),
      setData(k, v) {
        meta.set(k, v);
        return true;
      },
      getData: (k) => meta.get(k),
      setJoinable(value) {
        joinable = value;
      },
      openInviteDialog: () => dialogs.push('invite'),
      leave: () => members.delete(id),
    };
    const api = {
      localplayer: { getSteamId: () => player(id), setRichPresence: (k, v) => presence.push([k, v]) },
      callback: {
        register(k, fn) {
          handlers[k] = fn;
          return { disconnect: () => delete handlers[k] };
        },
      },
      matchmaking: {
        LobbyType: { Private: 0 },
        async createLobby(type, max) {
          assert.equal(type, 0);
          assert.equal(max, 4);
          members.add(id);
          return lobby;
        },
        async joinLobby(target) {
          if (!joinable || target !== lobbyId || members.size >= 4) throw Error('sala no disponible');
          members.add(id);
          return lobby;
        },
      },
      overlay: { Dialog: { Achievements: 'badges' }, activateDialog: (dialog) => dialogs.push(dialog) },
      networking: {
        SendType: { Reliable: 2 },
        acceptP2PSession: (from) => accepted.push(from),
        sendP2PPacket(to, type, data) {
          assert.equal(type, 2);
          boxes.get(to).push({ steamId: player(id), data, size: data.length });
          return true;
        },
        isP2PPacketAvailable: () => queue[0]?.data.length ?? 0,
        readP2PPacket(size) {
          const packet = queue.shift();
          assert.equal(size, packet.data.length);
          return packet;
        },
      },
    };
    const room = steamRoom(
      api,
      events,
      (m) => out.push(m),
      () => time,
    );
    const trigger = (event, data) => handlers[events[event]](data);
    return {
      room,
      api,
      id,
      out,
      presence,
      accepted,
      dialogs,
      queue,
      trigger,
      handlers,
      lobby,
      async join() {
        trigger('GameLobbyJoinRequested', { lobby_steam_id: lobbyId });
        await room.handle({ t: 'join', name: ' <Rita> ' });
      },
    };
  }
  return { client, members, meta, advance: (ms) => (time += ms) };
}
test('El arranque con invitación conserva los 64 bits, sin aceptar rutas ni texto libre', () => {
  assert.equal(lobbyArg(['a', '+connect_lobby', String(lobbyId)]), lobbyId);
  for (const x of ['', '-1', '0', '7', '2e14', '18446744073709551616', '../foo', String(lobbyId) + 'x'])
    assert.equal(lobbyArg(['+connect_lobby', x]), undefined);
  assert.equal(lobbyArg([String(lobbyId)]), undefined);
});
test('Invitación privada, cuatro jugadores, mensajes dirigidos y partida cerrada sin migración', async () => {
  const { client, advance } = setup();
  const host = client(1),
    a = client(2),
    b = client(3),
    c = client(4),
    extra = client(5);
  await a.room.handle({ t: 'join' });
  assert.equal(a.out.at(-1).t, 'err');
  await host.room.handle({ t: 'create', name: 'Jefa' });
  assert.equal(host.out[0].host, true);
  host.room.handle({ t: 'invite' });
  assert.deepEqual(host.dialogs, ['invite']);
  for (const [i, p] of [a, b, c].entries()) {
    await p.join();
    assert.equal(p.room.hasInvitation(), false);
    host.trigger('P2PSessionRequest', { remote: p.id });
    host.room.tick();
    for (const q of [a, b, c]) q.room.tick();
    assert.equal(p.out.at(-1).pid, i + 2);
    assert.equal(p.out.at(-1).t, 'room');
    assert.equal(p.out.at(-1).peers.at(-1).name, 'Rita');
  }
  assert.deepEqual(host.accepted, [a.id, b.id, c.id]);
  assert.equal(c.out.at(-1).peers.length, 4);
  await extra.join();
  assert.equal(extra.out.at(-1).t, 'err');
  host.room.handle({ t: 'tx', to: 'all', d: { seed: 127, tarjetas: Array(250).fill('mapa') } });
  for (const p of [a, b, c]) {
    p.room.tick();
    assert.equal(p.out.at(-1).d.seed, 127);
  }
  host.room.handle({ t: 'tx', to: 3, d: { go: 1 } });
  b.room.tick();
  assert.equal(b.out.at(-1).d.go, 1);
  a.room.handle({ t: 'tx', to: 'all', d: { go: 2 } });
  assert.equal(c.queue.length + a.queue.length, 0);
  a.room.handle({ t: 'up', from: 3, d: { tool: 'mop' } });
  host.room.tick();
  assert.deepEqual(host.out.at(-1), { t: 'up', from: 2, d: { tool: 'mop' } });
  assert.ok(!JSON.stringify(host.out).includes(String(a.id)));
  b.room.handle({ t: 'bye' });
  advance(500);
  host.room.tick();
  a.room.tick();
  assert.equal(a.out.at(-1).on, false);
  assert.equal(a.out.at(-1).pid, 3);
  host.room.close();
  advance(500);
  a.room.tick();
  c.room.tick();
  for (const p of [a, c]) assert.equal(p.out.at(-1).t, 'closed');
  assert.deepEqual(host.handlers, {});
});
test('La sala descarta desconocidos, mensajes dañados, otras salas y conexiones incompatibles', async () => {
  const { client, meta, members } = setup();
  const h = client(1),
    p = client(2),
    other = client(3);
  await h.room.handle({ t: 'create' });
  await p.join();
  h.room.tick();
  p.room.tick();
  const count = h.out.length;
  h.trigger('P2PSessionRequest', { remote: other.id });
  assert.deepEqual(h.accepted, []);
  for (const [id, data] of [
    [other.id, deflateRawSync(JSON.stringify([String(lobbyId), { t: 'hello', version: 'mop13-1' }]))],
    [p.id, Buffer.from('x')],
    [p.id, deflateRawSync(Buffer.alloc(1024 * 1024 + 1))],
    [p.id, deflateRawSync(JSON.stringify(['otra sala', { t: 'up', d: { x: 1 } }]))],
  ])
    h.queue.push({ steamId: player(id), data });
  h.room.tick();
  assert.equal(h.out.length, count);
  meta.set('protocol', 'old');
  await other.join();
  assert.equal(other.out.at(-1).t, 'err');
  assert.ok(!members.has(other.id));
  h.trigger('P2PSessionConnectFail', { remote: p.id });
  assert.equal(h.out.at(-1).on, false);
  p.trigger('P2PSessionConnectFail', { remote: h.id });
  assert.equal(p.out.at(-1).t, 'closed');
});
test('Una solicitud caducada o cancelada nunca reabre la sala al terminar la llamada nativa', async () => {
  for (const expired of [true, false]) {
    const { client, advance, members } = setup(),
      h = client(1);
    let resolve;
    h.api.matchmaking.createLobby = () => new Promise((r) => (resolve = r));
    const request = h.room.handle({ t: 'create' });
    if (expired) {
      advance(13000);
      h.room.tick();
      assert.equal(h.out.at(-1).t, 'err');
    } else h.room.handle({ t: 'bye' });
    members.add(h.id);
    resolve(h.lobby);
    await request;
    assert.equal(members.size, 0);
    assert.ok(!h.out.some((m) => m.t === 'room'));
  }
});
test('La presencia solo usa estados conocidos y vuelve a enviarse tras una reconexión', () => {
  const p = setup().client(7);
  for (const key of ['__proto__', 'alias de usuario', 'lobby', 'lobby']) p.room.status(key);
  assert.deepEqual(p.presence, [
    ['status', activity.lobby[0]],
    ['steam_display', '#MOP13_lobby'],
  ]);
  p.trigger('SteamServersConnected', {});
  assert.equal(p.presence.length, 4);
  p.room.handle({ t: 'achievements' });
  assert.deepEqual(p.dialogs, ['badges']);
  p.room.close();
  assert.deepEqual(p.presence.slice(-2), [
    ['status', null],
    ['steam_display', null],
  ]);
});
test('El depot excluye perfiles, claves, archivos de prueba y marcadores de ejemplo', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mop13-depot-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of [
    'progress.json.bak',
    'settings.json',
    'steam_appid.txt',
    'debug.log',
    '.env.local',
    'cert.pfx',
    'ssfn123',
  ]) {
    const file = join(dir, name);
    writeFileSync(file, 'prueba');
    assert.throws(() => inventory(dir), /ajeno/);
    rmSync(file);
  }
  assert.throws(() => steamIds({ MOP13_APP_ID: '12', MOP13_DEPOT_ID: '480' }));
  const data = png(helmet, 256);
  assert.equal(data.readUInt32BE(16), 256);
  assert.equal(data.readUInt32BE(20), 256);
  assert.equal(ico().readUInt16LE(4), 7);
});
