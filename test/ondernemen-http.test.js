'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');
const { registreerGratis } = require('../scripts/lib/gratisaccount');
let f, id, taakId, uitgave, indiening, scenarioBody;
test.before(async () => { f = await fixture(); id = await f.maakWerk(); });
test.after(async () => { if (f) await f.sluit(); });
test('werkruimtegrens, rollen, financiële veldafscherming en veilige lege stand', async () => {
  assert.equal((await f.api('/api/bedrijf/ondernemen')).status, 403);
  const ander = await f.maakRuimte('Andere organisatie');
  assert.equal((await f.beeld({}, { werkruimte: ander.werkruimte, lidToken: f.eigenaar.context.lidToken })).status, 403);
  const gevuld = await f.beeld();
  assert.equal(gevuld.body.totalen.length, 1);
  assert.equal(gevuld.body.totalen[0].valuta, 'EUR');
  const leeg = await f.beeld({}, { werkruimte: ander.werkruimte, beheerToken: ander.beheerToken });
  assert.equal(leeg.body.pagina.totaal, 0); assert.deepEqual(leeg.body.totalen, []);
  const beperkt = await f.lid('Uitvoering en verkoop', ['projectleider', 'verkoop']);
  const d = await f.beeld({}, beperkt.context);
  assert.equal(d.status, 200); assert.equal(d.body.opdrachten[0].geld, null);
  assert.equal(d.body.financieel, false);
  const geenGeld = await f.api('/api/bedrijf/ondernemen/scenario', { ...beperkt.context, projectId: id });
  assert.equal(geenGeld.status, 403); assert.ok(geenGeld.body.recht);
  const extern = await f.lid('Externe', ['extern']); assert.equal((await f.beeld({}, extern.context)).status, 403);
  assert.equal((await f.beeld({ offset: -1 })).status, 400);
});
test('leveranciersfactuur vraagt bevestigde bron, dezelfde opdracht, valuta en volledige prijs', async () => {
  const a = await f.doe('leverancier', { projectId: id, versie: 3, actie: 'aanvragen', leverancier: 'Locatiebedrijf',
    onderdeel: 'Zaal huren', datum: '2026-12-20', locatie: 'Haarlem', bedragMinor: 2000, voorwaarden: 'Een middag' });
  assert.equal(a.status, 200, JSON.stringify(a)); taakId = a.body.taakId;
  indiening = { ...f.eigenaar.context, projectId: id, leveranciersTaakId: taakId, bedrag: '20.00',
    omschrijving: 'Zaalhuur', begunstigde: 'Locatiebedrijf', factuur: 'LOC-1', idem: crypto.randomUUID() };
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', indiening)).status, 409);
  const account = await registreerGratis(f.base), sleutel = a.body.link.split('#leverancier=')[1];
  const besluit = await f.api('/api/werk-leverancier/besluit', { sleutel, versie: 1, keuze: 'bevestigen', naam: 'Planner', referentie: 'LOC-1' }, account.token);
  assert.equal(besluit.status, 200);
  const anderId = await f.maakWerk('Andere klant');
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', { ...indiening, projectId: anderId })).status, 404);
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', { ...indiening, bedrag: '19.99' })).status, 409);
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', { ...indiening, projectId: '__proto__' })).status, 404);
  const ongekoppeld = (await f.beeld()).body.opdrachten.find(p => p.id === id);
  assert.equal(ongekoppeld.geld.bekendeKostenMinor, 2000);
});
test('gelijktijdige herhaling maakt één uitgave, zonder dubbele kosten; andere gegevens worden geweigerd', async () => {
  const r = await Promise.all([f.api('/api/bedrijf/uitgave/maak', indiening), f.api('/api/bedrijf/uitgave/maak', indiening)]);
  r.forEach(x => assert.equal(x.status, 200, JSON.stringify(x))); uitgave = r[0].body.uitgave.id;
  assert.equal(r[1].body.uitgave.id, uitgave);
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', { ...indiening, omschrijving: 'Andere inhoud' })).status, 409);
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', { ...indiening, idem: crypto.randomUUID() })).status, 409);
  const p = (await f.beeld()).body.opdrachten.find(x => x.id === id);
  assert.equal(p.geld.bekendeKostenMinor, 2000); assert.equal(p.geld.uitgaven.length, 1);
  assert.deepEqual(p.geld.gedekteLeveranciers, [taakId]);
  assert.ok(p.signalen.some(s => s.code === 'goedkeuring'));
  scenarioBody = { ...f.eigenaar.context, projectId: id, bronVersie: p.bronVersie, prijsMinor: 15000,
    minuten: 120, uurtariefMinor: 3000, overigeKostenMinor: 1000, inkoopWijzigingBp: 0 };
});
test('scenario is reproduceerbaar en alleen-lezen; gewijzigde goedkeuring maakt de bronversie oud', async () => {
  const r = await f.api('/api/bedrijf/ondernemen/scenario', scenarioBody);
  assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.body.uitkomst.ruimteMinor, 6000);
  assert.deepEqual((await f.api('/api/bedrijf/ondernemen/scenario', scenarioBody)).body, r.body);
  assert.equal((await f.beeld()).body.opdrachten.find(x => x.id === id).geld.afgesprokenMinor, 12000);
  assert.equal((await f.api('/api/bedrijf/keur', { ...f.eigenaar.context, soort: 'uitgave', id: uitgave, recht: 'geld.goedkeuren' })).status, 409);
  const tweede = await f.lid('Andere goedkeurder', ['directie']);
  assert.equal((await f.api('/api/bedrijf/keur', { ...tweede.context, soort: 'uitgave', id: uitgave, recht: 'geld.goedkeuren' })).status, 200);
  assert.equal((await f.api('/api/bedrijf/ondernemen/scenario', scenarioBody)).status, 409);
  assert.equal((await f.api('/api/bedrijf/uitgave/betaald', { ...tweede.context, id: uitgave, kenmerk: 'BANK-LOC-1' })).status, 200);
  const p = (await f.beeld()).body.opdrachten.find(x => x.id === id);
  assert.equal(p.geld.uitgaven[0].stand, 'betaald genoteerd'); assert.equal(p.geld.bekendeKostenMinor, 2000);
  assert.equal(p.geld.ontvangstMinor, null, 'betaalde inkoop is geen klantontvangst');
});
test('rechtenintrekking geldt vóór herhaalsleutel; harde herstart behoudt de verbinding en ontvangst', async () => {
  const leessleutel = crypto.randomUUID();
  assert.equal((await f.beeld({ idem: leessleutel })).body.financieel, true);
  const rollen = rollen => f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen });
  assert.equal((await rollen(['projectleider', 'verkoop'])).status, 200);
  assert.equal((await f.api('/api/bedrijf/uitgave/maak', indiening)).status, 403);
  assert.equal((await f.beeld()).body.opdrachten.find(x => x.id === id).geld, null);
  assert.equal((await f.beeld({ idem: leessleutel })).body.financieel, false, 'geen oud financieel leesantwoord uit een generieke cache');
  await rollen(['directie']); await f.herstart();
  const herhaald = await f.api('/api/bedrijf/uitgave/maak', indiening);
  assert.equal(herhaald.status, 200); assert.equal(herhaald.body.uitgave.id, uitgave); assert.equal(herhaald.body.herhaald, true);
  const p = (await f.beeld()).body.opdrachten.find(x => x.id === id);
  assert.equal(p.geld.bekendeKostenMinor, 2000); assert.equal(p.geld.uitgaven[0].stand, 'betaald genoteerd');
});

test('dezelfde expliciete Idempotency-Key omzeilt geen ingetrokken geldrecht', async () => {
  const lid = await f.lid('Cachecontrole', ['directie']);
  const headers = { 'Idempotency-Key': crypto.randomUUID() };
  const b = { ...lid.context, omschrijving: 'Cachefactuur', begunstigde: 'Leverancier', bedrag: 7, idem: crypto.randomUUID() };
  const aanroep = (pad, body) => f.api(pad, body, undefined, headers);
  assert.equal((await aanroep('/api/bedrijf/uitgave/maak', b)).status, 200);
  assert.equal((await aanroep('/api/bedrijf/ondernemen', lid.context)).body.financieel, true);
  assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: lid.id, rollen: ['projectleider', 'verkoop'] })).status, 200);
  assert.equal((await aanroep('/api/bedrijf/uitgave/maak', b)).status, 403);
  assert.equal((await aanroep('/api/bedrijf/ondernemen', lid.context)).body.financieel, false);
});
