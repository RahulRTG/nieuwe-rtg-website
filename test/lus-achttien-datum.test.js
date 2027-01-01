/* 18 EN DE GEBOORTEDATUM KLOPT NIET, OF HET GEZIN VERDWIJNT (besluiten 30 december 2026), langs de
   echte routes. De ouder kan de verjaardag niet wegtypen, een typfout houdt de vraag niet tegen, een
   medewerker ziet "datum klopt niet", en wie 18 is houdt zijn profiel dertig dagen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { keurLidGoed, wachtOpWaarde } = require('./helper');
const { gezinAanAccount } = require('./gezinaccount');
const lusFixture = require('./lib/lus-fixture');

const datum = (j, extra = 0) => { const d = new Date(Date.now() + (4 + extra) * 86400000); return (d.getUTCFullYear() - j) + d.toISOString().slice(4, 10); };
// precies een cijfer eerder in het jaartal: 2009 wordt 2008, 2010 wordt 2000
const typfout = d => { const j = Number(d.slice(0, 4)); return (j % 10 ? j - 1 : j - 10) + d.slice(4); };
let f, gezin, solo; const kind = {};
const lid = async (naam, geboren) => {
  const r = await f.ok('/api/auth/register', { name: naam, email: Math.random().toString(36).slice(2, 10) + '@voorbeeld.nl', password: 'geheim12345', geboortedatum: geboren, tier: 'guest' });
  await keurLidGoed(f.base, r.token, r.state.user.codename, geboren);
  return { token: r.token, codenaam: r.state.user.codename };
};
const wijzig = (id, body) => f.post('/api/foundation/gezin/profiel/wijzig', { code: gezin.code, token: gezin.token, profielId: id, ...body });
const vraag = (wie, naam, kenmerk = gezin.code) => f.post('/api/rtf/eigen-ingang/hulp', { naam, kenmerk }, wie.token);
const van = async wie => (await f.ok('/api/office/balie/ingang', {}, f.een)).vragen.find(v => v.codenaam === wie.codenaam);
const geef = async wie => f.post('/api/office/balie/ingang/beslis', { id: (await van(wie)).id, besluit: 'vrijgeven', reden: 'Document gezien en gesproken.' }, f.een);
const bekijk = (wie, b = { vrijgave: true }) => f.post('/api/rtf/eigen-ingang/bekijk', b, wie.token);

test.before(async () => {
  f = await lusFixture('achttiendatum', { RTF_GEZIN_ACCOUNTPLICHT: '1' });
  gezin = await gezinAanAccount(f.base, { kind: { naam: 'Noor', geboortedatum: datum(18) } });
  // Daan: een cijfer verkeerd ingetypt. Mees: altijd al te jong ingetypt.
  for (const [n, d] of [['Daan', datum(18)], ['Mees', datum(16)], ['Bo', datum(18)], ['Lot', datum(18)]])
    kind[n] = (await f.ok('/api/rtf/eigen-gezin/kind', { naam: n, geboortedatum: d }, gezin.ouder.token)).profiel;
  kind.Noor = gezin.kind.profiel;
  solo = await gezinAanAccount(f.base, { kind: { naam: 'Ziggy', geboortedatum: datum(18) } });
});
test.after(() => f && f.klaar());

test('1. voor de verjaardag: verbeteren mag, 18 maken niet, en een kind houdt de rol kind', async () => {
  // ZAKT OP: gezinachttien-bewaak.js zonder de wachter op wijzig
  assert.equal((await wijzig(kind.Mees.id, { geboortedatum: '1990-01-01' })).status, 409, 'zo zou de ouder het zelf kunnen overnemen');
  assert.equal((await wijzig(kind.Mees.id, { rol: 'gezinslid' })).status, 409);
  assert.equal((await wijzig(kind.Mees.id, { naam: 'Mees' })).status, 200);
  assert.equal((await wijzig(kind.Noor.id, { geboortedatum: datum(8) })).status, 200, 'de ouder typt een andere datum');
  await f.herstart({ RTG_KLOK: '+5d' });
  assert.equal((await f.post('/api/rtf/eigen-gezin/sessie', { profielId: kind.Noor.id }, gezin.ouder.token)).status, 200, 'op papier is Noor nu acht');
});

test('2. wie wegtypte is te vinden: het kantoor ziet het, geeft vrij, en de ouder komt er niet meer in', async () => {
  const noor = kind.wieNoor = await lid('Noor Jansen', datum(18));
  const r = await vraag(noor, 'Noor'); assert.equal(r.status, 200, JSON.stringify(r.body));
  const v = await van(noor);
  assert.deepEqual([v.gevonden, v.datumKlopt, v.kanVrij], [true, true, true]);
  assert.equal((await geef(noor)).status, 200);
  assert.equal((await f.post('/api/rtf/eigen-gezin/sessie', { profielId: kind.Noor.id }, gezin.ouder.token)).status, 403, 'vanaf de vrijgave');
  assert.equal((await bekijk(noor)).status, 200);
  assert.equal((await f.post('/api/rtf/eigen-ingang/kies', { vrijgave: true, akkoord: true }, noor.token)).status, 200);
});

test('3. een typfout van een cijfer komt bij het kantoor als "datum klopt niet" en is vrij te geven', async () => {
  // ZAKT OP: gezinachttien-hulp.js dat alleen op de exacte geboortedatum zoekt
  const daan = await lid('Daan Jansen', typfout(datum(18))), a = await vraag(daan, 'Daan');
  assert.deepEqual([a.status, a.body.hulp.stand], [200, 'gevraagd'], 'de jongere hoort niets over de datum');
  const v = await van(daan);
  assert.deepEqual([v.gevonden, v.datumKlopt, v.kanVrij, v.gecontroleerd], [true, false, true, true]);
  assert.ok(!JSON.stringify(v).includes(datum(18)) && !JSON.stringify(v).includes(typfout(datum(18))), 'geen datum op het scherm van de medewerker');
  assert.equal((await geef(daan)).status, 200); assert.equal((await bekijk(daan)).status, 200, 'de datum van het document geldt');
});

test('4. op papier nog geen 18: twee medewerkers, en de ouder kan eerst bezwaar maken; de vrager hoort hetzelfde', async () => {
  // ZAKT OP: beslis() die na een medewerker al vrijgeeft
  const mees = await lid('Mees Jansen', datum(18)), a = await vraag(mees, 'Mees'), v = await van(mees);
  const maak = (token, reden, id = v.id) => f.post('/api/rtf/eigen-ingang/bezwaar', { id, reden }, token);
  assert.deepEqual([a.status, a.body.hulp.stand], [200, 'gevraagd']);
  assert.deepEqual([v.gevonden, v.datumKlopt, v.kanVrij, v.stap], [true, false, true, 'eerste']);
  assert.equal((await maak(gezin.ouder.token, 'Dit is niet mijn kind.')).status, 404, 'er loopt nog niets');
  const eerst = await geef(mees); assert.deepEqual([eerst.status, eerst.body.stand], [200, 'bezwaar'], JSON.stringify(eerst.body));
  assert.equal((await bekijk(mees)).status, 404, 'er is nog niets vrij');
  assert.equal((await vraag(mees, 'Mees')).body.hulp.stand, 'gevraagd', 'de jongere hoort niet hoe ver het is');
  const w = await van(mees); assert.deepEqual([w.kanVrij, w.stap, w.bezwaar], [false, 'tweede', null]); assert.equal((await geef(mees)).status, 403, 'een tweede medewerker');
  const mijn = (await f.ok('/api/rtf/eigen-gezin', {}, gezin.ouder.token)).ingangVragen;
  assert.deepEqual([mijn.length, mijn[0].naam, mijn[0].kan], [1, 'Mees', true]);
  assert.equal((await maak(mees.token, 'Ik ben het zelf wel.')).status, 404, 'alleen de ouder'); assert.equal((await maak(gezin.ouder.token, 'nee')).status, 400);
  for (let i = 0; i < 2; i++) assert.equal((await maak(gezin.ouder.token, 'Mees is echt zestien.')).body.vragen[0].bezwaar, 'Mees is echt zestien.');
  assert.equal((await van(mees)).bezwaar, 'Mees is echt zestien.');
  assert.equal((await f.post('/api/rtf/eigen-gezin/sessie', { profielId: kind.Mees.id }, gezin.ouder.token)).status, 200, 'intussen verandert er voor het kind niets');
  assert.equal((await f.post('/api/office/balie/ingang/beslis', { id: v.id, besluit: 'weigeren', reden: 'De ouder heeft gelijk.' }, f.een)).status, 200);
  assert.equal((await maak(gezin.ouder.token, 'Nog een bezwaar.')).status, 404);
});

test('5. de rem telt elke vraag, met en zonder treffer', async () => {
  const x = await lid('Bo Jansen', datum(18)), standen = [];
  for (let i = 0; i < 11; i++) standen.push((await vraag(x, i % 2 ? 'Bo' : 'Niemand')).status);
  assert.equal(standen.filter(s => s === 200).length, 10); assert.equal(standen[10], 429);
});

// een sollicitatie met een cv, bij een zaak uit de demo; `wie` is een gezinssessie
let mgr, vac;
const bijZaak = async () => JSON.stringify((await f.ok('/api/supplier/state', {}, mgr)).state);
const solliciteer = (sessie, naam) => f.ok('/api/rtf/solliciteer', { code: gezin.code, token: sessie, supplierCode: 'MERIDIAAN', vacatureId: vac, cv: { name: naam, contact: naam + '@voorbeeld.nl', skills: ['netjes'] } });

test('6. de ouder verwijdert zijn account: wie 18 is houdt dertig dagen, de kinderen gaan weg', async () => {
  // ZAKT OP: gezinachttien-bewaar.js houd() dat alleen bewaart wie al is overgezet
  const bo = (await f.ok('/api/rtf/eigen-ingang/uitnodig', { profielId: kind.Bo.id }, gezin.ouder.token)).uitnodiging;
  const zig = (await f.ok('/api/rtf/eigen-ingang/uitnodig', { profielId: solo.kind.profiel.id }, solo.ouder.token)).uitnodiging;
  mgr = await f.manager('MERIDIAAN');
  vac = (await f.ok('/api/supplier/vacature', { func: 'Balie', soort: 'parttime', omschrijving: 'Werk bij de balie, in de ochtend.', minLeeftijd: 16 }, mgr)).vacatures[0].id;
  await solliciteer((await f.ok('/api/rtf/eigen-gezin/sessie', { profielId: kind.Mees.id }, gezin.ouder.token)).token, 'Meesje');
  await solliciteer((await f.ok('/api/rtf/eigen-gezin/sessie', {}, kind.wieNoor.token)).token, 'Noortje');
  assert.match(await bijZaak(), /Meesje.*Noortje|Noortje.*Meesje/s);
  for (const g of [gezin, solo]) await f.ok('/api/privacy/delete', {}, g.ouder.token);
  // ZAKT OP: gezinwissen.js zonder wisSporen
  assert.doesNotMatch(await bijZaak(), /Meesje/, 'naam, contact en cv van een gewist profiel zijn weg bij de werkgever');
  assert.match(await bijZaak(), /Noortje/, 'wie een eigen ingang heeft houdt zijn sollicitatie');
  const wieBo = await lid('Bo Jansen', datum(18)), wieZig = await lid('Ziggy Jansen', datum(18));
  assert.equal((await bekijk(wieBo, { uitnodiging: bo })).body.naam, 'Bo', 'de link van de ouder werkt nog');
  assert.equal((await f.post('/api/rtf/eigen-ingang/kies', { uitnodiging: zig, akkoord: true }, wieZig.token)).status, 200, 'overnemen kan, ook als er niemand anders meer is');
  const s = await f.ok('/api/rtf/eigen-gezin/sessie', {}, wieZig.token);
  assert.equal(s.profiel.naam, 'Ziggy');
  // na dertig dagen: Bo en Lot weg, Noor en Ziggy blijven
  await f.herstart({ RTG_KLOK: '+37d' });
  await wachtOpWaarde(async () => (await bekijk(wieBo, { uitnodiging: bo })).status === 404, { ms: 10000, wat: 'het opruimen' });
  assert.equal((await f.ok('/api/rtf/eigen-gezin/sessie', {}, kind.wieNoor.token)).profiel.naam, 'Noor');
  assert.equal((await f.ok('/api/rtf/eigen-gezin/sessie', {}, wieZig.token)).profiel.naam, 'Ziggy');
  mgr = await f.manager('MERIDIAAN');
  await f.ok('/api/privacy/delete', {}, kind.wieNoor.token);
  assert.doesNotMatch(await bijZaak(), /Noortje/, 'en verwijdert hij zijn account, dan gaat die ook');
});
