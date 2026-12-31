const { deflateRawSync, inflateRawSync } = require('node:zlib');

// El proceso de juego recibe números de conserje. Solo el proceso principal
// conoce las cuentas de Steam, los destinatarios y el identificador de la sala.
const limit = 1024 * 1024;
const protocol = 'mop13-1';
const activity = {
  menu: ['En la taquilla', 'At the locker'],
  workshop: ['Practicando reparaciones', 'Practising repairs'],
  lobby: ['Reuniendo a la cuadrilla', 'Assembling the crew'],
  solo: ['De guardia', 'On night duty'],
  coop: ['En un turno cooperativo', 'On a co-op shift'],
  daily: ['En la guardia diaria', 'On the daily shift'],
  report: ['Revisando el parte del turno', 'Reading the shift report'],
};

function lobbyArg(argv) {
  const pos = argv.indexOf('+connect_lobby');
  const raw = argv[pos + 1];
  if (pos < 0 || !/^[1-9]\d{15,19}$/.test(raw)) return;
  const id = BigInt(raw);
  if (id <= 0xffffffffffffffffn) return id;
}
function peer(msg, pid) {
  const clean = (s, fallback) =>
    typeof s === 'string'
      ? s
          .replace(/[\u0000-\u001f<>]/g, '')
          .trim()
          .slice(0, 16) || fallback
      : fallback;
  return {
    pid,
    host: pid === 1,
    name: clean(msg.name, 'Conserje'),
    look: { uniform: clean(msg.look?.uniform, 'amarillo'), hat: clean(msg.look?.hat, 'cap') },
  };
}

function steamRoom(api, events, notify, now = Date.now) {
  const net = api.networking;
  const me = api.localplayer.getSteamId().steamId64;
  let invite,
    pending,
    room,
    serial = 0,
    activityKey = '';
  const subscriptions = [];
  const on = (key, fn) => subscriptions.push(api.callback.register(events[key], fn));
  function status(key) {
    if (!Object.hasOwn(activity, key) || activityKey === key) return;
    try {
      api.localplayer.setRichPresence('status', activity[key][0]);
      api.localplayer.setRichPresence('steam_display', '#MOP13_' + key);
      activityKey = key;
    } catch {
      /* Reintentar una vez restablecida la conexión. */
    }
  }
  function remember(id) {
    if (typeof id !== 'bigint' || id <= 0n || id === room?.lobby.id) return;
    invite = id;
    notify({ t: 'invitation' });
  }
  function current(r) {
    return r.lobby.getOwner().steamId64 === r.owner;
  }
  function members(r) {
    return new Set(r.lobby.getMembers().map((x) => x.steamId64));
  }
  function emit(r, to, msg) {
    const raw = Buffer.from(JSON.stringify([String(r.lobby.id), msg]));
    if (raw.length > limit) throw Error('Paquete de turno demasiado grande.');
    const data = deflateRawSync(raw, { level: 1 });
    if (data.length > limit) throw Error('Paquete comprimido demasiado grande.');
    for (const id of to) {
      if (id !== me && !net.sendP2PPacket(id, net.SendType.Reliable, data)) throw Error('Error de transporte.');
    }
  }
  function others(r) {
    return [...r.peers.keys()].filter((id) => id !== me);
  }
  function leave() {
    serial++;
    pending = undefined;
    const r = room;
    room = undefined;
    if (!r) return;
    try {
      if (r.host) r.lobby.setJoinable(false);
      emit(r, r.host ? others(r) : [r.owner], { t: r.host ? 'closed' : 'bye' });
    } catch {
      /* Steam también anuncia la salida a los demás miembros. */
    }
    try {
      r.lobby.leave();
    } catch {}
  }
  function lost() {
    leave();
    notify({ t: 'closed' });
  }
  function drop(r, id) {
    const p = r.peers.get(id);
    if (!p || id === me) return;
    r.peers.delete(id);
    const msg = { ...p, t: 'peer', on: false };
    emit(r, others(r), msg);
    notify(msg);
  }
  function hostMessage(r, id, msg) {
    const known = r.peers.get(id);
    if (msg.t === 'hello' && msg.version === protocol) {
      if (!known && r.peers.size >= 4) return;
      const p = known ?? peer(msg, r.next++);
      r.peers.set(id, p);
      emit(r, [id], { t: 'room', host: false, code: 'STEAM', pid: p.pid, peers: [...r.peers.values()] });
      if (!known) {
        const joined = { t: 'peer', ...p, on: true };
        emit(
          r,
          others(r).filter((x) => x !== id),
          joined,
        );
        notify(joined);
      }
    } else if (known && msg.t === 'up' && msg.d && typeof msg.d === 'object') {
      notify({ t: 'up', from: known.pid, d: msg.d });
    } else if (known && msg.t === 'bye') drop(r, id);
  }
  function receive(r, packet) {
    const id = packet.steamId.steamId64;
    if (id === me || (!r.host && id !== r.owner) || !members(r).has(id)) return;
    let msg;
    try {
      const pair = JSON.parse(inflateRawSync(packet.data, { maxOutputLength: limit }).toString('utf8'));
      if (!Array.isArray(pair) || pair[0] !== String(r.lobby.id)) return;
      msg = pair[1];
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    if (r.host) return hostMessage(r, id, msg);
    if (msg.t === 'closed') return lost();
    if (!r.ready) {
      if (
        msg.t !== 'room' ||
        !Array.isArray(msg.peers) ||
        msg.peers.length > 4 ||
        !msg.peers.every((p) => Number.isSafeInteger(p?.pid) && p.pid > 0) ||
        new Set(msg.peers.map((p) => p.pid)).size !== msg.peers.length ||
        !msg.peers.some((p) => p.pid === 1) ||
        !Number.isSafeInteger(msg.pid) ||
        msg.pid < 2 ||
        !msg.peers.some((p) => p?.pid === msg.pid)
      )
        return;
      r.ready = true;
      notify({ t: 'room', host: false, code: 'STEAM', pid: msg.pid, peers: msg.peers.map((p) => peer(p, p.pid)) });
    } else if (msg.t === 'peer' && Number.isSafeInteger(msg.pid)) {
      notify({ ...peer(msg, msg.pid), t: 'peer', on: !!msg.on });
    } else if (msg.t === 'rx' && msg.d && typeof msg.d === 'object') notify({ t: 'rx', d: msg.d });
  }
  async function start(m) {
    if (room || pending) return;
    const host = m.t === 'create';
    const target = invite;
    if (!host && !target) return notify({ t: 'err', msg: 'Acepta primero una invitación en Steam.' });
    const nonce = ++serial;
    pending = { nonce, at: now() };
    let lobby;
    try {
      lobby = host
        ? await api.matchmaking.createLobby(api.matchmaking.LobbyType.Private, 4)
        : await api.matchmaking.joinLobby(target);
      if (pending?.nonce !== nonce) {
        if (lobby.id !== room?.lobby.id) lobby.leave();
        return;
      }
      const owner = lobby.getOwner().steamId64;
      if (host) {
        if (owner !== me || !lobby.setData('protocol', protocol)) throw Error();
      } else if (owner === me || lobby.id !== target || lobby.getData('protocol') !== protocol) throw Error();
      pending = undefined;
      const info = peer(m, 1);
      const r = (room = {
        host,
        lobby,
        owner,
        peers: new Map(),
        next: 2,
        ready: host,
        at: now(),
        check: 0,
        retry: 0,
        hello: { t: 'hello', version: protocol, name: info.name, look: info.look },
      });
      if (host) {
        r.peers.set(me, info);
        notify({ t: 'room', host: true, code: 'STEAM', pid: 1, peers: [info] });
      } else {
        if (invite === target) invite = undefined;
        net.acceptP2PSession(owner);
        tick();
      }
    } catch {
      if (nonce !== serial) return;
      if (room) leave();
      else if (lobby)
        try {
          lobby.leave();
        } catch {}
      pending = undefined;
      notify({
        t: 'err',
        msg: 'Steam no pudo abrir la sala privada. Comprueba la invitación, la versión y la conexión.',
      });
    }
  }
  function tick() {
    const r = room,
      t = now();
    if (pending && t - pending.at > 12500) {
      leave();
      notify({ t: 'err', msg: 'Steam no ha respondido a tiempo.' });
    }
    if (!r) return;
    try {
      if (t >= r.check) {
        r.check = t + 450;
        if (!current(r)) return lost();
        const active = members(r);
        if (!active.has(me)) return lost();
        if (r.host) for (const id of others(r)) if (!active.has(id)) drop(r, id);
      }
      if (!r.ready && t >= r.retry) {
        if (t - r.at > 12500) return lost();
        r.retry = t + 950;
        emit(r, [r.owner], r.hello);
      }
      // Presupuesto por pasada para no monopolizar la ventana con una ráfaga de red.
      for (let i = 0; i < 48 && room === r; ++i) {
        const size = net.isP2PPacketAvailable();
        if (!size) break;
        if (size < 0 || size > limit) return lost();
        const packet = net.readP2PPacket(size);
        if (packet) receive(r, packet);
      }
    } catch {
      lost();
    }
  }
  on('GameLobbyJoinRequested', (d) => remember(d.lobby_steam_id));
  on('P2PSessionRequest', (d) => {
    const r = room;
    if (!r) return;
    try {
      if (d.remote !== me && (r.host || d.remote === r.owner) && current(r) && members(r).has(d.remote))
        net.acceptP2PSession(d.remote);
    } catch {
      lost();
    }
  });
  on('P2PSessionConnectFail', (d) => {
    const r = room;
    if (!r) return;
    try {
      if (r.host) drop(r, d.remote);
      else if (d.remote === r.owner) lost();
    } catch {
      lost();
    }
  });
  on('SteamServersConnected', () => {
    const key = activityKey;
    activityKey = '';
    status(key);
  });
  return {
    tick,
    status,
    remember,
    hasInvitation: () => !!invite,
    handle(m) {
      if (!m || typeof m !== 'object') return;
      const r = room;
      if (m.t === 'create' || m.t === 'join') return start(m);
      if (m.t === 'bye') return leave();
      if (m.t === 'activity') return status(m.key);
      if (m.t === 'achievements') {
        try {
          api.overlay.activateDialog(api.overlay.Dialog.Achievements);
        } catch {}
        return;
      }
      if (!r) return;
      try {
        if (r.host && m.t === 'invite') r.lobby.openInviteDialog();
        else if (r.host && m.t === 'tx') {
          const to = others(r).filter((id) => m.to === 'all' || r.peers.get(id).pid === m.to);
          if (to.length) emit(r, to, { t: 'rx', d: m.d });
        } else if (!r.host && r.ready && m.t === 'up') emit(r, [r.owner], { t: 'up', d: m.d });
      } catch {
        lost();
      }
    },
    close() {
      leave();
      for (const token of subscriptions)
        try {
          token.disconnect();
        } catch {}
      for (const key of ['status', 'steam_display'])
        try {
          api.localplayer.setRichPresence(key, null);
        } catch {}
    },
  };
}
module.exports = { steamRoom, lobbyArg, activity };
