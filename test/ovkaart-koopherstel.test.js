/* Herstel tussen Pay en kaartuitgifte: echte kaart- en collectiecode met een
   gecontroleerde duurzame opslaggrens. Dit is geen fysieke crashkwalificatie. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const maakCollectie = require('../server/db/collectie-bewerken');
const maakOpslag = require('../server/kern/mobiliteit/opslag');
const kaartModule = require('../server/kern/mobiliteit/kaartje');
const kopie = x => JSON.parse(JSON.stringify(x));
const sessie = { key: 'reiziger-a', tier: 'rtg' };
const aanvraag = { vervoerder: 'OV-A', lijnId: 'lijn-1', van: 'a', naar: 'b', product: 'enkel', idem: 'herstel-1' };
const vanaf = '2027-01-03T10:00:00.000Z';
const afwezig = () => ({ status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, error: 'Afwezig.' });

function wereld(schijf = { data: { mobKaartjes: [] }, boekingen: {}, volgnummer: 0 }) {
  const db = { writable: true, data: kopie(schijf.data) };
  const effecten = { boeken: 0, laden: 0, melden: 0, schrijven: 0 };
  let tarief = 250, antwoordVerloren = false, schrijfFout = () => false;
  const zaak = { code: 'OV-A', type: 'ov', name: 'Vervoerder A', lijnen: [{ id: 'lijn-1', naam: 'Lijn 1', soort: 'bus',
    haltes: ['a', 'b', 'c'].map(id => ({ id, naam: id })) }] };
  const save = () => { if (schrijfFout(db.data)) throw Error('Schrijfgrens weigert'); schijf.data = kopie(db.data); effecten.schrijven++; };
  const bewerkCollectie = maakCollectie({ store: 'json', db, save, saveDuurzaam: () => { save(); return { duurzaam: true }; } });
  const ctx = { db, save, bewerkCollectie, opslag: maakOpslag({ db }), crypto,
    id: p => p + (++schijf.volgnummer), schoon: (v, n) => String(v || '').slice(0, n),
    nu: () => '2026-12-27T10:00:00.000Z', codenaamVan: key => 'code-' + key, haversine: () => 1000,
    ovPrijsVan: () => tarief, findSupplier: code => code === zaak.code ? zaak : null,
    modAan: () => ({ aan: true }), magVerkopen: () => ({ mag: true, overeenkomst: { id: 'contract-1' } }),
    notify: () => effecten.melden++, kaartBeeld: kopie,
    pay: { saldoVan: () => 100000, laadOp: async () => { effecten.laden++; return { ok: true }; },
      boekBekend: async b => { const r = schijf.boekingen[b.economischeSleutel]; return r ? { ok: true, boeking: kopie(r) } : afwezig(); },
      async boekAsync(b) {
        effecten.boeken++;
        let rij = schijf.boekingen[b.economischeSleutel];
        if (rij && !['van', 'naar', 'centen', 'soort', 'ref'].every(v => rij[v] === b[v])) return { status: 409, error: 'Andere betaalopdracht.' };
        if (!rij) rij = schijf.boekingen[b.economischeSleutel] = { id: 'pay-' + (++schijf.volgnummer), at: 1798362312123,
          ...Object.fromEntries(['van', 'naar', 'centen', 'soort', 'ref'].map(v => [v, b[v]])) };
        if (antwoordVerloren) throw Error('Antwoord kwijt na betaalcommit');
        return { ok: true, boeking: kopie(rij) };
      }
    }
  };
  return { ...kaartModule(ctx), db, schijf, ctx, effecten, prijs: x => { tarief = x; },
    verlies: () => { antwoordVerloren = true; }, weigerSchrijf: f => { schrijfFout = f; },
    herstart: () => wereld(kopie(schijf)) };
}
const koop = w => w.kaartKoop(sessie, aanvraag, { vanaf });
const geenKaart = (w, r) => { assert.equal(r.status, 503); assert.ok(r.error); assert.equal(w.schijf.data.mobKaartjes.length, 0); assert.equal(w.effecten.melden, 0); };

test('OV-koopherstel: verloren betaalantwoord bewaart oorspronkelijke prijs en geldigheid', async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w));
  assert.equal(Object.keys(w.schijf.boekingen).length, 1);
  const h = w.herstart(); h.prijs(900);
  const r = await koop(h);
  assert.equal(r.ok, true, r.error); assert.equal(r.kaartje.prijs, 250);
  assert.equal(r.kaartje.geldigVan, '2027-01-03T09:45:00.000Z');
  assert.equal(r.kaartje.betaaldAt, 1798362312123);
  assert.equal(Object.keys(h.schijf.boekingen).length, 1); assert.equal(h.effecten.laden, 0);
  assert.equal(h.schijf.data.mobKaartjes.length, 1);
  assert.equal((await koop(h)).herhaald, true); assert.equal(h.effecten.melden, 1);
});

for (const [naam, body, intern] of [
  ['traject', { ...aanvraag, naar: 'c' }, { vanaf }],
  ['tijdvak', aanvraag, { vanaf: '2027-01-04T10:00:00.000Z' }]
]) test('OV-koopherstel: verloren antwoord mag niet worden omgezet naar ander ' + naam, async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w));
  const h = w.herstart(), voor = kopie(h.schijf);
  const r = await h.kaartKoop(sessie, body, intern);
  assert.equal(r.status, 409); assert.equal(Object.hasOwn(r, 'kaartje'), false);
  assert.deepEqual(h.schijf, voor); assert.equal(h.effecten.boeken, 0); assert.equal(h.effecten.melden, 0);
});

test('OV-koopherstel: geweigerde intentiecommit begint geen betaling', async () => {
  const w = wereld(); w.weigerSchrijf(() => true);
  let r; try { r = await koop(w); } catch (_) { r = { status: 503, error: 'Opslag geweigerd' }; }
  geenKaart(w, r); assert.equal(w.effecten.boeken, 0); assert.equal(w.effecten.laden, 0);
  assert.equal(Object.keys(w.schijf.boekingen).length, 0);
  assert.equal(w.db.data.mobKaartjes.length, 0, 'geen onbewaarbare RAM-kaart');
});

test('OV-koopherstel: uitgiftecommit faalt na betaling en herstelt op hetzelfde bewijs', async () => {
  const w = wereld(); w.weigerSchrijf(data => data.mobKaartjes.length > 0);
  let r; try { r = await koop(w); } catch (_) { r = { status: 503, error: 'Opslag geweigerd' }; }
  geenKaart(w, r); assert.equal(Object.keys(w.schijf.boekingen).length, 1);
  assert.equal(w.db.data.mobKaartjes.length, 0, 'geen geslaagde herhaling uit onbewaarbare RAM-kaart');
  const h = w.herstart(); h.prijs(900); const klaar = await koop(h);
  assert.equal(klaar.ok, true, klaar.error); assert.equal(klaar.kaartje.prijs, 250);
  assert.equal(Object.keys(h.schijf.boekingen).length, 1); assert.equal(h.effecten.melden, 1);
});

test('OV-koopherstel: oude betaling zonder koopbron krijgt geen verzonnen kaartvoorwaarden', async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w));
  const oud = kopie(w.schijf); oud.data = { mobKaartjes: [] };
  const h = wereld(oud); geenKaart(h, await koop(h));
  assert.equal(h.effecten.boeken, 0); assert.equal(h.effecten.laden, 0);
  assert.equal(Object.keys(h.schijf.boekingen).length, 1);
});
