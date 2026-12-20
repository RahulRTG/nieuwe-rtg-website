'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakSamenwerking } = require('../server/kern/samenwerking');

function wereld() {
  const a = { code: 'A', name: 'Maker', caps: ['creator'] };
  const b = { code: 'B', name: 'Opdrachtgever', caps: [] };
  const c = { code: 'C', name: 'Componist', caps: ['creator'] };
  const vreemd = { code: 'X', name: 'Buitenstaander', caps: [] };
  const db = { data: { suppliers: [a, b, c, vreemd], supplierTypes: {} }, capsVan: x => x.caps };
  const facturen = [], effecten = [];
  const deps = { db, save() {}, crypto, findSupplier: code => db.data.suppliers.find(x => x.code === code),
    facturatie: { vind: id => facturen.find(f => f.id === id), boekInBundel: data => {
      const f = { id: 'F' + facturen.length, nummer: 'RTG-1', verkoper: { code: data.verkoperCode },
        koper: data.koper, totaal: data.totaal, betaald: data.betaald, ref: data.ref };
      facturen.push(f); return { uit: { ok: true, factuur: f }, seinen: () => effecten.push(f.id) };
    } } };
  let api = maakSamenwerking(deps);
  const id = api.stelVoor(a, 'B', { bericht: 'Film en muziek', soort: 'video', budget: 120 }).id;
  api.beslis(b, id, 'accepteren');
  const lees = (s = a) => api.dossier(s, id).dossier;
  const payload = (s, actie, x = {}) => ({ id, actie, revisie: api.dossier(s, id).dossier?.revisie ?? db.data.samenwerkingen[0].uitvoering?.revisie ?? 0,
    idempotencyKey: crypto.randomUUID(), ...x });
  const doe = (s, actie, x) => api.dossierActie(s, payload(s, actie, x));
  const afspraak = () => ({ doel: 'Een film leveren', afspraak: 'Film en muziek, twee revisies, oplevering op afgesproken datum.',
    uitvoerder: 'A', beoordelaar: 'B', bedragCenten: 12000, gebruik: ['publicatie'], kanalen: 'Eigen website',
    gebied: 'Nederland', credits: 'A film, C muziek', bronverklaring: 'Eigen opname; muziek onder afzonderlijke toestemming.' });
  function akkoord(s) { const v = lees().afspraak; return doe(s, 'akkoord', { versie: v.nummer, hash: v.hash, bevestig: true }); }
  function start() { assert.equal(doe(a, 'afspraak', afspraak()).ok, true); akkoord(a); akkoord(b); }
  function lever() { return doe(a, 'opleveren', { versie: lees().afspraak.nummer, beschrijving: 'Eerste montage', bron: 'https://voorbeeld.test/film/v1' }); }
  function aanvaard() { return doe(b, 'beoordelen', { versie: lees().afspraak.nummer, levering: lees().leveringen.at(-1).nr, keuze: 'aanvaarden', toelichting: 'Voldoet aan de afspraak.' }); }
  return { a, b, c, vreemd, db, deps, lees, doe, payload, afspraak, akkoord, start, lever, aanvaard, facturen, effecten,
    get api() { return api; }, herstart() { api = maakSamenwerking(deps); }, id };
}

test('makers werken samen; een selectie wordt pas door de ontvanger aanvaard', () => {
  const w = wereld();
  assert.ok(w.api.stelVoor(w.a, 'C', { bericht: 'Samen muziek maken' }).id);
  const op = w.api.plaatsOproep(w.b, { titel: 'Film', budget: 120 });
  w.api.reageer(w.c, op.id, { bericht: 'Interesse' });
  const x = w.api.kies(w.b, op.id, 'C');
  assert.equal(w.api.kies(w.b, op.id, 'C').id, x.id);
  assert.equal(w.api.mijn(w.c).in.find(r => r.id === x.id).status, 'voorgesteld');
  assert.equal(w.api.beslis(w.c, x.id, 'accepteren').status, 'geaccepteerd');
  assert.equal(w.api.beslis(w.c, x.id, 'accepteren').herhaald, true);
});

test('teamtoegang volgt de aanvaarding en iedereen stemt met dezelfde versie in', () => {
  const w = wereld();
  assert.equal(w.doe(w.a, 'uitnodigen', { code: 'C' }).ok, true);
  assert.equal(w.api.dossier(w.c, w.id).status, 404);
  assert.equal(w.api.dossiers(w.c).uitnodigingen.length, 1);
  assert.equal(w.doe(w.a, 'afspraak', w.afspraak()).status, 409);
  assert.equal(w.doe(w.c, 'deelname', { keuze: 'aanvaarden' }).ok, true);
  w.doe(w.a, 'afspraak', w.afspraak()); w.akkoord(w.a); w.akkoord(w.b);
  assert.equal(w.lever().status, 409, 'derde deelnemer heeft nog niet ingestemd');
  w.akkoord(w.c);
  assert.equal(w.lever().ok, true);
  assert.equal(w.api.dossier(w.vreemd, w.id).status, 404);
});

test('versie, actor, eigen beoordeling en onbekende handelingen zijn harde poorten', () => {
  const w = wereld(); w.start();
  assert.equal(w.doe(w.a, 'akkoord', { versie: 1, hash: 'vreemd', bevestig: true }).status, 409);
  assert.equal(w.doe(w.vreemd, 'intrekken', { versie: 1, reden: 'Nee' }).status, 404);
  assert.equal(w.doe(w.a, 'toString').status, 400);
  assert.equal(w.doe(w.a, 'opleveren', { versie: 1, beschrijving: 'x', bron: 'javascript:alert(1)' }).status, 400);
  w.lever();
  assert.equal(w.doe(w.a, 'beoordelen', { versie: 1, levering: 1, keuze: 'aanvaarden', toelichting: 'Zelf' }).status, 403);
  assert.equal(w.aanvaard().ok, true);
  w.doe(w.a, 'afspraak', { ...w.afspraak(), doel: 'Nieuwe montage' });
  assert.equal(w.lees().afspraak.akkoorden.length, 0);
  assert.equal(w.lees().gebruik.beschikbaar, false);
  assert.equal(w.lees().versies[0].akkoorden.length, 2, 'historie blijft bestaan');
});

test('duurzame herhaalsleutel overleeft instantieherstart, wijziging en oude revisie weigeren', () => {
  const w = wereld(), p = w.payload(w.a, 'afspraak', w.afspraak());
  assert.equal(w.api.dossierActie(w.a, p).ok, true); w.herstart();
  assert.equal(w.api.dossierActie(w.a, p).herhaald, true);
  assert.equal(w.lees().versies.length, 1);
  assert.equal(w.api.dossierActie(w.a, { ...p, doel: 'Anders' }).status, 409);
  assert.equal(w.api.dossierActie(w.a, { ...p, idempotencyKey: crypto.randomUUID() }).status, 409);
});

test('hele keten: goedkeuring, verklaarde plaatsing, bronfactuur, ontvangst en correctie', () => {
  const w = wereld(); w.start(); w.lever(); w.aanvaard();
  assert.equal(w.lees().gebruik.beschikbaar, true);
  assert.equal(w.doe(w.a, 'publicatie', { versie: 1, levering: 1, gebruik: 'publicatie', bron: 'https://voorbeeld.test/film', kanaal: 'Eigen website', bevestig: true }).ok, true);
  assert.equal(w.lees().publicaties[0].herkomst, 'deelnemer-verklaart');
  const p = w.payload(w.a, 'factureren', { versie: 1, bevestig: true });
  const r = w.api.dossierActie(w.a, p);
  assert.equal(r.ok, true); assert.equal(w.facturen.length, 1);
  assert.equal(w.facturen[0].betaald, false);
  assert.equal(w.effecten.length, 0, 'geen melding voor de commit');
  r.naCommit(); assert.equal(w.effecten.length, 1);
  assert.equal(w.api.dossierActie(w.a, p).herhaald, true); assert.equal(w.facturen.length, 1);
  assert.equal(w.lees().financieel.status, 'openstaand');
  w.facturen[0].betaald = true;
  assert.equal(w.lees().financieel.status, 'ontvangst-verklaard');
  w.facturen[0].betaald = false;
  assert.equal(w.lees().financieel.status, 'openstaand', 'terugweg leest de actuele factuur');
  assert.equal(w.doe(w.a, 'afspraak', w.afspraak()).status, 409, 'gefactureerde afspraak niet herschrijven');
  assert.equal(w.doe(w.b, 'intrekken', { versie: 1, reden: 'Rechten betwist' }).ok, true);
  assert.equal(w.lees().gebruik.beschikbaar, false);
  assert.equal(w.lees().financieel.status, 'openstaand', 'intrekken wist geen verplichting');
  assert.equal(w.doe(w.a, 'publicatie', { versie: 1 }).status, 409);
  const af = w.api.afschrift(w.a, w.id);
  assert.equal(af.dossier.intrekkingen.length, 1);
  assert.match(af.nietZegt, /Niet digitaal ondertekend/);
  af.dossier.versies.length = 0;
  assert.equal(w.lees().versies.length, 1, 'export geeft geen schrijfbare verwijzing');
});

test('geen groei van historie bij ongeldige invoer, volle dossiers weigeren zonder afkappen', () => {
  const w = wereld(); w.start();
  const voor = JSON.stringify(w.db.data.samenwerkingen);
  assert.equal(w.doe(w.a, 'opleveren', { versie: 1, bron: 'file:///etc/passwd' }).status, 400);
  assert.equal(JSON.stringify(w.db.data.samenwerkingen), voor);
  const u = w.db.data.samenwerkingen[0].uitvoering;
  u.gebeurtenissen = Array.from({ length: 500 }, (_, nr) => ({ nr }));
  assert.equal(w.lever().status, 409);
  assert.equal(u.gebeurtenissen.length, 500);
});

test('dossier en afschrift lezen herhaald zonder domeinmutatie', () => {
  const w = wereld(); w.start();
  const voor = JSON.stringify(w.db.data.samenwerkingen);
  assert.deepEqual(w.api.dossier(w.a, w.id), w.api.dossier(w.a, w.id));
  assert.deepEqual(w.api.afschrift(w.a, w.id), w.api.afschrift(w.a, w.id));
  assert.equal(JSON.stringify(w.db.data.samenwerkingen), voor);
});

/* `bevestig` telt alleen als eigen veld van de invoer (kern/samenwerking-
   afspraak.js en kern/samenwerking-oplevering.js). Een `bevestig: true` die
   ERBIJ hangt aan Object.prototype, als gewoon veld of als getter, is geen
   instemming met de afspraak, meldt geen plaatsing en maakt geen factuur.
   Een eigen `bevestig: true` doet dat wel. */
test('een bevestig die ERBIJ hangt aan Object.prototype is geen instemming, plaatsing of factuur', async t => {
  for (const vorm of ['gewoon veld', 'getter']) {
    await t.test(vorm, () => {
      const w = wereld();
      const metErbij = fn => {
        Object.defineProperty(Object.prototype, 'bevestig', vorm === 'getter'
          ? { configurable: true, get: () => true } : { configurable: true, writable: true, value: true });
        try { return fn(); } finally { delete Object.prototype.bevestig; }
      };
      assert.equal(w.doe(w.a, 'afspraak', w.afspraak()).ok, true);
      const v = w.lees().afspraak;
      assert.equal(metErbij(() => w.doe(w.a, 'akkoord', { versie: v.nummer, hash: v.hash })).status, 400);
      assert.deepEqual(w.lees().afspraak.akkoorden, [], 'geen instemming');
      w.akkoord(w.a); w.akkoord(w.b); w.lever(); w.aanvaard();
      const [p, f] = metErbij(() => [
        w.doe(w.a, 'publicatie', { versie: 1, levering: 1, gebruik: 'publicatie', bron: 'https://voorbeeld.test/film', kanaal: 'Eigen website' }),
        w.doe(w.a, 'factureren', { versie: 1 })]);
      assert.deepEqual([p.status, f.status, w.lees().publicaties.length, w.facturen.length], [400, 400, 0, 0], 'geen plaatsing en geen factuur');
      assert.equal(w.doe(w.a, 'factureren', { versie: 1, bevestig: true }).ok, true, 'een eigen bevestig factureert wel');
      assert.equal(w.facturen.length, 1);
    });
  }
});

/* De uitvoeringsroute (routes/supplier/samenwerking.js) geeft alleen een
   eigen body door: een body die als gewoon veld ERBIJ hangt aan
   Object.prototype, bij een verzoek zonder eigen body, komt niet als invoer
   bij de samenwerking. */
test('de uitvoeringsroute geeft een body die ERBIJ hangt niet door als invoer', async () => {
  const routes = {}, gezien = [];
  require('../server/routes/supplier/samenwerking')({ app: { post: (pad, ...h) => { routes[pad] = h.at(-1); } },
    managerOnly: () => true, supplierAuth: (q, r, n) => n(),
    samenwerking: { dossierActieVast: async (s, data) => { gezien.push(data); return { status: 400, error: 'x' }; } } });
  const res = { status() { return this; }, json() { return this; } };
  Object.prototype.body = { actie: 'factureren', versie: 1, bevestig: true };
  try { await routes['/api/supplier/samenwerking/uitvoering']({ supplier: { code: 'A' } }, res); }
  finally { delete Object.prototype.body; }
  await routes['/api/supplier/samenwerking/uitvoering']({ supplier: { code: 'A' }, body: { actie: 'eigen' } }, res);
  assert.deepEqual(gezien.map(d => Object.keys(d)), [[], ['actie']], 'alleen de eigen body komt door');
});
