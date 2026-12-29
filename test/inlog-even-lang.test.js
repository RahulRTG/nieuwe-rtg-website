/* EEN INLOGPOGING DUURT EVEN LANG, OF HET ACCOUNT NU BESTAAT OF NIET.

   Het antwoord was overal al hetzelfde ("Onjuiste inloggegevens"), maar voor een onbekend adres hoefde er geen
   wachtwoord te worden nagerekend. Aan de tijd was dus te zien wie hier lid is. Nu rekent
   server/accounts/wachtwoord.js ook zonder hash, en de deuren vragen dat voordat zij naar het account kijken.

   Gemeten met een wachtwoord dat duur is om na te rekenen, zodat het verschil ver boven de ruis ligt. Het snelste
   van drie telt: een drukke machine maakt een antwoord wel langzamer, maar nooit sneller. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, stop } = require('./helper');

const N = 65536; // ongeveer 200 ms per controle
const DEUREN = [
  ['de gewone inlog', '/api/auth/login', login => ({ login, password: 'niet-dit' })],
  ['de werkplekinlog', '/api/supplier/mijn/login', login => ({ login, password: 'niet-dit' })],
  ['de technische pagina', '/api/techniek/inloggen', login => ({ login, wachtwoord: 'niet-dit' })]
];

test('op elke deur kost een onbekend adres net zoveel tijd als een bekend adres', async t => {
  const srv = await startServer({ env: { SMTP_URL: '', RTG_SCRYPT_N: String(N) } });
  t.after(() => stop(srv.child));
  const post = async (pad, body) => {
    const van = performance.now();
    const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, tekst: await r.text(), ms: performance.now() - van };
  };
  const adressen = DEUREN.map((_, i) => 'bekend' + i + '@voorbeeld.test'); // per deur een eigen account: na een paar missers wacht een account langer
  for (const [i, email] of adressen.entries()) {
    const r = await post('/api/auth/register', { name: 'Lid', email, phone: '061234567' + i, password: 'Goed-Wachtwoord-1', geboortedatum: '1990-01-01', tier: 'rtg' });
    assert.equal(r.status, 200, r.tekst);
  }
  for (const [i, [naam, pad, vraag]] of DEUREN.entries()) {
    const snelste = async adres => {
      const uit = [];
      for (let n = 0; n < 3; n++) uit.push(await post(pad, vraag(adres(n))));
      assert.deepEqual([...new Set(uit.map(r => r.status))], [401], naam + ': ' + uit[0].tekst);
      return { ms: Math.min(...uit.map(r => r.ms)), tekst: uit[0].tekst };
    };
    const onbekend = await snelste(n => 'niemand' + i + n + '@voorbeeld.test'), bekend = await snelste(() => adressen[i]);
    assert.equal(onbekend.tekst, bekend.tekst, naam + ': hetzelfde antwoord');
    assert.ok(onbekend.ms > bekend.ms / 2, naam + ': onbekend ' + Math.round(onbekend.ms) + ' ms, bekend ' + Math.round(bekend.ms) + ' ms');
  }
});

/* Doet het werk en geeft terug hoe zwaar er telkens gerekend is. */
async function geteld(werk) {
  const crypto = require('node:crypto'), echt = crypto.scrypt, kosten = [];
  crypto.scrypt = (pw, zout, len, opties, klaar) => { kosten.push(opties.N); return echt(pw, zout, len, opties, klaar); };
  try { await werk(kosten); } finally { crypto.scrypt = echt; }
}

test('een hash van voor een verzwaring kost bij een fout wachtwoord net zoveel als een van nu, en opent nog gewoon', () => geteld(async kosten => {
  const crypto = require('node:crypto'), { verifyPassword, SCRYPT_N, SCRYPT_R, SCRYPT_P } = require('../server/accounts/wachtwoord');
  for (const n of [SCRYPT_N, SCRYPT_N / 2, SCRYPT_N / 4]) {
    const zout = crypto.randomBytes(16), hash = crypto.scryptSync('goed', zout, 64, { N: n, r: SCRYPT_R, p: SCRYPT_P, maxmem: 256 * n * SCRYPT_R });
    const oud = ['s2', n, SCRYPT_R, SCRYPT_P, zout.toString('hex'), hash.toString('hex')].join('$');
    kosten.length = 0; assert.equal(await verifyPassword('fout', oud), false);
    assert.equal(kosten.reduce((a, b) => a + b, 0), SCRYPT_N, 'N=' + n + ': ' + kosten.join('+'));
    kosten.length = 0; assert.equal(await verifyPassword('goed', oud), true); assert.deepEqual(kosten, [n]);
  }
}));

test('zonder hash wordt er toch gerekend, met de kosten van nu, en is het antwoord nee', () => geteld(async kosten => {
  const { verifyPassword, hashPassword } = require('../server/accounts/wachtwoord');
  const hash = await hashPassword('goed');
  for (const leeg of [null, undefined, '', 'gesloten']) assert.equal(await verifyPassword('goed', leeg), false);
  assert.deepEqual(kosten, Array(5).fill(kosten[0]), 'elke lege controle kost evenveel als een echte hash');
  assert.equal(await verifyPassword('goed', hash), true);
}));
