/* DE DATUM WIJKT AF, EN HET PROFIEL MAG INTUSSEN NIET VERDWIJNEN (server/foundation/gezinachttien-balie.js,
   en -bewaar.js). De modules zelf op een eigen opslag met een eigen klok; langs de echte routes staat het in
   test/lus-achttien-ouder.test.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const DAG = 86400000;

/* Een gezin met een zoon van 1995; `meer` zet er gezinsleden bij, `was` eerdere geboortedatums. */
function huis({ document = '1995-03-04', geboren = '1995-03-04', meer = {}, was } = {}) {
  let t = Date.now();
  const kind = Object.assign({ id: 'k', rol: 'kind', naam: 'Daan', codenaam: 'Stille Uil', geboren }, was ? { geborenWas: was } : {});
  const gezin = { code: 'AAAAAA', naam: 'Thuis', eigenaar: { userId: 7, codenaam: 'Rode Vos' }, profielen: { o: { id: 'o', rol: 'beheerder', naam: 'Kim', account: { userId: 7 } }, k: kind, ...meer } };
  const F = { gezinnen: { AAAAAA: gezin } }, berichten = [], docs = { 9: document };
  const gctx = { G: () => F.gezinnen, F: () => F, save() {}, nu: () => new Date(t).toISOString(), rid: () => 'x' + Math.random(), schoon: v => v, db: { data: {} },
    eigenVeld: (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined), bewerkCollectie: async (_, fn) => fn(F), gezinstoken: { sluit() {}, wijst: () => null },
    teVaak: () => false, misluktePoging() {}, goedePoging() {}, tokenUit: () => null, geboorteInfo: () => null };
  const m = require('../server/foundation/gezinachttien')(gctx, { volwassenAccount: () => true, aanGezinslid() {}, wisGezin: g => { delete F.gezinnen[g.code]; } });
  m.setMelder((key, n) => berichten.push([key, n.title])); m.hulp.setDocument(id => docs[id] || null);
  const wie = (userId = 9, naam = 'daan jansen') => ({ userId, codenaam: 'C' + userId, geboren: docs[userId], uitDocument: true, heet: n => naam.split(' ').includes(n) });
  const vraag = w => m.hulp.vraag(w || wie(), { naam: 'Daan', kenmerk: 'AAAAAA' });
  const rij = () => m.hulp.rij('user-1')[0];
  const geef = (besluit = 'vrijgeven') => m.hulp.beslis({ id: rij().id, besluit, reden: 'Document gezien.', door: 'user-1', noteer: async () => ({ ok: true }) });
  // het gezin verdwijnt: wat blijft er staan?
  const weg = () => { const g = m.houd(F.gezinnen.AAAAAA); if (g) F.gezinnen.AAAAAA = g; else delete F.gezinnen.AAAAAA; return !!g; };
  return { F, m, docs, wie, vraag, rij, geef, weg, berichten, verder: d => { t += d * DAG; }, profiel: () => ((F.gezinnen.AAAAAA || {}).profielen || {}).k };
}

test('1. alleen een nauwe typfout gaat vrij; de medewerker leest wat voor verschil het is', async () => {
  // ZAKT OP: weeg() dat elke afwijking met dezelfde voornaam vrijgeeft
  const uitkomst = [];
  for (const document of ['1996-03-04', '1995-04-03', '1995-03-05', '1975-03-04', '1975-08-21', '1995-04-05', '1996-03-05']) {
    const h = huis({ document }); await h.vraag(); const r = h.rij();
    assert.deepEqual([r.gevonden, r.datumKlopt, r.naamKlopt], [true, false, true], document);
    assert.ok(!JSON.stringify(r).includes('1995') && !JSON.stringify(r).includes(document), 'geen datum op het scherm');
    const g = await h.geef(); assert.equal(g.error, r.dicht, 'de weigering zegt hetzelfde als het scherm');
    uitkomst.push([document, r.kanVrij, r.verschil, g.status || 200]);
  }
  const cijfer = 'Er is een cijfer anders.', groot = 'Het verschil is groter dan een typfout.';
  assert.deepEqual(uitkomst, [['1996-03-04', true, cijfer, 200], ['1995-04-03', true, 'Dag en maand zijn omgewisseld.', 200], ['1995-03-05', true, cijfer, 200],
    ['1975-03-04', true, cijfer, 200], ['1975-08-21', false, groot, 409], ['1995-04-05', false, groot, 409], ['1996-03-05', false, groot, 409]]);
});

test('2. bij een typfout telt de voornaam niet als een volwassene in het gezin ook zo heet; met de goede datum wel', async () => {
  const vader = { v: { id: 'v', rol: 'ouder', naam: 'Daan' } };
  const h = huis({ document: '1996-03-04', meer: vader }); await h.vraag();
  assert.equal(h.rij().kanVrij, false); assert.match(h.rij().dicht, /ander gezinslid/);
  const goed = huis({ meer: vader }); await goed.vraag();
  assert.equal(goed.rij().kanVrij, true, 'de datum van het document bewijst het zelf');
});

test('3. wie al bij het gezin hoort krijgt niets, ook een uitgenodigde ouder met alleen een passkey', async () => {
  // ZAKT OP: accountInGezin zonder passkey
  const h = huis({ document: '1996-03-04', meer: { v: { id: 'v', rol: 'beheerder', naam: 'Papa', passkey: { userId: 9 } } } });
  await h.vraag(); assert.equal(h.rij().gevonden, false);
  // hij wordt pas lid van het gezin nadat hij het vroeg
  const l = huis(); await l.vraag(); assert.equal(l.rij().kanVrij, true);
  l.F.gezinnen.AAAAAA.profielen.v = { id: 'v', rol: 'ouder', naam: 'Papa', passkey: { userId: 9 } };
  assert.equal(l.rij().kanVrij, false); assert.equal((await l.geef()).status, 409);
  // en zo'n ouder beslist ook niet als medewerker
  l.F.gezinnen.AAAAAA.profielen.v.passkey.userId = 1; assert.equal(l.rij().nietVoorU, true);
  // de passkey op het profiel zelf is van de jongere, en sluit hem niet uit
  const j = huis(); j.profiel().passkey = { userId: 9 }; await j.vraag(); assert.equal(j.rij().kanVrij, true);
});

test('4. de oude datum blijft staan tot de jongere kiest', async () => {
  // ZAKT OP: beslis() dat geborenWas wist
  const h = huis({ document: '1996-03-04', was: ['1995-01-01'] }); await h.vraag(); assert.equal((await h.geef()).ok, true);
  assert.deepEqual([h.profiel().geboren, h.profiel().geborenWas], ['1996-03-04', ['1995-01-01', '1995-03-04']]);
  // was het de verkeerde, dan is de echte na de dertig dagen nog te vinden
  h.verder(31); h.docs[8] = '1995-03-04'; await h.vraag(h.wie(8));
  assert.deepEqual([h.rij().datumKlopt, h.rij().kanVrij], [true, true]);
  assert.equal((await h.geef()).ok, true);
  const k = await h.m.kies(h.wie(8), { vrijgave: true, akkoord: true });
  assert.equal(k.ok, true, JSON.stringify(k)); assert.equal(h.profiel().geborenWas, undefined, 'na de keuze is hij weg');
});

test('5. een vrijgave houdt het profiel tot de dag die de jongere leest, en niet langer', async () => {
  // ZAKT OP: ruim() dat alleen naar bewaardTot kijkt
  const h = huis(); await h.vraag(); assert.equal(h.weg(), true);
  h.verder(20); assert.equal((await h.geef()).ok, true);
  h.verder(29); h.m.ronde(); // dag 49: de dertig dagen van het gezin zijn om, de vrijgave niet
  assert.equal(h.m.hulp.mijn(9).stand, 'vrij'); assert.ok(h.profiel(), 'er staat nog wat hij mag overnemen');
  h.verder(2); h.m.ronde(); assert.equal(h.profiel(), undefined, 'daarna gaat het weg');
});

test('6. een vraag die bij RTG ligt houdt het profiel zestig dagen langer, en dan is het klaar', async () => {
  const h = huis(); await h.vraag(); h.weg();
  h.verder(45); h.m.ronde(); assert.ok(h.profiel(), 'RTG was te laat, niet de jongere');
  h.verder(46); h.m.ronde(); assert.equal(h.profiel(), undefined, 'na negentig dagen ook zonder besluit');
  // geen vraag die kan slagen, geen uitstel
  const n = huis({ document: '1975-08-21' }); await n.vraag(); n.weg();
  n.verder(31); n.m.ronde(); assert.equal(n.profiel(), undefined);
});

test('7. de bewaartermijn van een ongebruikt gezin wacht op een vrijgave', () => {
  const oud = new Date(Date.now() - 500 * DAG).toISOString(), g = { code: 'AAAAAA', at: oud, eigenaar: { userId: 7, at: oud }, profielen: {}, bewaren: { soort: 'ongebruikt', aangekondigd: oud } };
  const gewist = [], veeg = heeftVrijgave => require('../server/foundation/gezinbewaren')({ G: () => ({ AAAAAA: g }), save() {}, nu: () => new Date().toISOString(),
    heeftGezinscode: () => true, wisGezin: x => gewist.push(x.code), heeftVrijgave }).veeg({ echt: true }).gewist;
  assert.deepEqual([veeg(() => true), veeg(() => false), gewist], [0, 1, ['AAAAAA']]);
});

test('8. verdwijnt het gezin, dan houdt ook wie volgens een eerdere datum 18 is dertig dagen', () => {
  // ZAKT OP: houd() dat alleen naar de datum van nu kijkt
  const jong = new Date(Date.now() - 8 * 365.25 * DAG).toISOString().slice(0, 10);
  const h = huis({ geboren: jong, was: ['1995-03-04'] });
  assert.equal(h.weg(), true); assert.ok(h.profiel());
  h.verder(29); h.m.ronde(); assert.ok(h.profiel()); h.verder(2); h.m.ronde(); assert.equal(h.profiel(), undefined);
  assert.equal(huis({ geboren: jong }).weg(), false, 'een kind van acht zonder eerdere datum gaat mee met het gezin');
});
