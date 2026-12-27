/* TELT EEN ZAAK OP EEN VESTIGING NU NOG MEE? De kern, laag voor laag.

   Een beheerder hangt de zaak aan een vestiging van zijn eigen bedrijf. Wordt hij als
   beheerder weggehaald, dan mag die oude aantekening niets meer openen, niets meer
   tellen en niemand meer in de weg zitten (server/kern/concern/vestigingzaak.js).
   Langs de echte routes staat dat in concern-oudbeheerder.test.js.

   `register` is het personeelsregister: "ZAAK user-N" staat erin als N daar nu
   beheerder is. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');

const OUD = 'user-7', NIEUW = 'user-8';
function wereld(extra) {
  const register = new Set(['GLAS ' + OUD, 'BAKKER ' + OUD]);
  const suppliers = { GLAS: { code: 'GLAS', name: 'Glashelder', type: 'restaurant', city: '', menu: [], org: 'x' },
    BAKKER: { code: 'BAKKER', name: 'De Bakker', type: 'restaurant', city: 'Haarlem', menu: [{ id: 'm' }], org: 'x' } };
  const db = { writable: true, data: { supplierTypes: { restaurant: { caps: ['menu', 'orders'] } } }, capsVan: () => ['orders'] };
  const save = () => {};
  const K = require('../server/kern/concern')({ db, save, crypto, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n),
    findSupplier: c => suppliers[String(c || '').toUpperCase()] || null, vandaag: () => '2026-12-22',
    beheertZaak: (code, key) => register.has(code + ' ' + key),
    bewerkCollectie: (typen, werk) => werk({ concern: db.data.concern, staffInvites: {} }), ...extra });
  const plek = (eigenaar, naam) => {
    const e = K.entiteitVind(K.entiteitNieuw(eigenaar, { naam: naam + ' BV', land: 'NL', rechtsvorm: 'bv' }).entiteit.id);
    return { e, v: K.vestigingVind(K.vestigingNieuw(e, { naam }).vestiging.id) };
  };
  const koppel = (p, code = 'GLAS') => K.vestigingUnit(p.v, code, c => register.has(c + ' ' + p.e.eigenaar));
  return { K, db, register, suppliers, plek, koppel };
}
const TEAM = [{ id: 1, naam: 'Nora Prins', rol: 'Bediening', memberId: 21 }];

test('zolang de eigenaar beheerder is, telt de zaak overal mee; daarna nergens; en daarna weer', () => {
  const w = wereld(), p = w.plek(OUD, 'Kade');
  assert.equal(w.koppel(p).ok, true);
  assert.equal(w.koppel(p, 'BAKKER').ok, true);
  assert.equal(w.K.tijdZet(p.e.id, 'vergunning', { waarde: 'Horeca', van: '2026-01-01', tot: '2027-01-05', bronSoort: 'register', bronDetail: 'Gemeente', wie: OUD }).ok, true);
  const uniek = (lijst) => [...new Set(lijst)].sort();
  const lees = () => {
    const b = w.K.vestigingBeeld(p.v), r = w.K.concernReadiness(p.e);
    return { aantal: b.aantalUnits, profiel: uniek(b.bedrijfsprofiel.activiteiten.flatMap(a => a.units)), weg: b.bedrijfsprofiel.ontbrekendeUnits,
      telling: w.K.concernOverzicht(OUD).telling.zaken, boom: w.K.concernBoom(p.e.concern).aantal.units,
      raakt: w.K.concernImpact(OUD, {}).raakt.zaken, fusie: w.K.concernFusieBeeld(p.e, p.e).verhuist.zaken,
      verloopt: w.K.concernGeraaktDoorVerloop(p.e.id, 60).flatMap(x => x.raakt.zaken).sort(),
      live: w.K.concernLaunch(p.e).capabilities.map(c => c.zaak).sort(), waar: (w.K.vestigingVanUnit('GLAS') || {}).id || null,
      punten: r.delen.find(d => d.id === 'operations').punten.map(x => x.wat) };
  };
  const eerst = lees();
  assert.deepEqual({ ...eerst, punten: null }, { aantal: 2, profiel: ['BAKKER', 'GLAS'], weg: [], telling: 2, boom: 2, raakt: 2, fusie: 2,
    verloopt: ['BAKKER', 'GLAS'], live: ['BAKKER', 'GLAS'], waar: p.v.id, punten: null });
  assert.deepEqual(eerst.punten, ['Glashelder staat niet op de kaart.']);

  w.register.delete('GLAS ' + OUD);
  const weg = lees();
  assert.deepEqual({ ...weg, punten: null }, { aantal: 1, profiel: ['BAKKER'], weg: ['GLAS'], telling: 1, boom: 1, raakt: 1, fusie: 1,
    verloopt: ['BAKKER'], live: ['BAKKER'], waar: null, punten: null });
  assert.equal(weg.punten.length, 1);
  assert.match(weg.punten[0], /niet \(meer\) als beheerder bij Glashelder/, 'over de inrichting van die zaak leest hij niets meer, alleen waarom');
  const unit = w.K.vestigingBeeld(p.v).units.find(u => u.code === 'GLAS');
  assert.deepEqual([unit.naam, unit.genre], ['Glashelder', null]);
  assert.match(unit.vervallen.uitleg, /telt daarom niet mee/); assert.match(unit.vervallen.hoe, /opnieuw als beheerder.*maak de koppeling dan los/);
  assert.equal(w.K.vestigingBeeld(p.v).units.find(u => u.code === 'BAKKER').vervallen, undefined, 'zijn andere zaak merkt er niets van');

  w.register.add('GLAS ' + OUD);
  assert.deepEqual(lees(), eerst, 'weer beheerder: alles staat er weer, zonder opnieuw te koppelen');
});

test('een oud-beheerder krijgt geen namen uit het team, en niemand komt nog bij hem in dienst', async () => {
  const w = wereld(), p = w.plek(OUD, 'Kade'), persoon = 'user-21';
  w.koppel(p);
  let gelezen = 0; const personeel = () => { gelezen++; return TEAM; };
  const vraag = { zaak: 'GLAS', vestiging: p.v.id, personeel };
  assert.deepEqual(w.K.dienstverbandInhaal(vraag).voorstel.map(x => x.naam), ['Nora Prins'], 'tegenproef: als beheerder ziet hij haar');
  assert.equal(gelezen, 1);

  w.register.delete('GLAS ' + OUD);
  for (const keuze of [undefined, [1]]) {
    const r = w.K.dienstverbandInhaal({ ...vraag, keuze });
    assert.equal(r.status, 403); assert.match(r.error, /niet \(meer\) als beheerder bij Glashelder/); assert.ok(r.uitleg);
    assert.doesNotMatch(JSON.stringify(r), /Nora|voorstel|Bediening/);
  }
  assert.equal(gelezen, 1, 'het personeelsregister gaat niet eens open');
  assert.equal(w.K.dienstverbandInhaal({ zaak: 'BAKKER', vestiging: p.v.id, personeel }).status, 404, 'een zaak die er nooit hing blijft een 404');

  assert.equal(w.K.dienstverbandUitAanname({ zaak: 'GLAS', persoon, rol: 'Kok' }).gemaakt, false);
  const bron = w.K.dienstverbandBronVoorAanname({ zaak: 'GLAS', persoon, rol: 'Kok' });
  assert.equal(bron.entiteit, undefined); assert.match(bron.reden, /geen open vestiging/);
  assert.equal(w.K.dienstverbandToets({ zaak: 'GLAS', periode: '2026-12', personeel: [{ id: 1, memberId: 21 }] }).getoetst, false);
  assert.deepEqual(w.K.employmentVanPersoon(persoon, true), []);
});

test('wat er al stond blijft staan: een dienstverband eindigt niet doordat de werkgever beheerder af is', () => {
  const w = wereld(), p = w.plek(OUD, 'Kade');
  w.koppel(p);
  assert.equal(w.K.dienstverbandUitAanname({ zaak: 'GLAS', persoon: 'user-21', rol: 'Kok' }).gemaakt, true);
  w.register.delete('GLAS ' + OUD);
  assert.deepEqual(w.K.employmentVanEntiteit(p.e.id, false).map(m => m.rol), ['Kok']);
  assert.equal(w.K.werkOverzicht('user-21').werkplekken.length, 1);
});

test('een aanname die al liep, landt niet meer bij hem als hij er intussen uit is', async () => {
  const w = wereld(), p = w.plek(OUD, 'Kade'), wie = { zaak: 'GLAS', persoon: 'user-21', rol: 'Kok' };
  w.koppel(p);
  const aanname = { id: 'sinv-0123456789abcdef', controleer: () => true, bron: w.K.dienstverbandBronVoorAanname(wie) };
  assert.equal(aanname.bron.vestiging, p.v.id);
  w.register.delete('GLAS ' + OUD);
  const r = await w.K.dienstverbandUitAanname({ ...wie, aanname });
  assert.equal(r.gemaakt, false); assert.match(r.reden, /werkgever of vestiging is gewijzigd/);
  w.register.add('GLAS ' + OUD);
  assert.equal((await w.K.dienstverbandUitAanname({ ...wie, aanname })).gemaakt, true, 'tegenproef: staat de koppeling, dan lukt dezelfde aanname');
});

test('de plek is vrij voor de beheerder van nu, en wie geen beheerder is hoort altijd hetzelfde', () => {
  const w = wereld(), a = w.plek(OUD, 'Kade'), b = w.plek(NIEUW, 'Markt'), c = w.plek('user-9', 'Elders');
  const vrij = w.koppel(c); w.koppel(a);
  assert.equal(vrij.status, 403); assert.deepEqual(w.koppel(c), vrij, 'of er al een vestiging aan hangt, gaat een buitenstaander niet aan');

  w.register.add('GLAS ' + NIEUW);
  const wacht = w.koppel(b);
  assert.equal(wacht.status, 409); assert.match(wacht.uitleg, /Een andere beheerder koppelde haar/);
  assert.deepEqual(w.K.vestigingKoppelkeuzes(['GLAS']), [], 'en zij wordt hem niet aangeboden');
  const eigen = w.plek(OUD, 'Tweede');
  assert.match(w.koppel(eigen).uitleg, /daar los te maken en hier aan te wijzen/, 'van uzelf: dan is verplaatsen het antwoord');

  w.register.delete('GLAS ' + OUD);
  assert.deepEqual(w.K.vestigingKoppelkeuzes(['GLAS']).map(z => z.code), ['GLAS']);
  assert.equal(w.koppel(b).ok, true);
  assert.equal(w.K.vestigingVanUnit('GLAS').id, b.v.id);
  assert.deepEqual([a.v.units, b.v.units], [[], ['GLAS']], 'de vervallen aantekening is weg');

  /* Komt de oude terug, dan hangt de zaak nog steeds op een plek. */
  w.register.add('GLAS ' + OUD);
  assert.equal(w.K.vestigingVanUnit('GLAS').id, b.v.id);
  assert.equal(w.koppel(a).status, 409);
});

test('losmaken kan altijd, ook als de koppeling al vervallen is', () => {
  const w = wereld(), p = w.plek(OUD, 'Kade');
  w.koppel(p); w.register.delete('GLAS ' + OUD);
  const versie = w.K.vestigingBeeld(p.v).bedrijfsprofiel.versie;
  const voorstel = w.K.vestigingZaakVoorstel(p.v, { actie: 'losmaken', code: 'GLAS', profielVersie: versie }, () => false);
  assert.equal(voorstel.ok, true, JSON.stringify(voorstel));
  assert.equal(w.K.vestigingUnitLos(p.v, 'GLAS').ok, true);
  assert.deepEqual(w.K.vestigingBeeld(p.v).units, []);
});

test('een momentopname zet een zaak die nu bij een ander hangt niet terug', () => {
  const w = wereld(), a = w.plek(OUD, 'Kade'), b = w.plek(NIEUW, 'Markt');
  w.koppel(a); w.koppel(a, 'BAKKER');
  const op = w.K.concernOpnameMaak(OUD, 'voor de wissel');
  w.register.delete('GLAS ' + OUD); w.register.add('GLAS ' + NIEUW); w.koppel(b); w.register.add('GLAS ' + OUD);
  assert.equal(w.K.concernOpnameHerstel(OUD, op.opname ? op.opname.id : op.id).ok, true);
  assert.deepEqual(w.K.vestigingVind(a.v.id).units, ['BAKKER']);
  assert.equal(w.K.vestigingVanUnit('GLAS').id, b.v.id);
});

test('het concernvoorstel zegt het als de zaak niet meekwam', () => {
  /* Twee beheerders van dezelfde zaak: de een heeft haar al aan zijn vestiging hangen, de
     ander neemt het voorstel over. Zijn vestiging is dan leeg, en dat hoort hij te lezen. */
  const o = { id: 'ond-1', eigenaar: NIEUW, naam: 'Van de nieuwe' };
  const w = wereld({ ondernemingVind: id => (id === o.id ? o : null), ondernemingZaak: () => w.suppliers.GLAS });
  const a = w.plek(OUD, 'Kade'); w.koppel(a); w.register.add('GLAS ' + NIEUW);
  const r = w.K.concernDiscoveryNeem(NIEUW, o.id, { naam: 'Nieuw BV' });
  assert.deepEqual([r.ok, r.gedaan.vestigingen, r.gedaan.zaken], [true, 1, 0]);
  assert.match(r.nietGelukt[0], /hangt nog niet aan de vestiging.*hoort al bij een andere vestiging/);
  assert.match(r.uitleg, /hangt nog niet/); assert.doesNotMatch(r.uitleg, /Alles is overgenomen/);

  const vrij = wereld({ ondernemingVind: () => o, ondernemingZaak: () => vrij.suppliers.GLAS }); vrij.register.add('GLAS ' + NIEUW);
  const goed = vrij.K.concernDiscoveryNeem(NIEUW, o.id, { naam: 'Nieuw BV' });
  assert.deepEqual([goed.gedaan.vestigingen, goed.gedaan.zaken, goed.nietGelukt], [1, 1, []]);
  assert.match(goed.uitleg, /Alles is overgenomen/);
});

test('zonder de vraag aan het personeelsregister telt geen enkele zaak mee', () => {
  for (const beheertZaak of [undefined, () => undefined, () => 'ja', () => ({})]) {
    const w = wereld({ beheertZaak }), p = w.plek(OUD, 'Kade');
    assert.equal(w.K.vestigingUnit(p.v, 'GLAS', () => true).ok, true);
    assert.equal(w.K.vestigingVanUnit('GLAS'), null);
    assert.equal(w.K.vestigingBeeld(p.v).aantalUnits, 0);
  }
});

test('niemand leest de zaken van een vestiging zelf: die vraag staat op een plek', () => {
  /* Wie `.units` leest, leest de aantekening van toen. Alleen de vestiging zelf (die haar
     schrijft) mag dat, en wie erbij vertelt wat er vervallen is. */
  const map = path.join(__dirname, '..', 'server'), raak = [];
  (function loop(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'data') loop(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      const t = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      if (/\.units\b/.test(t)) raak.push(path.relative(map, p));
    }
  })(map);
  assert.deepEqual(raak.filter(p => /concern|vestiging|vrijheid|bedrijf|payroll/.test(p)).sort(), [
    'kern/concern/bedrijfsprofiel.js',   // het profiel krijgt alleen bronnen die meetellen (plek.bron)
    'kern/concern/graaf.js',             // telt de uitkomst van vestigingZaken op
    'kern/concern/readiness.js',         // vraagt vestigingVervallen en zegt waarom
    'kern/concern/vestiging-voorstel.js', 'kern/concern/vestiging.js', 'kern/concern/vestigingzaak.js',
    'kern/concern/verandering.js'        // de momentopname, zonder wat nu bij een ander hangt
  ].sort());
});
