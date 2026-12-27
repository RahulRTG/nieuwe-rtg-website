'use strict';
/* DE IMAP-POORT ZONDER SLEUTEL. Over zo'n lijn gaat de apparaatsleutel in leesbare
   tekst, en die opent een postvak een half jaar tot een jaar lang. Vanaf deze machine
   mag dat (een doorgeefluik met TLS), vanaf een andere niet. Echte sockets; alleen het
   adres van de overkant is opgegeven, want een toets heeft maar een machine. */
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const tls = require('node:tls');
const { EC, sluit } = require('./lib/handdruk');
const { vrijePoortReeks } = require('./helper');

const SLEUTEL = 'apparaatsleutel-van-het-lid';

/* Een gesprek over een echte verbinding: stuurt de regels een voor een en geeft het
   antwoord per regel terug. `peer` is waar de client vandaan lijkt te komen. */
async function gesprek(regels, { peer, metTls } = {}) {
  const [poort] = await vrijePoortReeks(1);
  const gevraagd = [];
  const server = await require('../server/imap-server')({ poort, tlsOpties: metTls ? { key: EC.keyPem, cert: EC.certPem } : null,
    vak: {}, rtmail: {}, sleutels: { controleer: (naam, s) => { gevraagd.push(s); return s === SLEUTEL ? { ok: true, adres: naam } : { ok: false, waarom: 'nee' }; } } }).start();
  if (peer) for (const soort of ['connection', 'secureConnection'])
    server.prependListener(soort, s => Object.defineProperty(s, 'remoteAddress', { value: peer }));
  const sok = metTls ? tls.connect({ port: poort, host: '127.0.0.1', rejectUnauthorized: false }) : net.connect(poort, '127.0.0.1');
  let rest = '';
  const totMerk = merk => new Promise((klaar, mis) => {
    const kijk = () => { const i = rest.search(new RegExp('^' + merk + ' .*\\r\\n', 'm')); if (i < 0) return;
      const uit = rest; rest = ''; sok.removeListener('data', hoor); klaar(uit); };
    const hoor = d => { rest += d; kijk(); };
    sok.on('data', hoor); sok.once('error', mis);
    // Zwijgt de server of hangt hij op, dan zakt de toets hier en blijft hij niet wachten.
    const stil = () => mis(new Error('geen antwoord op ' + merk));
    sok.setTimeout(5000, stil); sok.once('close', stil);
  });
  try {
    await totMerk('\\*');
    const uit = [];
    for (const [i, regel] of regels.entries()) { const klaar = totMerk('a' + i); sok.write('a' + i + ' ' + regel + '\r\n'); uit.push(await klaar); }
    return { uit, gevraagd };
  } finally { sok.destroy(); await sluit(server); }
}
const REGELS = ['CAPABILITY', 'LOGIN lid@rtgpass.rtg ' + SLEUTEL, 'AUTHENTICATE PLAIN', 'LIST "" "*"'];

test('vanaf een andere machine over een lijn zonder TLS wordt er niet ingelogd, en dat staat er vooraf bij', async () => {
  for (const peer of ['203.0.113.9', '192.168.1.20', '::ffff:192.168.1.20', '2001:db8::9']) {
    const { uit, gevraagd } = await gesprek(REGELS, { peer });
    assert.match(uit[0], /^\* CAPABILITY IMAP4rev1 LOGINDISABLED\r\n/, peer);
    assert.doesNotMatch(uit[0], /AUTH=/);
    for (const i of [1, 2]) assert.match(uit[i], /^a\d NO \[PRIVACYREQUIRED\] deze lijn is niet versleuteld/, peer);
    assert.match(uit[3], /^a3 NO log eerst in/, 'en er gaat verder niets open');
    assert.deepEqual(gevraagd, [], 'de sleutel is niet eens nagekeken: ook een ja of nee zegt iets');
  }
});

test('vanaf deze machine, of met TLS, gaat het gewoon', async () => {
  for (const hoe of [{}, { peer: '::ffff:127.0.0.1' }, { peer: '::1' }, { peer: '203.0.113.9', metTls: true }]) {
    const { uit } = await gesprek(REGELS, hoe);
    assert.match(uit[0], /^\* CAPABILITY IMAP4rev1 AUTH=PLAIN\r\n/, JSON.stringify(hoe));
    assert.match(uit[1], /^a1 OK ingelogd op lid@rtgpass\.rtg/, JSON.stringify(hoe));
  }
});

test('productie start niet met een IMAP-poort die zonder sleutel naar een netwerk luistert', () => {
  const { keurCommunicatie } = require('../server/config/productie-communicatie');
  const fouten = env => { const f = []; keurCommunicatie(env, f, [], true); return f.filter(x => /IMAP/.test(x)); };
  for (const host of ['0.0.0.0', '::', '192.168.1.5', 'mail.voorbeeld.nl'])
    assert.match(String(fouten({ IMAP_POORT: '993', IMAP_HOST: host })), /zonder sleutel, dus onversleuteld op een netwerk/, host);
  assert.equal(fouten({ IMAP_POORT: '993', IMAP_HOST: '0.0.0.0', IMAP_KEY: '/pad/sleutel.pem' }).length, 1, 'een sleutel zonder certificaat is geen TLS');
  for (const env of [{ IMAP_POORT: '1143' }, { IMAP_POORT: '1143', IMAP_HOST: '127.0.0.1' }, { IMAP_HOST: '0.0.0.0' },
    { IMAP_POORT: '993', IMAP_HOST: '0.0.0.0', IMAP_KEY: 'a', IMAP_CERT: 'b' }]) assert.deepEqual(fouten(env), [], JSON.stringify(env));
});
