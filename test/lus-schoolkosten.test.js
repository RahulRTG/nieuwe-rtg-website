/* SCHOOLKOSTEN NA DE 18E VERJAARDAG (besluit eigenaar, 30 december 2026): de ouder blijft betalen
   tot iemand het stopt (server/school/betaler.js). Langs de echte routes, met de klok over de dag. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('./lib/achttien-school-fixture');
let f, noor;
const factuur = (kind, omschrijving) => f.ok('/api/foundation/school/factuur/maak', { ...f.D, leerlingId: kind.leerlingId, soort: 'schoolgeld', bedrag: 100, omschrijving });
const portaal = token => f.ok('/api/foundation/school/portaal', { code: f.gezin.code, token });
const ziet = async token => (await portaal(token)).facturen.map(x => x.omschrijving).sort();
const zet = (token, body) => f.post('/api/foundation/school/kosten/betaler', { code: f.gezin.code, token, ...body });
const bord = async token => (await fetch(f.base + '/api/foundation/gezin/' + f.gezin.code + '/berichten', { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json())).berichten.map(b => b.tekst);
const bel = async (token, titel) => (await f.ok('/api/notifications', {}, token)).notifications.filter(n => n.title === titel);

test.before(async () => {
  f = await maak('schoolkosten', { kinderen: ['Noor', 'Daan'], voor: async f => {
    const te = await f.post('/api/foundation/school/kosten/betaler', { code: f.gezin.code, token: f.gezin.token, kind: f.kind.Noor.id, betaler: 'leerling' });
    assert.equal(te.status, 409, 'onder de 18 bestaat de keuze niet');
    assert.equal((await f.post('/api/foundation/school/kosten/betaler', { code: f.gezin.code, token: f.kind.Noor.token, betaler: 'leerling' })).status, 403);
  } });
  noor = f.kind.Noor;
  // ouder en jongere lezen de berichten van de dag; de jongere vanuit zijn eigen ingang
  await f.eigen('Noor');
});
test.after(() => f && f.klaar());

test('1. op de verjaardag horen ouder en jongere dat de ouder blijft betalen, en hoe dat stopt', async () => {
  // ZAKT OP: gezinachttien-ronde.js zonder 'schoolkosten'
  assert.equal((await bord(f.gezin.token)).filter(t => /^De schoolfacturen van Noor blijven bij u komen.*School, bij Schoolkosten/.test(t)).length, 1);
  assert.equal((await bord(noor.token)).filter(t => /^Je ouder blijft je schoolfacturen krijgen.*Schoolkosten/.test(t)).length, 1);
  const b = await bel(f.gezin.ouder.token, 'Schoolkosten na de 18e verjaardag');
  assert.equal(b.length, 2, 'een per kind'); assert.ok(!/\bNoor\b|Daan/.test(JSON.stringify(b)));
});

test('2. de ouder betaalt door; stoppen geldt voor nieuwe facturen en stopt de machtiging', async () => {
  assert.equal((await factuur(noor, 'Periode 1')).betaler, 'gezin');
  await factuur(f.kind.Daan, 'Van Daan');
  assert.deepEqual(await ziet(f.gezin.token), ['Periode 1', 'Van Daan']);
  await f.ok('/api/foundation/school/machtiging/zet', { ...f.D, leerlingId: noor.leerlingId, houder: 'Ouder', iban: 'NL91ABNA0417164300', max: 500, frequentie: 'maandelijks', getekendOp: '2026-09-01', kanaal: 'papier' });
  const actief = async () => (await f.ok('/api/foundation/school/machtiging/lijst', { ...f.D, actief: true })).aantal;
  assert.equal(await actief(), 1);
  assert.equal((await zet(f.gezin.token, { kind: 'bestaat-niet', betaler: 'leerling' })).status, 404);
  assert.equal((await zet(f.gezin.token, { kind: noor.id, betaler: 'opa' })).status, 400);
  assert.equal((await zet('onzin', { kind: noor.id, betaler: 'leerling' })).status, 403);
  const [a, b] = await Promise.all([1, 2].map(() => zet(f.gezin.token, { kind: noor.id, betaler: 'leerling' })));
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.equal((await bel(f.gezin.ouder.token, 'Schoolkosten gaan naar uw kind')).length, 1, 'een bericht bij twee tikken');
  assert.equal((await bord(noor.token)).filter(t => /^Nieuwe schoolfacturen komen voortaan bij jou/.test(t)).length, 1);
  assert.equal(await actief(), 0, 'de machtiging van de ouder stopt mee');
  assert.equal((await factuur(noor, 'Periode 2')).betaler, 'leerling');
  assert.deepEqual(await ziet(f.gezin.token), ['Periode 1', 'Van Daan'], 'de nieuwe factuur niet, de oude wel');
  assert.ok((await ziet(noor.token)).includes('Periode 2'));
  const deb = (await f.ok('/api/foundation/school/debiteuren', f.D)).debiteuren;
  assert.equal(deb.find(d => d.leerlingId === noor.leerlingId).betaler, 'leerling');
  assert.equal(deb.find(d => d.leerlingId === f.kind.Daan.leerlingId).betaler, 'gezin');
});

test('3. alleen de ouder neemt het weer op zich; de jongere kan het ook zelf stoppen, en alleen voor zichzelf', async () => {
  assert.equal((await zet(noor.token, { betaler: 'ouder' })).status, 403);
  assert.equal((await zet(f.gezin.token, { kind: noor.id, betaler: 'ouder' })).status, 200);
  assert.equal((await factuur(noor, 'Periode 3')).betaler, 'gezin');
  assert.ok((await ziet(f.gezin.token)).includes('Periode 3'));
  assert.equal((await zet(noor.token, { kind: f.kind.Daan.id, betaler: 'leerling' })).status, 200);
  assert.equal((await factuur(noor, 'Periode 4')).betaler, 'leerling', 'het gaat over Noor zelf');
  assert.equal((await factuur(f.kind.Daan, 'Van Daan 2')).betaler, 'gezin', 'en niet over Daan');
});

test('4. wie zijn eigen ingang neemt, hoort het ook in de bel van zijn account', async () => {
  const j = await f.volwassen('Daan');
  await f.ok('/api/rtf/eigen-ingang/kies', { uitnodiging: j.uitnodiging, akkoord: true }, j.token);
  assert.equal((await bel(j.token, 'Uw schoolkosten')).length, 1);
  await zet(f.gezin.token, { kind: f.kind.Daan.id, betaler: 'leerling' });
  const b = await bel(j.token, 'Schoolfacturen komen nu bij u');
  assert.equal(b.length, 1); assert.equal(b[0].link, '/apps/foundation/school.html');
});
