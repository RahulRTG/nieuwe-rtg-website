/* VRIJWILLIGER BEGONNEN MET EEN OUDER, EN DE GEZINSDATUM IS WEG (server/kern/rtfos/vrijwilligerleeftijd.js,
   server/foundation/gezinjongere.js). Zonder server: de twee modules zelf. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const nu = () => new Date().toISOString();
const jaarTerug = (j, dagen = 0) => { const d = new Date(Date.now() - dagen * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };
function maak({ account, gezien, kind }) {
  const G = { AAAAAA: { code: 'AAAAAA', eigenaar: { userId: 7 }, profielen: { k: { id: 'k', rol: 'kind', naam: 'Noor', ...kind } } } };
  const jongere = require('../server/foundation/gezinjongere')({ G: () => G, eigenVeld: (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined) });
  const l = require('../server/kern/rtfos/vrijwilligerleeftijd')({ S: () => ({}), nu, leeftijdVanLid: () => account, leeftijdGezienVanLid: () => gezien, gezinVoorJongere: () => jongere });
  return { l, v: { naam: 'Stille Uil', account: 'user-9', ouder: { key: 'user-7', code: 'AAAAAA', profielId: 'k', stand: 'gegeven' } } };
}

test('1. haalt de ouder de datum weg, dan telt de laatste die er stond', () => {
  // ZAKT OP: gezinjongere.js dat alleen naar p.geboren kijkt
  const oud = maak({ account: 18, gezien: false, kind: { geborenWas: [jaarTerug(18, 40)] } });
  assert.equal(oud.l.isJongere(oud.v), false, 'ook volgens het gezin 18');
  assert.equal(oud.l.onbevestigd(oud.v), true, 'een zelf getypte leeftijd opent niets: een medewerker bevestigt');
  assert.equal(oud.l.bevestig(oud.v, true, 'user-1'), null); assert.equal(oud.l.onbevestigd(oud.v), false);
  const jong = maak({ account: 18, gezien: false, kind: { geborenWas: [jaarTerug(19, 40), jaarTerug(16, 40)] } });
  assert.equal(jong.l.isJongere(jong.v), true, 'de jongste datum telt');
});

test('2. zonder enige gezinsdatum blijft hij jongere tot het document er is, en de melding zegt waarom', () => {
  const { l, v } = maak({ account: 18, gezien: false, kind: {} });
  assert.equal(l.isJongere(v), true);
  const nee = l.bevestig(v, true, 'user-1');
  assert.equal(nee.status, 403);
  assert.doesNotMatch(nee.error, /jonger dan 18/, 'het account zegt 18'); assert.match(nee.error, /document/);
  assert.match(maak({ account: 17, gezien: false, kind: {} }).l.bevestig(v, true, 'user-1').error, /Volgens het account is Stille Uil jonger dan 18/);
  // met het document telt het account, wat er ook in het gezin staat
  const d = maak({ account: 18, gezien: true, kind: {} });
  assert.deepEqual([d.l.isJongere(d.v), d.l.onbevestigd(d.v), d.l.bevestig(d.v, true, 'user-1')], [false, false, null]);
});
