const { join } = require('node:path');
const { mkdirSync, readFileSync, renameSync, writeFileSync, statSync } = require('node:fs');
const limit = 1024 * 1024;

function isProgress(data) {
  return (
    data?.version === 2 &&
    Number.isSafeInteger(data.night) &&
    data.night >= 1 &&
    Number.isSafeInteger(data.credits) &&
    data.credits >= 0 &&
    Array.isArray(data.achievements) &&
    data.achievements.every((id) => typeof id === 'string')
  );
}

function read(file, progress = true) {
  try {
    if (statSync(file).size > limit) return false;
    const value = JSON.parse(readFileSync(file, 'utf8'));
    if (progress && Number(value?.version) > 2) throw Error('Este perfil requiere una versión más reciente de MOP-13.');
    return (progress ? isProgress(value) : value && typeof value === 'object' && !Array.isArray(value)) ? value : false;
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    if (e instanceof SyntaxError) return false;
    throw e;
  }
}

function atomic(file, text) {
  const temp = file + '.tmp';
  writeFileSync(temp, text, { encoding: 'utf8', mode: 0o600, flush: true });
  renameSync(temp, file);
}

// El proceso de juego nunca elige rutas, perfiles ni nombres de API de Steam.
function openProfile(root, { appId, catalog }, init = () => require('steamworks.js').init()) {
  let profile = 'local';
  let steam;
  if (appId !== null) {
    if (!Number.isSafeInteger(appId) || appId <= 0 || appId > 0xffffffff) throw Error('App ID no válido.');
    steam = init();
    profile = String(steam.localplayer.getSteamId().steamId64);
    if (steam.utils.getAppId() !== appId || !/^[1-9]\d{16}$/.test(profile))
      throw Error('Comprueba la cuenta y abre MOP-13 desde tu biblioteca de Steam.');
  }
  const done = new Set();
  function unlock(ids) {
    if (!steam) return;
    for (const id of new Set(ids)) {
      if (done.has(id) || !Object.hasOwn(catalog, id)) continue;
      const api = catalog[id];
      try {
        if (steam.achievement.isActivated(api) || steam.achievement.activate(api)) done.add(id);
      } catch {
        // Reintento al guardar o volver a entrar. El progreso local ya está a salvo.
      }
    }
  }
  const dir = join(root, 'MOP-13', 'Profiles', profile);
  mkdirSync(dir, { recursive: true });
  const primary = join(dir, 'progress.json');
  const backup = primary + '.bak';
  const options = join(dir, 'settings.json');
  let progress = read(primary);
  const damaged = progress === false;
  if (!progress) {
    const previous = read(backup);
    if (!previous && (damaged || previous === false))
      throw Error('No se pudo recuperar el progreso. Se conservan los archivos de ' + dir);
    if (previous) {
      progress = previous;
      atomic(primary, JSON.stringify(progress));
    }
  }
  let settings = read(options, false) || {};
  if (progress) unlock(progress.achievements);
  return {
    load() {
      return { local: !steam, data: progress ? JSON.stringify({ ...progress, settings }) : null };
    },
    save(text) {
      if (typeof text !== 'string' || Buffer.byteLength(text) > limit) return false;
      const { settings: nextOptions, ...next } = JSON.parse(text);
      if (!isProgress(next) || !nextOptions || typeof nextOptions !== 'object' || Array.isArray(nextOptions))
        return false;
      const prefs = JSON.stringify(nextOptions);
      if (prefs !== JSON.stringify(settings)) {
        atomic(options, prefs);
        settings = nextOptions;
      }
      const payload = JSON.stringify(next);
      if (payload !== JSON.stringify(progress)) {
        if (progress) atomic(backup, JSON.stringify(progress));
        atomic(primary, payload);
        progress = next;
      }
      unlock(next.achievements);
      return true;
    },
  };
}

module.exports = { openProfile };
