'use strict';
/* DE SERVERKANT VAN EEN POSTGRESQL-LOGIN, eerlijk of vals. Een toets schrijft zijn
   server als een verhaal: `stuur` een loginstap, `lees` wat de client terugzegt.
   `scram` is de echte serverkant van SCRAM-SHA-256 (RFC 5802), los geschreven van
   de client: ze rekent het bewijs na en weigert op dezelfde gronden als PostgreSQL. */
const crypto = require('node:crypto');
const net = require('node:net');
const { pgBericht, pgTlsServer } = require('./pg-tls');
const { luister } = require('./handdruk');

const STAP = { goed: 0, klaretekst: 3, md5: 5, sasl: 10, vervolg: 11, eind: 12 };
const WACHTWOORD = 'het-geheim-van-de-database';

function verhaal(sok, werk, gehoord) {
  let buf = Buffer.alloc(0), startup = true; const klaar = [], wacht = [];
  const uit = m => { if (wacht.length) wacht.shift()(m); else klaar.push(m); };
  sok.on('error', () => {}); sok.on('close', () => uit(null));
  sok.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      const kop = startup ? 0 : 1;                       // het startbericht heeft geen letter
      if (buf.length < kop + 4 || buf.length < kop + buf.readInt32BE(kop)) return;
      const eind = kop + buf.readInt32BE(kop), inhoud = buf.subarray(kop + 4, eind);
      buf = buf.subarray(eind);
      if (startup) { startup = false; uit(inhoud); } else { gehoord.push(Buffer.from(inhoud)); uit(inhoud); }
    }
  });
  const s = {
    lees: () => klaar.length ? Promise.resolve(klaar.shift()) : new Promise(r => wacht.push(r)),
    ruw: (type, inhoud) => sok.write(pgBericht(type, inhoud || Buffer.alloc(0))),
    stuur: (stap, inhoud) => { const n = Buffer.alloc(4); n.writeInt32BE(STAP[stap]); s.ruw('R', Buffer.concat([n, Buffer.from(inhoud || '')])); },
    gereed: () => s.ruw('Z', Buffer.from('I')),
    fout: tekst => { s.ruw('E', Buffer.from('SFATAL\0C28P01\0M' + tekst + '\0\0')); sok.end(); }
  };
  s.scram = async ({ biedt = ['SCRAM-SHA-256'], kan = biedt, cert, zonderBewijs, valsBewijs } = {}) => {
    const hmac = (k, t) => crypto.createHmac('sha256', k).update(t).digest(), sha = b => crypto.createHash('sha256').update(b).digest();
    s.stuur('sasl', biedt.join('\0') + '\0\0');
    const eerste = await s.lees(); if (!eerste) return null;
    const naam = eerste.toString('utf8', 0, eerste.indexOf(0)), tekst = eerste.toString('utf8', eerste.indexOf(0) + 5);
    const kop = tekst.split(',', 1)[0], kaal = tekst.slice(kop.length + 2), plus = naam.endsWith('-PLUS');
    if (kop === 'y' && kan.includes('SCRAM-SHA-256-PLUS')) { s.fout('SCRAM channel binding negotiation error'); return { naam, kop }; }
    if (plus !== kop.startsWith('p=')) { s.fout('malformed SCRAM message'); return { naam, kop }; }
    const zout = crypto.randomBytes(16), nonce = kaal.split('r=')[1] + crypto.randomBytes(9).toString('base64');
    const antwoord = 'r=' + nonce + ',s=' + zout.toString('base64') + ',i=4096';
    s.stuur('vervolg', antwoord);
    const slot = String(await s.lees()), zonder = slot.slice(0, slot.lastIndexOf(',p='));
    const salted = crypto.pbkdf2Sync(WACHTWOORD, zout, 4096, 32, 'sha256'), alles = kaal + ',' + antwoord + ',' + zonder;
    const clientKey = hmac(salted, 'Client Key'), handtekening = hmac(sha(clientKey), alles);
    const bewijs = Buffer.from(slot.slice(zonder.length + 3), 'base64').map((b, i) => b ^ handtekening[i]);
    const bind = Buffer.concat([Buffer.from(kop + ',,'), plus ? sha(cert) : Buffer.alloc(0)]).toString('base64');
    if (!bewijs.equals(clientKey) || zonder !== 'c=' + bind + ',r=' + nonce) { s.fout('password authentication failed'); return { naam, kop }; }
    if (!zonderBewijs) s.stuur('eind', 'v=' + (valsBewijs ? crypto.randomBytes(32) : hmac(hmac(salted, 'Server Key'), alles)).toString('base64'));
    s.stuur('goed'); s.gereed();
    return { naam, kop, goed: true };
  };
  sok.verhaal = werk(s).catch(() => {});
}

/* `tls` is { cert, key }; zonder draait hij onversleuteld. `gehoord` is alles wat de
   client na zijn startbericht heeft gestuurd, letterlijk. */
async function valseDatabase(werk, tls) {
  const gehoord = [], open = new Set();
  const neem = sok => { open.add(sok); verhaal(sok, werk, gehoord); };
  if (tls) { const s = await pgTlsServer(tls.cert, tls.key, null, neem); return { poort: s.port, gehoord, sluit: s.sluit }; }
  const server = net.createServer(neem), poort = await luister(server);
  return { poort, gehoord, sluit: () => { for (const s of open) s.destroy(); return new Promise(r => server.close(r)); } };
}

module.exports = { valseDatabase, WACHTWOORD };
