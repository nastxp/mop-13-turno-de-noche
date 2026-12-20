'use strict';
const { timingSafeEqual } = require('node:crypto');
const { lstatSync, readFileSync } = require('node:fs');
const { basename, dirname, join } = require('node:path');
const { parseEnv } = require('node:util');

// Solo en el proceso de aplicación. Hostinger puede aportar la configuración
// directamente o en el .env privado de la versión Node activa.
function runtimeConfig(env, directory) {
  const keys = ['OPENAI_API_KEY', 'MOP_AI_PILOT', 'MOP_AI_CALLS', 'MOP_AI_MODEL'];
  const settings = Object.fromEntries(keys.map(key => [key, env[key]]));
  const root = basename(directory) === 'deploy' ? dirname(directory) : directory;
  if (basename(root) !== 'nodejs' || typeof parseEnv !== 'function') return settings;
  for (const dir of new Set([root, directory])) {
    const file = join(dir, '.env');
    try {
      const fileInfo = lstatSync(file);
      if (!fileInfo.isFile() || fileInfo.size > 256 * 1024) continue;
      const parsed = parseEnv(readFileSync(file, 'utf8'));
      for (const key of keys) {
        if (settings[key] === undefined || (key === 'OPENAI_API_KEY' && !settings[key].trim())) {
          settings[key] = parsed[key];
        }
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('MOP-13 · No se pudo leer la configuración privada de Node.');
    }
  }
  return settings;
}
const rooms = [
  'puente',
  'comedor',
  'banos',
  'laboratorio',
  'ingenieria',
  'dormitorios',
  'enfermeria',
  'hidroponico',
  'pasillo',
];
const crew = [
  'capitan',
  'cientifica',
  'ingeniero',
  'cocinero',
  'turista',
  'medica',
  'robot',
  'seguridad',
  'diplomatico',
  'paranoico',
  'contrabandista',
];
const actors = {
  curar: ['medica'],
  guiar: ['capitan', 'cientifica', 'robot'],
  descargar: ['ingeniero', 'robot'],
  relevar: crew,
  avisar: crew,
  flanquear: ['invasor', 'glorp', 'rogue'],
  esquivar: ['rata', 'babosa'],
};
const integer = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const exact = (obj, keys) =>
  obj &&
  typeof obj === 'object' &&
  !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length &&
  keys.every((k) => Object.hasOwn(obj, k));
function valid(f) {
  return (
    exact(f, [
      'pressure',
      'health',
      'hull',
      'threat',
      'pests',
      'gravity',
      'vacuum',
      'spray',
      'pairs',
      'actions',
    ]) &&
    ['calma', 'pulso', 'respiro'].includes(f.pressure) &&
    typeof f.gravity === 'boolean' &&
    ['health', 'hull', 'threat', 'pests', 'vacuum', 'spray'].every((k) => integer(f[k], 100)) &&
    integer(f.pairs, 4) &&
    Array.isArray(f.actions) &&
    f.actions.length >= 2 &&
    f.actions.length <= 6 &&
    f.actions.every(
      (a) =>
        exact(a, ['action', 'role', 'room', 'bond', 'distance']) &&
        typeof a.action === 'string' &&
        Object.hasOwn(actors, a.action) &&
        actors[a.action].includes(a.role) &&
        rooms.includes(a.room) &&
        integer(a.bond, 100) &&
        integer(a.distance, 12),
    )
  );
}
function requestBody(model, frame) {
  return {
    model,
    store: false,
    reasoning: { effort: 'none' },
    max_output_tokens: 80,
    instructions:
      'Elige el siguiente gesto de la tripulación o maniobra de una criatura de MOP-13. El índice choice empieza en cero. Prioriza curar y proteger cuando hay peligro o toca respiro. Con calma y salud alta, intercala flanqueos y evasión de las ratas si han visto uso repetido de aspiradora (vacuum) o espray (spray). Desempata por cercanía y confianza (bond). Usa tono amable en apuros y seco para humor si hay calma.',
    input: JSON.stringify(frame),
    text: {
      format: {
        type: 'json_schema',
        name: 'turno',
        strict: true,
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['choice', 'tone'],
          properties: {
            choice: { type: 'integer', enum: frame.actions.map((_, i) => i) },
            tone: { type: 'string', enum: ['seco', 'amable'] },
          },
        },
      },
    },
  };
}
function createAdviser(env = process.env, request = fetch, report = () => {}, invitation = null) {
  const model = env.MOP_AI_MODEL || 'gpt-6-luna';
  const secret = env.MOP_AI_PILOT?.trim() || '';
  // La configuración del operador tiene prioridad. Un valor inválido nunca
  // permite recurrir al pase del despliegue.
  const invite = env.MOP_AI_PILOT === undefined ? invitation : null;
  const limit = Number(env.MOP_AI_CALLS ?? invite?.limit);
  // Solo nombres de variables en el registro privado del servidor. Nunca claves ni pases.
  const invalid = [];
  if (!env.OPENAI_API_KEY?.trim()) invalid.push('OPENAI_API_KEY');
  if (!invite && (secret.length < 16 || secret.length > 96 ||
      /^sk-/i.test(secret) || secret === env.OPENAI_API_KEY?.trim())) {
    invalid.push('MOP_AI_PILOT');
  }
  if (!['gpt-6-luna', 'gpt-6.1-terra'].includes(model)) invalid.push('MOP_AI_MODEL');
  if (!integer(limit, 500) || limit < 1) invalid.push('MOP_AI_CALLS');
  const enabled = invalid.length === 0;
  if (!enabled) report('MOP-13 · Piloto IA desactivado. Revisa ' + invalid.join(', '));
  let left = limit,
    next = 0,
    busy = false;
  return async function adviser(req, res) {
    const reply = (status, data = {}) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(data));
    };
    // Un pase del operador válido también puede comprobar la configuración.
    // Nunca se compara contra un pase vacío o una clave de proveedor.
    if (!invite && invalid.includes('MOP_AI_PILOT')) return reply(503);
    if (
      req.method !== 'POST' ||
      !(req.headers['content-type'] || '').match(/^application\/json(?:;|$)/i) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return reply(403);
    if (Number(req.headers['content-length']) > 4096) return reply(413);
    let args;
    try {
      let size = 0;
      const parts = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) return reply(413);
        parts.push(chunk);
      }
      args = JSON.parse(Buffer.concat(parts).toString('utf8'));
    } catch {
      return reply(400);
    }
    const authorized = invite
      ? invite.accepts(req, args?.pass)
      : typeof args?.pass === 'string' &&
        Buffer.byteLength(args.pass) === Buffer.byteLength(secret) &&
        timingSafeEqual(Buffer.from(args.pass), Buffer.from(secret));
    if (!authorized && invite && args?.check === true && invite.matches(args.pass)) {
      return reply(403, { error: 'origin', ...invite.site(req) });
    }
    if (!authorized) return reply(enabled ? 401 : 503);
    if (!enabled) return reply(503, { missing: invalid });
    if (args.check === true && exact(args, ['pass', 'check'])) {
      return reply(200, { model, limit: invite ? Math.min(invite.limit, limit) : limit });
    }
    if (!valid(args.frame)) return reply(400);
    if (busy || left <= 0 || Date.now() < next) return reply(429);
    if (invite) {
      try {
        if (!invite.reserve(limit)) return reply(429);
      } catch {
        report('MOP-13 · No se pudo reservar el cupo privado. Consulta cancelada.');
        return reply(503, { error: 'quota_storage' });
      }
    }
    left--;
    busy = true;
    next = Date.now() + 5000;
    try {
      const r = await request('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody(model, args.frame)),
        redirect: 'error',
        signal: AbortSignal.timeout(1900),
      });
      if (!r.ok) {
        report('MOP-13 · El proveedor de IA devolvió HTTP ' + r.status);
        res.setHeader('X-MOP-Adviser', 'provider-' + r.status);
        return reply(502);
      }
      const data = await r.json();
      const parts = data.output?.filter((x) => x.type === 'message').flatMap((x) => x.content);
      if (data.status !== 'completed' || parts?.length !== 1 || parts[0]?.type !== 'output_text')
        return reply(502);
      const vote = JSON.parse(parts[0].text);
      if (
        !exact(vote, ['choice', 'tone']) ||
        !integer(vote.choice, args.frame.actions.length - 1) ||
        !['seco', 'amable'].includes(vote.tone)
      )
        return reply(502);
      return reply(200, { choice: vote.choice, tone: vote.tone });
    } catch (error) {
      res.setHeader('X-MOP-Adviser', error?.name === 'TimeoutError' ? 'timeout' : 'unavailable');
      return reply(502);
    } finally {
      busy = false;
    }
  };
}
module.exports = { createAdviser, runtimeConfig };
