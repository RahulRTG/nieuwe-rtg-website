/* Herhalen geeft uitsluitend de kaart van dezelfde aanvraag terug, ook na
   betaalwacht. Echte kaartmodule, gecontroleerde Pay en opslag; JSON-herladen
   is geen echte databasecrash of multiworkerproef. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const kaartModule = require('../server/kern/mobiliteit/kaartje');
const kopie = x => JSON.parse(JSON.stringify(x));
const sessie = { key: 'reiziger-a', tier: 'rtg' };
const aanvraag = { vervoerder: 'OV-A', lijnId: 'lijn-1', van: 'a', naar: 'b', product: 'enkel', idem: 'koop-1' };
const vertrek = '2099-01-03T10:00:00.000Z';

function wereld(staat = { kaarten: [], boekingen: {}, volgnummer: 0 }) {
  const effecten = { bewaren: 0, melden: 0, boeken: 0, laden: 0 };
  const wacht = [], gelezen = [];
  let pauze = false, tarief = 250;
  const zaken = ['OV-A', 'OV-B'].map(code => ({ code, type: 'ov', name: code,
    lijnen: ['lijn-1', 'lijn-2'].map(id => ({ id, naam: id, soort: 'bus',
      haltes: ['a', 'b', 'c'].map(id => ({ id, naam: id })) })) }));
  const ctx = { crypto, id: p => p + (++staat.volgnummer), schoon: (v, n) => String(v || '').slice(0, n),
    nu: () => '2026-12-27T10:00:00.000Z', codenaamVan: key => 'code-' + key,
    haversine: () => 1000, ovPrijsVan: () => tarief, findSupplier: code => zaken.find(z => z.code === code),
    modAan: () => ({ aan: true }), magVerkopen: () => ({ mag: true }),
    opslag: { bak: naam => { assert.equal(naam, 'mobKaartjes'); return staat.kaarten; } },
    save: () => effecten.bewaren++, notify: () => effecten.melden++,
    kaartBeeld: k => { gelezen.push(k.id); return kopie(k); },
    pay: {
      saldoVan: () => 100000,
      laadOp: async () => { effecten.laden++; return { ok: true }; },
      async boekBekend(b) {
        const rij = staat.boekingen[b.economischeSleutel];
        return rij ? { ok: true, boeking: kopie(rij) }
          : { status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, error: 'Afwezig.' };
      },
      async boekAsync(b) {
        effecten.boeken++;
        let rij = staat.boekingen[b.economischeSleutel];
        if (rij && !['van', 'naar', 'centen', 'soort', 'ref'].every(v => rij[v] === b[v]))
          return { status: 409, error: 'Andere betaalopdracht.' };
        if (!rij) {
          rij = { id: 'pay-' + (++staat.volgnummer), at: 1798362312123,
            ...Object.fromEntries(['van', 'naar', 'centen', 'soort', 'ref'].map(v => [v, b[v]])) };
          staat.boekingen[b.economischeSleutel] = rij;
        }
        if (pauze) await new Promise(resolve => wacht.push(resolve));
        return { ok: true, boeking: kopie(rij) };
      }
    }
  };
  ctx.bewerkCollectie = require('./lib/ovkaart-opslag')(staat, () => effecten.bewaren++);
  return { ...kaartModule(ctx), staat, effecten, gelezen, wacht,
    pauzeer: () => { pauze = true; }, prijs: v => { tarief = v; }, herladen: () => wereld(kopie(staat)) };
}

function conflict(r) {
  assert.equal(r.status, 409);
  assert.ok(r.error);
  assert.equal(Object.hasOwn(r, 'kaartje'), false);
  assert.equal(Object.hasOwn(r, 'herhaald'), false);
}

for (const [naam, wijziging, intern] of [
  ['vervoerder met dezelfde lijn- en haltecodes', { vervoerder: 'OV-B' }, { vanaf: vertrek }],
  ['andere lijn', { lijnId: 'lijn-2' }, { vanaf: vertrek }],
  ['ander product', { product: 'retour' }, { vanaf: vertrek }],
  ['andere beginhalte', { van: 'c' }, { vanaf: vertrek }],
  ['andere eindhalte', { naar: 'c' }, { vanaf: vertrek }],
  ['ander expliciet tijdvak', {}, { vanaf: '2099-01-04T10:00:00.000Z' }]
]) test('OV-herhaalbinding: bewaarde kaart weigert ' + naam, async () => {
  const w = wereld();
  assert.equal((await w.kaartKoop(sessie, aanvraag, { vanaf: vertrek })).ok, true);
  const h = w.herladen(), voor = kopie(h.staat);
  conflict(await h.kaartKoop(sessie, { ...aanvraag, ...wijziging }, intern));
  assert.deepEqual(h.staat, voor);
  assert.deepEqual(h.effecten, { bewaren: 0, melden: 0, boeken: 0, laden: 0 });
  assert.deepEqual(h.gelezen, [], 'geen projectie van een andere kaart');
});

for (const [naam, wijzig] of [
  ['eigenaar', k => { k.key = 'andere-reiziger'; }],
  ['vervoerder', k => { k.vervoerder = 'OV-B'; }],
  ['lijn', k => { k.lijnId = 'lijn-2'; }],
  ['product', k => { k.product = 'retour'; }],
  ['beginhalte', k => { k.van.id = 'c'; }],
  ['eindhalte', k => { k.naar.id = 'c'; }],
  ['tijdvak', k => { k.geldigVan = '2099-01-04T09:45:00.000Z'; }]
]) test('OV-herhaalbinding: na betaalwacht geen kaart van andere ' + naam, async () => {
  const w = wereld(); w.pauzeer();
  const eerste = w.kaartKoop(sessie, aanvraag, { vanaf: vertrek });
  const tweede = w.kaartKoop(sessie, aanvraag, { vanaf: vertrek });
  await new Promise(setImmediate);
  assert.equal(w.wacht.length, 2);
  w.wacht[0](); assert.equal((await eerste).ok, true);
  wijzig(w.staat.kaarten[0]);
  const voor = kopie(w.staat), effecten = { ...w.effecten }, gelezen = w.gelezen.length;
  w.wacht[1](); conflict(await tweede);
  assert.deepEqual(w.staat, voor);
  assert.deepEqual(w.effecten, effecten);
  assert.equal(w.gelezen.length, gelezen, 'afwijkende kaart nooit projecteren');
});

for (const [naam, wijziging, intern] of [
  ['traject', { naar: 'c' }, { vanaf: vertrek }],
  ['tijdvak', {}, { vanaf: '2099-01-04T10:00:00.000Z' }]
]) test('OV-herhaalbinding: twee gelijktijdige aanvragen met ander ' + naam, async () => {
  const w = wereld(); w.pauzeer();
  const eerste = w.kaartKoop(sessie, aanvraag, { vanaf: vertrek });
  const tweede = w.kaartKoop(sessie, { ...aanvraag, ...wijziging }, intern);
  await new Promise(setImmediate);
  assert.equal(w.wacht.length, 1, 'afwijkende koop wordt vóór Pay geweigerd');
  conflict(await tweede);
  w.wacht[0](); assert.equal((await eerste).ok, true);
  assert.equal(w.staat.kaarten.length, 1);
  assert.equal(Object.keys(w.staat.boekingen).length, 1);
  assert.equal(w.effecten.bewaren, 1); assert.equal(w.effecten.melden, 1);
});

test('OV-herhaalbinding: dezelfde gelijktijdige opdracht geeft een kaart en een melding', async () => {
  const w = wereld(); w.pauzeer();
  const eerste = w.kaartKoop(sessie, aanvraag, { vanaf: vertrek });
  const tweede = w.kaartKoop(sessie, aanvraag, { vanaf: vertrek });
  await new Promise(setImmediate);
  assert.equal(w.wacht.length, 2);
  w.wacht[0](); const a = await eerste;
  w.wacht[1](); const b = await tweede;
  assert.equal(a.ok, true); assert.equal(b.herhaald, true);
  assert.deepEqual(b.kaartje, a.kaartje);
  assert.equal(w.staat.kaarten.length, 1); assert.equal(Object.keys(w.staat.boekingen).length, 1);
  assert.equal(w.effecten.bewaren, 1); assert.equal(w.effecten.melden, 1);
});

test('OV-herhaalbinding: juiste herhaling bewaart oorspronkelijke prijs, tijdvak en betaalbron', async () => {
  const w = wereld(); const a = await w.kaartKoop(sessie, aanvraag, { vanaf: vertrek });
  const h = w.herladen(); h.prijs(999);
  for (const intern of [{}, { vanaf: '2099-01-03T11:00:00.000+01:00' }]) {
    const b = await h.kaartKoop(sessie, aanvraag, intern);
    assert.equal(b.herhaald, true); assert.deepEqual(b.kaartje, a.kaartje);
  }
  assert.deepEqual(h.effecten, { bewaren: 0, melden: 0, boeken: 0, laden: 0 });
});

test('OV-herhaalbinding: zonder herhaalsleutel blijven twee bewuste aankopen apart', async () => {
  const w = wereld(), body = { ...aanvraag }; delete body.idem;
  const a = await w.kaartKoop(sessie, body), b = await w.kaartKoop(sessie, body);
  assert.equal(a.ok, true); assert.equal(b.ok, true); assert.notEqual(a.kaartje.id, b.kaartje.id);
  assert.equal(w.staat.kaarten.length, 2); assert.equal(Object.keys(w.staat.boekingen).length, 2);
});
