'use strict';
/* De overkant van een uitgaande TLS-verbinding: een webserver, een Redis en een
   mailserver (met TLS vanaf de eerste byte, en met STARTTLS), alle vier onder
   dezelfde TLS-opties. Net genoeg protocol om een beller te laten slagen; of er
   een verbinding komt, beslist OpenSSL. */
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const { luister, sluit } = require('./handdruk');

function mailGesprek(sok, opwaarderen) {
  let rest = '', inBericht = false;
  sok.on('error', () => {});
  sok.on('data', d => {
    rest += d;
    for (let i; (i = rest.indexOf('\r\n')) >= 0;) {
      const regel = rest.slice(0, i); rest = rest.slice(i + 2);
      if (inBericht) { if (regel === '.') { inBericht = false; sok.write('250 ok\r\n'); } continue; }
      if (/^EHLO/i.test(regel)) sok.write(opwaarderen ? '250-ik\r\n250 STARTTLS\r\n' : '250 ik\r\n');
      else if (/^STARTTLS/i.test(regel)) { sok.removeAllListeners('data'); return sok.write('220 toe maar\r\n', () => opwaarderen(sok)); }
      else if (/^DATA/i.test(regel)) { inBericht = true; sok.write('354 zeg het maar\r\n'); }
      else sok.write(/^QUIT/i.test(regel) ? '221 dag\r\n' : '250 ok\r\n');
    }
  });
}

/* `plat: true` is een mailserver die geen STARTTLS aanbiedt; `zwijgt: true` een
   die na de handdruk niets meer zegt. */
async function overkant(tlsOpties, { plat, zwijgt } = {}) {
  const na = s => zwijgt ? s.on('error', () => {}) : mailGesprek(s);
  const servers = {
    web: https.createServer(tlsOpties, (q, s) => { q.resume(); s.end(JSON.stringify({ ok: true, ontvangst: 'x', tekst: 'KVK '.repeat(300) })); }),
    redis: tls.createServer(tlsOpties, s => { s.on('error', () => {}); s.on('data', () => s.write('+PONG\r\n')); }),
    smtps: tls.createServer(tlsOpties, s => { s.write('220 hoi\r\n'); mailGesprek(s); }),
    smtp: net.createServer(s => { s.write('220 hoi\r\n'); mailGesprek(s, plat ? null : sok => na(new tls.TLSSocket(sok, { isServer: true, ...tlsOpties }))); })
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
