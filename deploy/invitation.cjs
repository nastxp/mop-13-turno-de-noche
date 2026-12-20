'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

// El pase se genera al azar con 256 bits. Solo se publica su huella.
// Los procesos de la misma versión comparten el cupo con reservas exclusivas.
function invitation(config, directory) {
  if (!config || !/^https:\/\/[a-z\d.-]+$/.test(config.origin) ||
      !/^[0-9a-f]{64}$/.test(config.passSHA256) ||
      !Number.isInteger(config.attempts) || config.attempts < 1 || config.attempts > 500) return null;
  const digest = Buffer.from(config.passSHA256, 'hex');
  const budget = join(directory, '.mop-quota', config.passSHA256.slice(0, 16));
  const host = new URL(config.origin).host;
  function matches(pass) {
    return typeof pass === 'string' && pass.length >= 16 && pass.length <= 96 &&
      timingSafeEqual(digest, createHash('sha256').update(pass).digest());
  }
  function site(req) {
    const headers = req.headers;
    const target = headers.host?.toLowerCase().replace(/:443$/, '');
    const address = target === host;
    const source = headers.origin === undefined
      ? headers['sec-fetch-site'] === 'same-origin' || headers.referer?.startsWith(config.origin + '/') === true
      : headers.origin === config.origin;
    return { address, source };
  }
  let next = 0;
  return {
    limit: config.attempts,
    matches,
    site,
    accepts(req, pass) {
      const { address, source } = site(req);
      return address && source && matches(pass);
    },
    reserve(limit) {
      mkdirSync(budget, { recursive: true, mode: 0o700 });
      while (next < Math.min(limit, config.attempts)) {
        const slot = join(budget, String(++next));
        try {
          writeFileSync(slot, '', { flag: 'wx', mode: 0o600 });
          return true;
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
        }
      }
      return false;
    },
  };
}

module.exports = { invitation };
