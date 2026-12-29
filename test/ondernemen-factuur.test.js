'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function wereld() {
  const x = { stand: 'bevestigd', voorstel: 'Werk', akkoord: { door: 'klant' }, bedragMinor: 10000, valuta: 'EUR', decimalen: 2, versie: 3, klantId: 'k' };
  const w = { code: 'WA', entiteitId: 'e', projecten: { p: { id: 'p', praktijkRef: 'kans' } }, kansen: { kans: { praktijk: x } }, klanten: { k: { id: 'k', naam: 'Klant' } } };
  const e = { id: 'e', onderneming: 'o', eigenaar: 'user-7' }, o = { id: 'o', eigenaar: 'user-7', supplierCode: 'ZAAK' };
  /* user-7 is beheerder van twee zaken, met een open account. */
  const stand = { beheert: new Set(['ZAAK', 'ANDER']), open: true };
  const accounts = { staffByMember: (code, id) => (id === 7 && stand.beheert.has(code) ? { role: 'manager' } : null), getUserById: id => ({ id }), isActief: () => stand.open };
  const kern = { accounts, concernWerk: { entiteitVind: () => e }, ondernemingVind: () => o, findSupplier: code => ({ code, name: 'Eigen bedrijf', land: 'NL' }) };
  const f = require('../server/bedrijf/ondernemen-factuur')({ kern, crypto, log() {} });
  const g = { w, l: { rtgKey: 'user-7' } }, b = { projectId: 'p', betaaltermijn: 30, regels: [{ omschrijving: 'Werk', aantal: 1, stukMinor: 10000, btw: 21 }] };
  return { f, g, b, x, e, o, kern, stand };
}
test('gewijzigde bron, verkoper of klant maakt factuurvoorbeeld ongeldig', () => {
  for (const verander of [a => a.x.versie++, a => a.g.w.klanten.k.naam = 'Nieuw', a => a.o.supplierCode = 'ANDER']) {
    const a = wereld(), p = a.f.voorbereiding(a.g, a.b); assert.equal(p.ok, true);
    verander(a); assert.equal(a.f.boek(a.g, { ...a.b, akkoord: true, bronVersie: p.bronVersie }).status, 409);
  }
});
test('vreemde eigenaar, ontbrekende bron, JPY en niet-geaccepteerd werk zijn geblokkeerd', () => {
  for (const verander of [a => a.e.eigenaar = 'ander', a => a.g.w.entiteitId = null, a => a.x.valuta = 'JPY', a => a.x.akkoord = null]) {
    const a = wereld(); verander(a); assert.ok(a.f.voorbereiding(a.g, a.b).error);
  }
});
/* De koppeling van een onderneming aan een zaak is een aantekening van toen;
   factureren in de naam van die zaak mag alleen wie er NU beheerder is, met een
   open account (kern/onderneming/zaakband.js). */
test('wie bij de zaak geen beheerder meer is, maakt, boekt en leest in haar naam geen factuur', () => {
  for (const [weg, terug] of [[s => s.beheert.delete('ZAAK'), s => s.beheert.add('ZAAK')], [s => { s.open = false; }, s => { s.open = true; }]]) {
    const a = wereld(), p = a.f.voorbereiding(a.g, a.b), geroepen = []; assert.equal(p.ok, true);
    a.kern.facturatie = { vind: () => ({ id: 'F1', ref: 'werk:WA:p', verkoper: { code: 'ZAAK' } }), boekInBundel: () => { geroepen.push('boek'); return { uit: { factuur: { id: 'F1' } } }; } };
    weg(a.stand);
    for (const doe of [() => a.f.verkoper(a.g), () => a.f.voorbereiding(a.g, a.b), () => a.f.boek(a.g, { ...a.b, akkoord: true, bronVersie: p.bronVersie }),
      () => a.f.vind(a.g, a.b), () => a.f.voorbereiding(a.g, { ...a.b, documentSoort: 'creditnota' }), () => a.f.voorbereiding(a.g, { ...a.b, documentSoort: 'betaalregeling' })]) {
      const r = doe(); assert.deepEqual([r.status, r.recht], [403, 'zaak.beheerder']);
      assert.match(r.error, /niet \(meer\) als beheerder bij Eigen bedrijf\. Daarom kan dit hier niet\./); assert.match(r.uitleg, /opnieuw als beheerder uit te nodigen/);
    }
    assert.deepEqual([geroepen, a.x.factuurRef, a.x.versie], [[], undefined, 3], 'er is niets geboekt');
    terug(a.stand);
    assert.equal(a.f.boek(a.g, { ...a.b, akkoord: true, bronVersie: p.bronVersie }).ok, true, 'weer beheerder: het voorbeeld van toen klopt nog');
    assert.equal(a.f.vind(a.g, a.b).factuur.id, 'F1');
  }
  const nooit = wereld(); nooit.o.supplierCode = null;
  assert.deepEqual([nooit.f.verkoper(nooit.g).status, nooit.f.verkoper(nooit.g).recht], [409, undefined], 'een onderneming die nooit een zaak had, houdt haar eigen zin');
  const zonder = wereld(); delete zonder.kern.accounts;
  assert.equal(zonder.f.verkoper(zonder.g).status, 403, 'zonder personeelsregister is het antwoord nee');
});
test('bestaande factuur blijft leesbaar na annulering of verwijderde klant, met actuele verkoperspoort', () => {
  const a = wereld(); a.x.stand = 'geannuleerd'; a.x.factuurRef = 'F1'; delete a.g.w.klanten.k;
  a.kern.facturatie = { vind: () => ({ id: 'F1', ref: 'werk:WA:p', verkoper: { code: 'ZAAK' } }) };
  assert.equal(a.f.vind(a.g, a.b).factuur.id, 'F1');
  a.o.supplierCode = 'ANDER'; assert.equal(a.f.vind(a.g, a.b).status, 404);
});
test('open meerwerk blokkeert facturatie van de oude afspraak tot het voorstel is afgehandeld', () => {
  const a = wereld(); a.x.wijzigingen = [{ stand: 'voorstel' }];
  assert.equal(a.f.voorbereiding(a.g, a.b).status, 409);
  a.x.wijzigingen[0].stand = 'afgewezen'; assert.equal(a.f.voorbereiding(a.g, a.b).ok, true);
});
/* akkoord telt alleen als eigen veld van de invoer, bij het boeken van een
   factuur (bedrijf/ondernemen-factuur.js), bij een betaalopgave (de route
   factuur/afwikkelen in bedrijf/ondernemen-factuurroutes.js) en bij het
   kassaldo (bedrijf/ondernemen-financien.js). Een akkoord die ERBIJ hangt aan
   Object.prototype, als gewoon veld of als getter, bevestigt geen van de drie:
   409, 400 en 400, en de factuurmotor en de kas worden niet geroepen. Een
   eigen 'ja' geeft hetzelfde; een eigen true doet het wel. Zonder server: de
   echte modules met een nagebootste app, poort en motor. */
test('een akkoord die ERBIJ hangt aan Object.prototype boekt geen factuur, geen betaalopgave en geen kassaldo', async () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const a = wereld(), paden = new Map(), geroepen = [];
    Object.assign(a.g, { rechten: ['project', 'klant', 'geld', 'geld.goedkeuren'], l: { id: 'lid', rtgKey: 'user-7' } });
    Object.assign(a.kern, { bijeen: async fn => fn(), ondernemingKasSaldo: () => { geroepen.push('kas'); return { ok: true }; },
      facturatie: { vind: () => ({ id: 'F1', ref: 'werk:WA:p', verkoper: { code: 'ZAAK' } }),
        boekInBundel: () => { geroepen.push('boek'); return { uit: { factuur: { id: 'F1' } } }; },
        afwikkelInBundel: () => { geroepen.push('opgave'); return { ok: true }; } } });
    const sctx = { app: { post: (pad, ...h) => paden.set(pad, h.at(-1)) }, kern: a.kern, crypto, log() {}, werkPoort: () => a.g,
      praktijk: { wijzig: (_g, _soort, _b, doe) => doe() }, db: { verversVerzoekCollectie: async () => {} } };
    require('../server/bedrijf/ondernemen-factuurroutes')(sctx); require('../server/bedrijf/ondernemen-financien')(sctx);
    const roep = async (pad, body) => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      await paden.get('/api/bedrijf/ondernemen/' + pad)({ body }, res); return status; };
    const factuur = { ...a.b, bronVersie: a.f.voorbereiding(a.g, a.b).bronVersie };
    const doe = async extra => { const boek = a.f.boek(a.g, { ...factuur, ...extra }).status || 200; a.x.factuurRef = 'F1';
      const uit = [boek, await roep('factuur/afwikkelen', { projectId: 'p', soort: 'ontvangst', ...extra }), await roep('kassaldo', { bedragMinor: 500, ...extra })];
      delete a.x.factuurRef; return uit; };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = await doe({}); } finally { delete Object.prototype.akkoord; }
    assert.deepEqual([r, await doe({ akkoord: 'ja' }), geroepen], [[409, 400, 400], [409, 400, 400], []]);
    assert.deepEqual([await doe({ akkoord: true }), geroepen], [[200, 200, 200], ['boek', 'opgave', 'kas']]);
  }
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met een eigen akkoord: true, bij een verzoek zonder eigen body: de
   routes factuur/boek en factuur/afwikkelen (bedrijf/ondernemen-
   factuurroutes.js; afwikkelen met soort ontvangst, regeling-vastleggen en
   bank-koppel), kassaldo (bedrijf/ondernemen-financien.js) en
   factuur/herinnering/verstuur (bedrijf/ondernemen-herinnering.js) roepen
   geen van de motoren: 404, en 400 bij het kassaldo. Dezelfde body als eigen
   veld roept ze wel. Zonder server: de echte routes met een nagebootste app,
   poort en motoren (die zelf geen akkoord toetsen). */
test('een body die ERBIJ hangt aan Object.prototype boekt, wikkelt af, zet en herinnert via de routes niets', async () => {
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const a = wereld(), paden = new Map(), geroepen = [];
    const motor = naam => () => { geroepen.push(naam); return { ok: true, uit: { factuur: { id: 'F1' } }, afstemming: {}, herinnering: {} }; };
    a.g.w.klanten.k.contacten = [{ naam: 'Contact', email: 'klant@rtmail' }];
    Object.assign(a.g, { rechten: ['project', 'klant', 'geld', 'geld.goedkeuren'], l: { id: 'lid', rtgKey: 'user-7' } });
    a.g.w.leden = { lid: a.g.l };
    const concern = { entiteiten: { [a.e.id]: a.e } };
    const supplier = a.kern.findSupplier(a.o.supplierCode);
    let beleidsBron = concern;
    a.kern.concernWerk = {
      entiteitVind: id => beleidsBron.entiteiten[id] || null,
      metBetaalBeleid(wortel, werk) {
        assert.equal(wortel, concern, 'de verkoper wordt binnen de aangeboden concernbron beoordeeld');
        const voor = beleidsBron; beleidsBron = wortel;
        try { const r = werk(); assert.equal(typeof r?.then, 'undefined'); return r; }
        finally { beleidsBron = voor; }
      }
    };
    Object.assign(a.kern, { bijeen: async fn => fn(), ondernemingKasSaldo: motor('kas'), entiteitAfstemmingInBundel: motor('bank'),
      rtmail: { soortVoor: () => 'lid', adresVoor: () => 'gever@rtmail', normAdres: s => s, ontleed: () => ({ binnenshuis: true }) },
      facturatie: { vind: () => ({ id: 'F1', ref: 'werk:WA:p', verkoper: { code: 'ZAAK' } }),
        boekInBundel: () => assert.fail('nummering buiten de gebonden fixturemotor'),
        afwikkelInBundel: motor('opgave'), regelingInBundel: motor('regeling'), herinneringInBundel: motor('herinnering'),
        async metCollecties(vorm, opties, werk) {
          // Gecontroleerde routepoort: actuele bronnen en een gebonden motor;
          // dit is geen fysieke factuurteller- of opslagproef.
          assert.deepEqual(vorm, { werkruimtes: 'kaart', concern: 'kaart', ondernemingen: 'lijst' });
          assert.deepEqual(opties, {});
          const waarden = { werkruimtes: { [a.g.w.code]: a.g.w }, concern,
            ondernemingen: [a.o], suppliers: [supplier], facturen: [], factuurTeller: 0 };
          assert.equal(waarden.werkruimtes.WA.leden.lid, a.g.l);
          const gebondenMotor = { ...a.kern.facturatie, boekInBundel: motor('boek') };
          const r = werk(waarden, gebondenMotor, () => assert.fail('deze route verstuurt geen factuur'));
          assert.equal(typeof r?.then, 'undefined', 'collectiewerk beslist synchroon, met het prototype nog aanwezig');
          return r;
        } } });
    const sctx = { app: { post: (pad, ...h) => paden.set(pad, h.at(-1)) }, kern: a.kern, crypto, log() {}, werkPoort: () => a.g,
      praktijk: { wijzig: (_g, _soort, _b, doe) => doe() }, db: { verversVerzoekCollectie: async () => {} } };
    require('../server/bedrijf/ondernemen-factuurroutes')(sctx); require('../server/bedrijf/ondernemen-financien')(sctx);
    const roep = async (pad, body, eigen) => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      const req = { session: { key: 'user-7', account: { codename: 'Gever' } }, ...(eigen ? { body } : {}) };
      if (!eigen) Object.defineProperty(Object.prototype, 'body', { configurable: true, ...vorm(body) });
      try { await paden.get('/api/bedrijf/ondernemen/' + pad)(req, res); } finally { delete Object.prototype.body; }
      return status; };
    const factuur = { ...a.b, bronVersie: a.f.voorbereiding(a.g, a.b).bronVersie, akkoord: true };
    const alles = async eigen => { delete a.x.factuurRef; const uit = [await roep('factuur/boek', factuur, eigen), await roep('kassaldo', { bedragMinor: 500, akkoord: true }, eigen)];
      a.x.factuurRef = 'F1';
      for (const soort of ['ontvangst', 'regeling-vastleggen', 'bank-koppel']) uit.push(await roep('factuur/afwikkelen', { projectId: 'p', soort, akkoord: true }, eigen));
      return uit.concat(await roep('factuur/herinnering/verstuur', { projectId: 'p', contactIndex: 0, akkoord: true }, eigen)); };
    assert.deepEqual([await alles(false), geroepen], [[404, 400, 404, 404, 404, 404], []]);
    assert.deepEqual([await alles(true), geroepen], [[200, 200, 200, 200, 200, 200], ['boek', 'kas', 'opgave', 'regeling', 'bank', 'herinnering']]);
  }
});
