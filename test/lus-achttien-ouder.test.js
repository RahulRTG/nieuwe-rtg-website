/* TWEEDE OUDER EN VERANDERDE DATUM, LANGS DE ECHTE ROUTES (server/foundation/gezinachttien-balie.js, -bewaak.js
   en -bewaar.js): een vader die heet als zijn zoon, en een ouder die de geboortedatum veranderde en daarna
   het profiel wil wissen. De modules zelf: test/lus-achttien-verschil.test.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { keurLidGoed, kantoorAlsPersoon } = require('./helper');
const { gezinAanAccount } = require('./gezinaccount');
const lusFixture = require('./lib/lus-fixture');

const datum = (j, extra = 0) => { const d = new Date(Date.now() + (4 + extra) * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };
let f, gezin, noor, sam, balie;
const beheer = (pad, body) => f.post('/api/foundation/gezin/' + pad, { code: gezin.code, token: gezin.token, ...body });
const lid = async (naam, geboren) => {
  const r = await f.ok('/api/auth/register', { name: naam, email: Math.random().toString(36).slice(2, 10) + '@voorbeeld.nl', password: 'geheim12345', geboortedatum: geboren, tier: 'guest' });
  await keurLidGoed(f.base, r.token, r.state.user.codename, geboren);
  return { token: r.token, codenaam: r.state.user.codename };
};
const vraag = (wie, naam) => f.post('/api/rtf/eigen-ingang/hulp', { naam, kenmerk: gezin.code }, wie.token);
const van = async wie => (await f.ok('/api/office/balie/ingang', {}, balie)).vragen.find(v => v.codenaam === wie.codenaam);
const geef = async wie => f.post('/api/office/balie/ingang/beslis', { id: (await van(wie)).id, besluit: 'vrijgeven', reden: 'Document en naam gezien.' }, balie);
test.before(async () => {
  f = await lusFixture('achttienverschil', { RTF_GEZIN_ACCOUNTPLICHT: '1' }); balie = f.een;
  gezin = await gezinAanAccount(f.base, { kind: { naam: 'Daan', geboortedatum: datum(18) } });
  noor = (await f.ok('/api/rtf/eigen-gezin/kind', { naam: 'Noor', geboortedatum: datum(18) }, gezin.ouder.token)).profiel;
  sam = (await f.ok('/api/rtf/eigen-gezin/kind', { naam: 'Sam', geboortedatum: datum(9) }, gezin.ouder.token)).profiel;
  const uit = await beheer('uitnodiging/maak', { naam: 'Daan', rol: 'ouder', gezagVerklaard: true }); assert.equal(uit.status, 200, JSON.stringify(uit.body));
  assert.equal((await beheer('uitnodiging/accepteer', { uitnodiging: uit.body.uitnodiging, pin: '4821', akkoord: true, privacyAkkoord: true })).status, 200);
  assert.equal((await beheer('profiel/wijzig', { profielId: noor.id, geboortedatum: datum(8) })).status, 200);
  await f.herstart({ RTG_KLOK: '+5d' });
});
test.after(() => f && f.klaar());

test('1. een vader die heet als zijn zoon krijgt diens profiel niet', async () => {
  const vader = await lid('Daan Jansen', '1975-06-17');
  assert.equal((await vraag(vader, 'Daan')).status, 200);
  const v = await van(vader); assert.deepEqual([v.gevonden, v.naamKlopt, v.kanVrij], [true, true, false], JSON.stringify(v));
  assert.equal((await geef(vader)).status, 409);
  assert.equal((await f.post('/api/rtf/eigen-ingang/bekijk', { vrijgave: true }, vader.token)).status, 404);
});

test('2. een ouder die de datum veranderde wist het profiel niet weg, ook niet met zijn eigen account', async () => {
  // ZAKT OP: gezinachttien-bewaak.js dat alleen naar de datum van nu kijkt
  const wieNoor = await lid('Noor Jansen', datum(18)); assert.equal((await vraag(wieNoor, 'Noor')).status, 200);
  const nee = await beheer('profiel/verwijder', { profielId: noor.id });
  assert.equal(nee.status, 403, JSON.stringify(nee.body)); assert.match(nee.body.error, /eerdere geboortedatum/);
  assert.equal((await beheer('profiel/verwijder', { profielId: sam.id })).status, 200, 'een kind van negen verwijderen kan gewoon');
  // het account van de ouder gaat weg: het profiel blijft en is nog vrij te geven, ook na dag dertig
  await f.ok('/api/privacy/delete', {}, gezin.ouder.token);
  await f.herstart({ RTG_KLOK: '+42d' });
  balie = await kantoorAlsPersoon(f.base, 'RTG-OFFICE');
  assert.equal((await van(wieNoor)).kanVrij, true);
  assert.equal((await geef(wieNoor)).status, 200);
  assert.equal((await f.post('/api/rtf/eigen-ingang/kies', { vrijgave: true, akkoord: true }, wieNoor.token)).status, 200);
  assert.equal((await f.ok('/api/rtf/eigen-gezin/sessie', {}, wieNoor.token)).profiel.naam, 'Noor');
});
