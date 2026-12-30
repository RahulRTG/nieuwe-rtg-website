/* TWEE WIJZIGINGEN VAN EEN RIJ, EN SAMEN KLOPT ZIJ NIET MEER (server/db/samenhang.js, server/pg/verzoektelling.js).

   De opslag voegt twee verzoeken die elkaar kruisen samen, veld voor veld. Twee regels passen daarbij op:
   - een domein zegt wanneer een rij klopt (een dichte rekening is betaald). Klopte zij bij allebei, en samen niet meer,
     dan botst het;
   - verandert een van de twee de STAND van een rij, dan is dat een besluit over de hele rij, en botst het met elke andere
     wijziging daarvan.
   Wie botst, kijkt in zijn tweede kans opnieuw. De horeca zelf staat in ./horeca-tegelijk.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state } = require('./lib/verzoekdeur');
const { opslag, db } = require('./lib/verzoekopslag');
const herkans = require('../server/db/herkans');
const samenhang = require('../server/db/samenhang');
const { voegVeilig } = require('../server/pg/verzoekmerge');
const { telling } = require('../server/pg/verzoektelling');
const { voegWissingSamen } = require('../server/pg/verzoekmerge-wissing');

const botst = { code: 'PG_REQUEST_CONFLICT' };
const gewoon = (basis, ons, hun, sleutel = 'proefzaken') => voegVeilig(basis, ons, hun, sleutel, telling({ sleutel }));
const som = l => l.reduce((n, x) => n + x.c, 0);

/* Een bon klopt als er niet meer op betaald is dan erop staat. */
samenhang('proefzaken.bonnen', bon => som(bon.betaald) <= som(bon.regels));
const bon = (regels, betaald, extra) => ({ regels: regels.map((c, i) => ({ id: 'r' + i, c })), betaald: betaald.map(([id, c]) => ({ id, c })), ...extra });
const zaak = (een, twee = bon([9], [])) => ({ ZAAK: { bonnen: { een, twee } } });
const lijst = een => ({ ZAAK: { bonnen: [{ id: 'een', ...een }] } });

test('een rij die bij allebei klopte en samen niet meer, botst; past het samen, dan staat het er allebei', () => {
  for (const bak of [zaak, lijst]) {
    const basis = bak(bon([10], [])), ik = bak(bon([10], [['a', 6]]));
    assert.throws(() => gewoon(basis, ik, bak(bon([10], [['b', 6]]))), botst);
    const samen = gewoon(basis, ik, bak(bon([10], [['b', 4]]))).ZAAK.bonnen;
    assert.deepEqual((samen.een || samen[0]).betaald.map(x => x.id).sort(), ['a', 'b']);
  }
});

test('klopte zij bij een van de twee al niet, dan was dat een besluit en blijft het erbij', () => {
  const basis = zaak(bon([10], [])), scheef = zaak(bon([10], [['a', 12]])), recht = zaak(bon([10], [['b', 1]]));
  for (const [ons, hun] of [[scheef, recht], [recht, scheef]]) assert.equal(gewoon(basis, ons, hun).ZAAK.bonnen.een.betaald.length, 2);
  const oud = zaak(bon([10], [['x', 12]])), merk = n => zaak(bon([10], [['x', 12]], { ['merk' + n]: true }));
  assert.deepEqual(Object.keys(gewoon(oud, merk(1), merk(2)).ZAAK.bonnen.een).sort(), ['betaald', 'merk1', 'merk2', 'regels']);
});

test('alleen de rij waar allebei aan zaten telt, in het vak waar de regel over gaat', () => {
  const basis = zaak(bon([10], []), bon([10], []));
  const uit = gewoon(basis, zaak(bon([10], [['a', 6]]), bon([10], [])), zaak(bon([10], []), bon([10], [['b', 60]])));
  assert.deepEqual([som(uit.ZAAK.bonnen.een.betaald), som(uit.ZAAK.bonnen.twee.betaald)], [6, 60], 'elk een eigen bon: daar valt niets samen te voegen');
  const elders = c => ({ ZAAK: { kladjes: { een: bon([10], c) } } });
  assert.equal(som(gewoon(elders([]), elders([['a', 6]]), elders([['b', 6]])).ZAAK.kladjes.een.betaald), 12);
  assert.equal(som(gewoon(zaak(bon([10], [])), zaak(bon([10], [['a', 6]])), zaak(bon([10], [['b', 6]])), 'andere').ZAAK.bonnen.een.betaald), 12);
});

test('een regel die op een oude rij struikelt houdt niets tegen, en de laatste uitleg van een regel geldt', () => {
  const kaal = extra => ({ ZAAK: { bonnen: { een: { oud: true, ...extra } } } });
  assert.deepEqual(gewoon(kaal(), kaal({ a: 1 }), kaal({ b: 2 })).ZAAK.bonnen.een, { oud: true, a: 1, b: 2 });
  samenhang('proefvakken.rij', r => r.soort.nr + (r.bij || 0) < 3);
  const los = extra => ({ ZAAK: { rij: { een: { n: 1, ...extra } } } }), soort = { nr: 2 };
  for (const [ons, hun] of [[{ bij: 1 }, { soort }], [{ soort }, { bij: 1 }]])   // zonder soort struikelt hij, en samen is het drie
    assert.deepEqual(gewoon(los(), los(ons), los(hun), 'proefvakken').ZAAK.rij.een, { n: 1, bij: 1, soort });
  samenhang('proefvakken.rij', r => !r.open || r.lijst.length > 0);
  assert.throws(() => gewoon(los({ lijst: [{ id: 1 }] }), los({ lijst: [{ id: 1 }], open: true }), los({}), 'proefvakken'), botst, 'open bij de een, lijst weg bij de ander');
  let gevraagd = 0;
  samenhang('proefvakken.rij', () => false); samenhang('proefvakken.rij', () => { gevraagd++; return true; });
  const vak = extra => ({ ZAAK: { rij: { een: { n: 1, ...extra } } } });
  gewoon(vak(), vak({ a: 1 }), vak({ b: 2 }), 'proefvakken');
  assert.equal(gevraagd, 1);
});

test('een stand is een besluit over de hele rij', () => {
  const contract = extra => ({ c1: { id: 'c1', tekst: 'Tien uur', status: 'concept', bijlagen: [], ...extra } });
  const getekend = contract({ status: 'getekend' });
  for (const anders of [{ tekst: 'Twintig uur' }, { bijlagen: [{ id: 'b' }] }, { notitie: 'let op' }]) for (const [ons, hun] of [[getekend, contract(anders)], [contract(anders), getekend]])
    assert.throws(() => gewoon(contract(), ons, hun, 'contracten'), botst, JSON.stringify(anders));
  assert.throws(() => gewoon(contract(), contract({ status: 'getekend', a: 1 }), contract({ status: 'getekend', b: 1 }), 'contracten'), botst, 'allebei getekend, elk met iets erbij');
  assert.deepEqual(gewoon(contract(), getekend, contract({ status: 'getekend' }), 'contracten'), getekend, 'allebei precies hetzelfde');
  assert.deepEqual(gewoon(contract(), contract({ tekst: 'Elf uur' }), contract({ notitie: 'let op' }), 'contracten').c1, contract({ tekst: 'Elf uur', notitie: 'let op' }).c1);
  const nieuw = gewoon(contract(), { ...contract(), c2: { id: 'c2', status: 'concept' } }, getekend, 'contracten');
  assert.deepEqual([nieuw.c1.status, nieuw.c2.status], ['getekend', 'concept'], 'een andere rij heeft er niets mee te maken');
  assert.throws(() => gewoon({ r: { stand: 'open' } }, { r: { stand: 'dicht' } }, { r: { stand: 'open', erbij: 1 } }, 'verzoeken'), botst, 'het heet ook wel stand');
});

test('een uitslag is geen stand, en een rij die er nog niet was ook niet', () => {
  const partij = extra => ({ p: { id: 'p', stand: { wit: 0, zwart: 0 }, ...extra } });
  assert.deepEqual(gewoon(partij(), partij({ stand: { wit: 1, zwart: 0 } }), partij({ kijkers: 3 }), 'partijen').p, { id: 'p', stand: { wit: 1, zwart: 0 }, kijkers: 3 });
  assert.deepEqual(gewoon({ p: { stand: 1 } }, { p: { stand: 2 } }, { p: { stand: 1, x: 1 } }, 'partijen').p, { stand: 2, x: 1 });
  assert.deepEqual(gewoon({}, { a: { status: 'open', l: [] } }, { a: { status: 'open', m: {} } }, 'partijen').a, { status: 'open', l: [], m: {} });
});

test('in elke soort collectie, maar niet als er iemand wordt gewist', () => {
  const rij = extra => ({ x: { status: 'open', naam: 'Zeester', saldo: 5, ...extra } }), dicht = rij({ status: 'dicht' }), kaal = rij({ naam: null });
  for (const w of [{ sleutel: 'paySaldi' }, { sleutel: 'payBoekingen' }, { sleutel: 'gewoon', dubbel: true }, { sleutel: 'gewoon' }])
    assert.throws(() => voegVeilig(rij(), dicht, kaal, w.sleutel, telling(w)), botst, JSON.stringify(w));
  assert.deepEqual(voegWissingSamen(rij(), kaal, dicht, 'gewoon', { key: 'k', codenaam: 'Zeester' }).x, rij({ naam: null, status: 'dicht' }).x);
});

test('een verzoek botst niet met de stand die het zelf net zette, wel met die van een ander', async () => {
  const w = opslag({ ritten: { a: { id: 'a', status: 'onderweg' }, b: { id: 'b', status: 'onderweg' } }, meters: {} }), ritten = () => db.data.ritten;
  const af = id => w.stap({ ritten: 'kaart' }, r => { r.ritten[id].status = 'aangekomen'; return true; });
  await w.verzoek(async () => {
    const rit = ritten().a, naam = rit.id;
    await af('a'); await w.stap({ meters: 'kaart' }, m => { m.meters.a = 12; return true; });
    rit.bon = 'bon van ' + naam; save();
  });
  assert.deepEqual(w.bewaard('ritten').a, { id: 'a', status: 'aangekomen', bon: 'bon van a' }, 'de rij van voor de stap is nog dezelfde rit');
  const met = (veld, doe) => w.verzoek(async () => { const rit = ritten().b; rit[veld] = 'ja'; save(); w.ander('ritten', doe); });
  await met('kenteken', r => { r.b.gasten = 2; });
  assert.deepEqual(w.bewaard('ritten').b, { id: 'b', status: 'onderweg', kenteken: 'ja', gasten: 2 });
  await assert.rejects(met('omweg', r => { r.b.status = 'geannuleerd'; }), botst);
  await w.verzoek(async () => {
    const oud = ritten().b, wie = oud.id;
    w.ander('ritten', r => { r.a.bon = 'nog een'; }); await w.motor.haalNieuwer(state.getRuweData());
    ritten().b.status = 'aangekomen'; oud.gasten = 3; oud.wie = wie; save();
  });
  assert.deepEqual(w.bewaard('ritten').b, { id: 'b', status: 'aangekomen', kenteken: 'ja', gasten: 3, wie: 'b' }, 'een rij die het twee keer las, is ook van hemzelf');
});

test('de tekenaar en de schrijver tegelijk: getekend is wat er staat, en wie te laat is hoort het', async t => {
  const w = await opzet(t, { contracten: { c1: { id: 'c1', tekst: 'Tien uur', status: 'concept' } } }, app => {
    app.use(herkans.terugpunt);
    const c = () => state.db.data.contracten.c1;
    app.post('/api/teken', (req, res) => { if (c().tekst !== req.body.tekst) return res.status(409).json({ error: 'De tekst is gewijzigd.' }); c().status = 'getekend'; save(); res.json(c()); });
    app.post('/api/schrijf', (req, res) => { if (c().status !== 'concept') return res.status(409).json({ error: 'Dit contract is getekend.' }); c().tekst = req.body.tekst; save(); res.json(c()); });
    app.post('/api/terug', (_req, res) => { Object.assign(c(), { tekst: 'Tien uur', status: 'concept' }); save(); res.json({}); });
  });
  w.motor.traag = 15;
  const teken = () => w.post('/api/teken', { tekst: 'Tien uur' }), schrijf = () => w.post('/api/schrijf', { tekst: 'Twintig uur' });
  let uit = await Promise.all([teken(), schrijf()]);
  assert.deepEqual([uit.map(r => r.body.error || 'goed'), w.bewaard('contracten').c1.tekst], [['goed', 'Dit contract is getekend.'], 'Tien uur']);
  await w.post('/api/terug');
  uit = await Promise.all([schrijf(), teken()]);
  assert.deepEqual([uit.map(r => r.body.error || 'goed'), w.bewaard('contracten').c1.status], [['goed', 'De tekst is gewijzigd.'], 'concept']);
});
