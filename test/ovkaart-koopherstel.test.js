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
const vanaf = '2099-01-03T10:00:00.000Z';
const afwezig = () => ({ status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, error: 'Afwezig.' });

function wereld(schijf = { data: { mobKaartjes: [] }, boekingen: {}, volgnummer: 0 }) {
  const db = { writable: true, data: kopie(schijf.data) };
  const effecten = { boeken: 0, laden: 0, melden: 0, schrijven: 0 };
  let tarief = 250, antwoordVerloren = false, schrijfFout = () => false, zichtbaar = false, naBoeken = async () => {};
  const zaak = { code: 'OV-A', type: 'ov', name: 'Vervoerder A', lijnen: [{ id: 'lijn-1', naam: 'Lijn 1', soort: 'bus',
    haltes: ['a', 'b', 'c'].map(id => ({ id, naam: id })) }] };
  const save = () => {
    if (schrijfFout(db.data)) {
      const e = Error('Schrijfgrens weigert');
      if (zichtbaar) { schijf.data = kopie(db.data); e.snapshotZichtbaar = true; }
      throw e;
    }
    schijf.data = kopie(db.data); effecten.schrijven++;
  };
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
        await naBoeken(ctx);
        if (antwoordVerloren) throw Error('Antwoord kwijt na betaalcommit');
        return { ok: true, boeking: kopie(rij) };
      }
    }
  };
  return { ...kaartModule(ctx), db, schijf, ctx, effecten, prijs: x => { tarief = x; },
    verlies: () => { antwoordVerloren = true; }, naBetalen: f => { naBoeken = f; },
    weigerSchrijf: (f, alZichtbaar = false) => { schrijfFout = f; zichtbaar = alZichtbaar; },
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
  assert.equal(r.kaartje.geldigVan, '2099-01-03T09:45:00.000Z');
  assert.equal(r.kaartje.betaaldAt, 1798362312123);
  assert.equal(Object.keys(h.schijf.boekingen).length, 1); assert.equal(h.effecten.laden, 0);
  assert.equal(h.schijf.data.mobKaartjes.length, 1);
  assert.equal((await koop(h)).herhaald, true); assert.equal(h.effecten.melden, 1);
});

for (const [naam, body, intern] of [
  ['traject', { ...aanvraag, naar: 'c' }, { vanaf }],
  ['tijdvak', aanvraag, { vanaf: '2099-01-04T10:00:00.000Z' }]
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

test('OV-koopherstel: zichtbare maar onbevestigde commit blijft onzeker tot duurzame herlezing', async () => {
  const w = wereld(); w.weigerSchrijf(data => data.mobKaartjes.length > 0, true);
  assert.equal((await koop(w)).status, 503);
  assert.equal(w.schijf.data.mobKaartjes.length, 1); assert.equal(w.db.data.mobKaartjes.length, 1);
  assert.equal((await koop(w)).status, 503, 'RAM-kaart is geen commitbevestiging');
  assert.equal(w.effecten.melden, 0); assert.equal(w.effecten.boeken, 1);
  w.weigerSchrijf(() => false);
  const r = await koop(w); assert.equal(r.herhaald, true);
  assert.equal(Object.keys(w.schijf.boekingen).length, 1);
  assert.equal(w.schijf.data.mobKaartjes.length, 1);
});

test('OV-koopherstel: vergeten tijdens betalen geeft geen kaart en geen hernieuwde koop', async () => {
  const w = wereld();
  w.naBetalen(ctx => require('../server/kern/mobiliteit/vergeten')(ctx).mobVergeetLid(sessie.key));
  geenKaart(w, await koop(w));
  const h = w.herstart(); geenKaart(h, await koop(h));
  assert.equal(h.effecten.boeken, 0); assert.equal(h.effecten.laden, 0);
  assert.ok(!JSON.stringify(h.schijf.data).includes(sessie.key), 'geen persoonsgebonden koopvoorwaarden na vergeten');
});

test('OV-koopherstel: verdwenen bron tijdens reserveren mag niet uit oude proceskopie terugkomen', async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w));
  const h = w.herstart(), echt = h.ctx.bewerkCollectie;
  // De kaartmodule krijgt de grens bij montage; een nieuwe montage simuleert
  // intrekking precies tussen eerste herlezing en duurzame bevestiging.
  let n = 0;
  h.ctx.bewerkCollectie = (contract, werk, opties) => {
    if (++n === 2) { h.db.data.mobKaartAankopen = {}; h.schijf.data.mobKaartAankopen = {}; }
    return echt(contract, werk, opties);
  };
  const api = kaartModule(h.ctx); geenKaart(h, await api.kaartKoop(sessie, aanvraag, { vanaf }));
  assert.equal(h.effecten.boeken, 0); assert.deepEqual(h.schijf.data.mobKaartAankopen, {});
});

for (const [naam, wijzig] of [
  ['tijdvak', a => { a.kaart.geldigTot = '2099-01-05T10:00:00.000Z'; }],
  ['versie', a => { a.versie = 999; }]
]) test('OV-koopherstel: gewijzigde koopbron na betaling weigert ' + naam, async () => {
  const w = wereld(); w.naBetalen(ctx => { wijzig(Object.values(ctx.db.data.mobKaartAankopen)[0]); ctx.save(); });
  geenKaart(w, await koop(w)); assert.equal(Object.keys(w.schijf.boekingen).length, 1);
});

for (const [naam, waarde] of [['mobKaartAankopen', []], ['mobKaartjes', {}]])
  test('OV-koopherstel: verkeerde containervorm van ' + naam + ' blijft intact', async () => {
    const w = wereld({ data: { mobKaartjes: [], [naam]: waarde }, boekingen: {}, volgnummer: 0 });
    const voor = kopie(w.schijf.data), r = await koop(w);
    assert.equal(r.status, 503); assert.deepEqual(w.schijf.data, voor); assert.deepEqual(w.db.data, voor);
    assert.equal(w.effecten.boeken, 0); assert.equal(w.effecten.melden, 0);
  });

test('OV-koopherstel: herstart een dag later verlengt een direct gekocht kaartje niet', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T10:00:00.000Z') });
  const w = wereld(); w.verlies(); geenKaart(w, await w.kaartKoop(sessie, aanvraag));
  t.mock.timers.tick(86400000);
  const h = w.herstart(), r = await h.kaartKoop(sessie, aanvraag);
  assert.equal(r.ok, true, r.error); assert.equal(r.kaartje.geldigVan, '2026-12-27T10:00:00.000Z');
});

for (const wijziging of ['verlopen', 'prijs']) test('OV-koopherstel: onbetaalde koopbron met gewijzigde ' + wijziging + ' begint geen betaling', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T10:00:00.000Z') });
  const w = wereld(); w.ctx.pay.boekAsync = async () => { throw Error('Gestopt vóór betalen'); };
  geenKaart(w, await w.kaartKoop(sessie, aanvraag));
  assert.equal(Object.keys(w.schijf.boekingen).length, 0);
  if (wijziging === 'verlopen') t.mock.timers.tick(86400000);
  const h = w.herstart(); if (wijziging === 'prijs') h.prijs(900);
  const r = await h.kaartKoop(sessie, aanvraag);
  assert.equal(r.status, 409); assert.equal(h.effecten.boeken, 0); assert.equal(h.effecten.laden, 0);
  assert.equal(h.schijf.data.mobKaartjes.length, 0); assert.equal(Object.keys(h.schijf.boekingen).length, 0);
});

test('OV-koopherstel: bevestigd herstel werkt wanneer nieuwe betalingen uitstaan', async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w));
  const h = w.herstart(); let boekPogingen = 0;
  h.ctx.pay.boekAsync = async () => { boekPogingen++; return { status: 503, error: 'Nieuwe betalingen staan uit.' }; };
  const r = await koop(h);
  assert.equal(r.ok, true, r.error); assert.equal(boekPogingen, 0);
  assert.equal(Object.keys(h.schijf.boekingen).length, 1); assert.equal(h.schijf.data.mobKaartjes.length, 1);
});

test('OV-koopherstel: onzekere lookup van bestaande koopbron start geen betaalopdracht', async () => {
  const w = wereld(); w.ctx.pay.boekAsync = async () => { throw Error('Gestopt vóór betalen'); };
  geenKaart(w, await koop(w));
  const h = w.herstart(); h.ctx.pay.boekBekend = async () => ({ status: 503, error: 'Uitkomst onbekend.' });
  geenKaart(h, await koop(h)); assert.equal(h.effecten.boeken, 0); assert.equal(h.effecten.laden, 0);
});

/* STAKEN. Een hele reis die niet doorging vraagt de kaarteigenaar of er al betaald was
   (kern/mobiliteit/kaartherstel.js). Dat mag niets kopen, en daarna mag uit dezelfde
   aankoop ook geen kaartje meer komen: haar geld gaat terug. */
const vraag = meer => ({ codenaam: 'code-' + sessie.key, vervoerder: 'OV-A', centen: 250, idem: aanvraag.idem, ...meer });
const nietsGekocht = w => { assert.equal(w.schijf.data.mobKaartjes.length, 0); assert.deepEqual([w.effecten.boeken, w.effecten.laden, w.effecten.melden], [0, 0, 0]); };

test('OV-koopstaking: betaald zonder kaartje heet betaald, en daarna komt er nooit meer een kaartje', async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w));
  const h = w.herstart(), geld = kopie(h.schijf.boekingen), uit = await h.kaartStaak(vraag());
  assert.deepEqual(uit, { ok: true, id: Object.values(geld)[0].ref, prijs: 250 }); assert.equal(h.kaartGestaakt(uit.id), true);
  assert.deepEqual(h.schijf.data.mobKaartAankopen, { [uit.id]: { gestaakt: true } }, 'van de voorwaarden en van het lid blijft niets staan'); nietsGekocht(h);
  const later = h.herstart(), r = await koop(later); assert.equal(r.status, 409); assert.equal(Object.hasOwn(r, 'kaartje'), false);
  assert.deepEqual(await later.kaartStaak(vraag()), uit, 'nog eens vragen geeft hetzelfde antwoord'); nietsGekocht(later); assert.deepEqual(later.schijf.boekingen, geld);
});

test('OV-koopstaking: tijdens het betalen gestaakt geeft geen kaartje, en ook geen "er is niets gebeurd"', async () => {
  const w = wereld(); let tussen; w.naBetalen(async () => { tussen = await w.kaartStaak(vraag()); });
  geenKaart(w, await koop(w)); assert.equal(tussen.ok, true, 'de betaling was er al'); assert.equal(w.kaartGestaakt(tussen.id), true); assert.equal(Object.keys(w.schijf.boekingen).length, 1);
});

test('OV-koopstaking: vlak voor het betalen gestaakt betaalt niets', async () => {
  const w = wereld(), bekend = w.ctx.pay.boekBekend; let n = 0, tussen;
  w.ctx.pay.boekBekend = async b => { const uit = await bekend(b); if (++n === 2) tussen = await w.kaartStaak(vraag()); return uit; };
  assert.equal((await koop(w)).status, 409); assert.deepEqual(tussen, { onbekend: true }); nietsGekocht(w); assert.deepEqual(w.schijf.boekingen, {});
});

test('OV-koopstaking: nooit betaald is bewezen afwezig, en een kaartje dat er al is blijft', async () => {
  const w = wereld(); assert.deepEqual(await w.kaartStaak(vraag()), { onbekend: true }); assert.equal((await koop(w)).status, 409); nietsGekocht(w);
  const q = wereld(), r = await koop(q), voor = kopie(q.schijf.data); assert.deepEqual(await q.kaartStaak(vraag()), { ok: true, id: r.kaartje.id, prijs: 250 });
  assert.equal(q.kaartGestaakt(r.kaartje.id), false); assert.deepEqual(q.schijf.data, voor); assert.equal((await koop(q)).herhaald, true);
});

test('OV-koopstaking: weten we niet of er betaald is, dan zeggen we dat; en eerst gaat de aankoop dicht', async () => {
  const w = wereld(); w.verlies(); geenKaart(w, await koop(w)); const h = w.herstart(), bekend = h.ctx.pay.boekBekend;
  const stil = async meer => { const r = await h.kaartStaak(vraag(meer)); return [r.status, r.ok, r.onbekend]; };
  assert.deepEqual(await stil({ centen: 260 }), [503, undefined, undefined], 'een ander bedrag is geen bewijs dat er niets betaald is');
  for (const antwoord of [{ status: 503, error: 'Uitkomst onbekend.' }, null, {}, { ok: true }, { ok: true, onbekend: true }]) { h.ctx.pay.boekBekend = async () => antwoord; assert.deepEqual(await stil(), [503, undefined, undefined], JSON.stringify(antwoord)); }
  h.ctx.pay.boekBekend = bekend; assert.equal((await h.kaartStaak(vraag())).ok, true);
  const q = wereld(); let gevraagd = 0; q.ctx.pay.boekBekend = async () => { gevraagd++; return afwezig(); }; q.weigerSchrijf(() => true);
  await assert.rejects(q.kaartStaak(vraag())); assert.equal(gevraagd, 0, 'lukt het dichtdoen niet, dan is "niet betaald" geen antwoord'); assert.deepEqual(q.schijf.data, { mobKaartjes: [] });
});

test('OV-koopstaking: is het geld terug, dan ligt dat meteen vast en maar een keer', async () => {
  const w = wereld(), id = (await koop(w)).kaartje.id, terug = { at: 1, centen: 250, volledig: true, boekingRef: 'a' };
  assert.equal(await w.kaartTerug(id, () => false, terug), false); assert.equal(await w.kaartTerug('anders', () => true, terug), false); assert.equal(w.schijf.data.mobKaartjes[0].terugbetaald, null);
  assert.equal(await w.kaartTerug(id, k => k.prijs === 250, terug), true); assert.deepEqual(w.schijf.data.mobKaartjes[0].terugbetaald, terug);
  assert.equal(await w.kaartTerug(id, () => true, { ...terug, boekingRef: 'b' }), true); assert.equal(w.herstart().kaartMet(id).terugbetaald.boekingRef, 'a', 'een volledige teruggave wordt niet herschreven');
});

test('OV-koopstaking: vergeten laat een gestaakte aankoop dicht, en andersom', async () => {
  const vergeet = w => require('../server/kern/mobiliteit/vergeten')(w.ctx).mobVergeetLid(sessie.key);
  const w = wereld(); await w.kaartStaak(vraag()); vergeet(w); assert.ok((await koop(w)).error); nietsGekocht(w);
  const q = wereld(); q.verlies(); geenKaart(q, await koop(q)); vergeet(q); const h = q.herstart(), uit = await h.kaartStaak(vraag()); assert.equal(uit.ok, true, 'het geld is er nog, en gaat dus terug'); assert.ok(!JSON.stringify(h.schijf.data).includes(sessie.key));
});

test('OV-koopstaking: voor een andere prijs dan het lid zag gaat er niets af; wat al gekocht is blijft gekocht', async () => {
  const w = wereld(), voor = prijs => w.kaartKoop(sessie, aanvraag, { vanaf, prijs });
  assert.deepEqual(await voor(240), { status: 409, error: 'De prijs van dit kaartje is intussen veranderd.' }); nietsGekocht(w); assert.deepEqual(w.schijf.data, { mobKaartjes: [] });
  const r = await voor(250); assert.equal(r.ok, true, r.error); w.prijs(900); const nog = await voor(250); assert.deepEqual([nog.herhaald, nog.kaartje.id, nog.kaartje.prijs], [true, r.kaartje.id, 250]); assert.equal(w.effecten.boeken, 1);
  /* een hele reis meldt zichzelf, in een keer; een los kaartje krijgt zijn eigen bericht */
  assert.equal(w.effecten.melden, 1); const q = wereld(), stil = await q.kaartKoop(sessie, aanvraag, { vanaf, prijs: 250, stil: true }); assert.deepEqual([stil.ok, q.effecten.melden, q.schijf.data.mobKaartjes.length], [true, 0, 1]);
});
