'use strict';
/* Een echte TLS-handdruk tegen een echte poort, voor de toetsen van het
   TLS-beleid (server/lib/tls-beleid.js). Geen nagebootste sockets: OpenSSL aan
   beide kanten beslist of een groep, versie of suite mag. */
const tls = require('node:tls');
const x509 = require('../../server/lib/x509');
const { uitkomst } = require('../../server/lib/tls-beleid');

// Node 24 en nieuwer noemt de hybride groep bij naam; Node 22 geeft dan een leeg antwoord.
const NOEMT_GROEP = Number(process.versions.node.split('.')[0]) >= 24;
const EC = x509.selfSigned({ names: ['localhost'], cn: 'localhost' });
const RSA = x509.selfSigned({ type: 'rsa', names: ['localhost'], cn: 'localhost' });

const luister = (server, host) => new Promise((klaar, stuk) => {
  server.once('error', stuk);
  server.listen(0, host || '127.0.0.1', () => klaar(server.address().port));
});
const sluit = server => new Promise(klaar => {
  try { if (server.closeAllConnections) server.closeAllConnections(); } catch (e) {}
  server.close(() => klaar());
});

/* Een kale TLS-server met de gegeven opties. `fouten` vangt wat de SERVERkant
   zei: een client ziet bij elke weigering vrijwel dezelfde melding. */
async function serveer(opties, werk) {
  const server = tls.createServer({ cert: EC.certPem, key: EC.keyPem, ...opties }, s => { s.on('error', () => {}); s.write('hoi'); });
  const fouten = [];
  server.on('tlsClientError', e => fouten.push(e.code));
  const poort = await luister(server);
  try { return await werk(poort, fouten, server); } finally { await sluit(server); }
}

/* Een client met de gegeven opties. Geslaagd is pas geslaagd als er een byte van
   de server binnen is: in TLS 1.3 is de client eerder klaar dan de server. `zeg`
   is wat de client na de handdruk stuurt, voor een server die niet zelf begint. */
function handdruk(poort, opties, zeg) {
  return new Promise(klaar => {
    let sessie = null, uit = null, gelukt = null;
    const s = tls.connect({ host: '127.0.0.1', port: poort, servername: 'localhost', rejectUnauthorized: false, ...opties },
      () => { if (zeg) s.write(zeg); });
    const eind = r => { if (uit) return; uit = gelukt ? { ...gelukt, sessie } : r; s.destroy(); klaar(uit); };
    s.setTimeout(8000, () => eind({ ok: false, code: 'ETIMEDOUT' }));
    s.on('session', x => { sessie = x; });
    s.on('error', e => eind({ ok: false, code: e.code || '', tekst: String(e.message) }));
    s.on('close', () => eind({ ok: false, code: 'GESLOTEN' }));
    s.once('data', () => {
      gelukt = { ok: true, ...uitkomst(s), suite: s.getCipher().name, hervat: s.isSessionReused(),
        cn: (s.getPeerCertificate().subject || {}).CN };
      setTimeout(eind, 20);   // het sessieticket komt los van de eerste byte
    });
  });
}

module.exports = { NOEMT_GROEP, EC, RSA, luister, sluit, serveer, handdruk };
