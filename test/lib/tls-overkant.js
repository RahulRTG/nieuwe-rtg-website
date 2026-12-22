'use strict';
/* De overkant van een uitgaande TLS-verbinding: een webserver en een Redis, onder
   dezelfde TLS-opties. Net genoeg protocol om een beller te laten slagen; of er
   een verbinding komt, beslist OpenSSL. */
const https = require('node:https');
const tls = require('node:tls');
const { luister, sluit } = require('./handdruk');

async function overkant(tlsOpties) {
  const servers = {
    web: https.createServer(tlsOpties, (q, s) => { q.resume(); s.end('{"ok":true}'); }),
    redis: tls.createServer(tlsOpties, s => { s.on('error', () => {}); s.on('data', () => s.write('+PONG\r\n')); })
  };
  const poorten = {};
  const open = new Set();
  for (const [k, s] of Object.entries(servers)) {
    s.on('tlsClientError', () => {});
    s.on('connection', c => { open.add(c); c.on('close', () => open.delete(c)); });
    poorten[k] = await luister(s);
  }
  return { poorten, sluit: () => { for (const c of open) c.destroy(); return Promise.all(Object.values(servers).map(sluit)); } };
}

module.exports = { overkant };
