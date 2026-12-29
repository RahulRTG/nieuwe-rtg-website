/* Echte kaartkoopmodule, gecontroleerde Pay-grens. JSON-herladen bewijst hier
   herstel uit bewaarde domeingegevens; dit is geen database- of procescrash. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const kaartModule = require('../server/kern/mobiliteit/kaartje');
const kopie = x => JSON.parse(JSON.stringify(x));
const session = { key: 'reiziger-a', tier: 'rtg' };
const aanvraag = { vervoerder: 'OV-A', lijnId: 'lijn-1', van: 'a', naar: 'b', product: 'enkel', idem: 'aankoop-1' };
const tijd = '2026-12-20T10:00:00.000Z';

function wereld({ staat, antwoord = x => x, laden = x => x } = {}) {
  staat ||= { saldo: 250, kaarten: [], boekingen: {}, ladingen: {}, volgnummer: 0 };
  const oproepen = [], meldingen = [];
  const zaak = { code: 'OV-A', type: 'ov', name: 'Testvervoerder', lijnen: [
    { id: 'lijn-1', naam: 'Testlijn', soort: 'bus', haltes: [{ id: 'a', naam: 'Begin' }, { id: 'b', naam: 'Eind' }] }
  ] };
  const ctx = { crypto, id: prefix => prefix + (++staat.volgnummer), schoon: (v, n) => String(v || '').slice(0, n),
    nu: () => '2026-12-27T10:00:00.000Z', codenaamVan: key => 'code-' + key,
    haversine: () => 1000, ovPrijsVan: () => 250,
    findSupplier: code => code === zaak.code ? zaak : null,
    modAan: () => ({ aan: true }), magVerkopen: () => ({ mag: true, overeenkomst: { id: 'contract-1' } }),
    opslag: { bak: naam => { assert.equal(naam, 'mobKaartjes'); return staat.kaarten; } },
    save: () => oproepen.push({ soort: 'bewaren' }), notify: (key, bericht) => meldingen.push({ key, bericht }),
    kaartBeeld: k => kopie(k),
    pay: {
      saldoVan: () => staat.saldo,
      async laadOp(b) {
        oproepen.push({ soort: 'laden', ...b });
        const uit = laden({ ok: true });
        if (uit?.ok === true && !uit.error && !staat.ladingen[b.idem]) {
          staat.saldo += b.centen; staat.ladingen[b.idem] = b.centen;
        }
        return uit;
      },
      async boekBekend(b) {
        oproepen.push({ soort: 'lezen', beweging: kopie(b) });
        const rij = staat.boekingen[b.economischeSleutel];
        return rij ? { ok: true, boeking: kopie(rij), herhaald: true }
          : { status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, error: 'Boeking afwezig.' };
      },
      async boekAsync(b) {
        oproepen.push({ soort: 'boeken', beweging: kopie(b) });
        let rij = staat.boekingen[b.economischeSleutel];
        if (rij && !['van', 'naar', 'centen', 'soort', 'ref'].every(v => rij[v] === b[v]))
          return { status: 409, error: 'Sleutel hoort bij een andere boeking.' };
        if (!rij && staat.saldo < b.centen) return antwoord({ status: 402, error: 'Onvoldoende saldo.' });
        const herhaald = Boolean(rij);
        if (!rij) {
          rij = { id: 'pay-' + (++staat.volgnummer), at: tijd,
            ...Object.fromEntries(['van', 'naar', 'centen', 'soort', 'ref'].map(v => [v, b[v]])) };
          staat.boekingen[b.economischeSleutel] = rij; staat.saldo -= b.centen;
        }
        return antwoord({ ok: true, boeking: kopie(rij), herhaald });
      }
    }
  };
  ctx.bewerkCollectie = require('./lib/ovkaart-opslag')(staat, () => oproepen.push({ soort: 'bewaren' }));
  return { ...kaartModule(ctx), staat, oproepen, meldingen, ctx };
}

function geenKaart(w, r) {
  assert.equal(r.status, 503);
  assert.ok(r.error);
  assert.equal(w.staat.kaarten.length, 0);
  assert.equal(w.meldingen.length, 0);
  assert.equal(w.oproepen.filter(x => x.soort === 'bewaren').length, 0);
}

for (const [naam, antwoord] of [
  ['ontbrekend antwoord', () => undefined], ['leeg antwoord', () => ({})],
  ['alleen ok', () => ({ ok: true })], ['geen expliciet ok', r => ({ boeking: r.boeking })],
  ['tegenstrijdige weigering', r => ({ ...r, status: 402, error: 'Onvoldoende saldo.' })],
  ['ontbrekend boekingsnummer', r => ({ ...r, boeking: { ...r.boeking, id: ' ' } })],
  ...['van', 'naar', 'centen', 'soort', 'ref'].map(veld => ['verkeerde ' + veld,
    r => ({ ...r, boeking: { ...r.boeking, [veld]: veld === 'centen' ? 249 : 'anders' } })]),
  ...[undefined, null, '', 'morgen', '2026-12-20', -1, 0.5].map(at => ['ongeldige tijd ' + String(at),
    r => ({ ...r, boeking: { ...r.boeking, at } })])
]) test('OV-betaalbewijs: ' + naam + ' geeft geen kaart of melding', async () => {
  const w = wereld({ antwoord });
  geenKaart(w, await w.kaartKoop(session, aanvraag));
  assert.equal(w.oproepen.filter(x => x.soort === 'laden').length, 0);
});

test('OV-betaalbewijs: verloren antwoord na betaling herstelt zonder extra oplading', async () => {
  const w = wereld({ antwoord: () => { throw Error('Verbinding weg na betaalcommit'); } });
  geenKaart(w, await w.kaartKoop(session, aanvraag));
  assert.equal(w.staat.saldo, 0);
  assert.equal(Object.keys(w.staat.boekingen).length, 1);
  const herstart = wereld({ staat: kopie(w.staat) });
  const r = await herstart.kaartKoop(session, aanvraag);
  assert.equal(r.ok, true);
  const bewijs = Object.values(herstart.staat.boekingen)[0];
  assert.equal(r.kaartje.boekingRef, bewijs.id);
  assert.equal(r.kaartje.betaaldAt, bewijs.at);
  assert.equal(herstart.staat.saldo, 0);
  assert.equal(herstart.oproepen.filter(x => x.soort === 'laden').length, 0);
  assert.equal(herstart.meldingen.length, 1);
  assert.equal(herstart.meldingen[0].key, session.key);
  const nogmaals = await herstart.kaartKoop(session, aanvraag);
  assert.equal(nogmaals.herhaald, true);
  assert.equal(nogmaals.kaartje.id, r.kaartje.id);
  assert.equal(herstart.staat.kaarten.length, 1);
  assert.equal(herstart.meldingen.length, 1);
});

test('OV-betaalbewijs: epochmilliseconden blijven als oorspronkelijke betaaltijd behouden', async () => {
  const w = wereld({ antwoord: r => ({ ...r, boeking: { ...r.boeking, at: Date.parse(tijd) } }) });
  const r = await w.kaartKoop(session, aanvraag);
  assert.equal(r.ok, true);
  assert.equal(r.kaartje.betaaldAt, Date.parse(tijd));
});

test('OV-betaalbewijs: alleen bevestigde saldoweigering laadt bij en herhaalt dezelfde boeking', async () => {
  const w = wereld(); w.staat.saldo = 0;
  const r = await w.kaartKoop(session, aanvraag);
  assert.equal(r.ok, true);
  assert.deepEqual(w.oproepen.slice(0, 6).map(x => x.soort), ['lezen', 'lezen', 'boeken', 'lezen', 'laden', 'boeken']);
  assert.deepEqual(w.oproepen[0].beweging, w.oproepen[1].beweging);
  assert.deepEqual(w.oproepen[0].beweging, w.oproepen[2].beweging);
  assert.deepEqual(w.oproepen[0].beweging, w.oproepen[3].beweging);
  assert.deepEqual(w.oproepen[0].beweging, w.oproepen[5].beweging);
  assert.equal(w.oproepen[4].centen, 1000);
  assert.equal(w.oproepen[4].idem, 'kaartlaad:aankoop-1');
  assert.equal(w.staat.saldo, 750);
  assert.equal(Object.keys(w.staat.boekingen).length, 1);
});

test('OV-betaalbewijs: tegenstrijdig tekort mag geen bankopdracht starten', async () => {
  const w = wereld({ antwoord: r => ({ ...r, ok: true }) }); w.staat.saldo = 0;
  geenKaart(w, await w.kaartKoop(session, aanvraag));
  assert.equal(w.oproepen.filter(x => x.soort === 'laden').length, 0);
});

test('OV-betaalbewijs: bankweigering blijft weigering zonder kaart', async () => {
  const w = wereld({ laden: () => ({ status: 402, error: 'Bank weigert.' }) }); w.staat.saldo = 0;
  const r = await w.kaartKoop(session, aanvraag);
  assert.equal(r.status, 402); assert.equal(r.error, 'Bank weigert.');
  assert.equal(w.staat.kaarten.length, 0); assert.equal(w.meldingen.length, 0);
  assert.equal(Object.keys(w.staat.boekingen).length, 0);
});

test('OV-betaalbewijs: onbevestigde oplading stopt zonder tweede betaalopdracht', async () => {
  const w = wereld({ laden: () => undefined }); w.staat.saldo = 0;
  geenKaart(w, await w.kaartKoop(session, aanvraag));
  assert.equal(w.oproepen.filter(x => x.soort === 'boeken').length, 1);
});

test('OV-betaalbewijs: bestaande historische kaart krijgt geen achterafbewijs', async () => {
  const w = wereld();
  const r = await w.kaartKoop(session, aanvraag);
  delete w.staat.kaarten[0].boekingRef; delete w.staat.kaarten[0].betaaldAt;
  const herstart = wereld({ staat: kopie(w.staat) });
  const al = await herstart.kaartKoop(session, aanvraag);
  assert.equal(al.herhaald, true); assert.equal(al.kaartje.id, r.kaartje.id);
  assert.equal(Object.hasOwn(al.kaartje, 'boekingRef'), false);
  assert.equal(Object.hasOwn(al.kaartje, 'betaaldAt'), false);
  assert.equal(herstart.oproepen.length, 0);
});

test('OV-betaalbewijs: echte Pay-guard geeft bij onbereikbare motor geen toestemming tot opladen', async () => {
  const w = wereld(); w.staat.saldo = 0;
  let gelezen = 0;
  // De debit bestaat bij de motor, maar zowel de impliciete lookup in de
  // echte Pay-guard als de expliciete leesdeur kunnen hem nu niet ophalen.
  const motor = { async boekBekend() { gelezen++; return { status: 503, error: 'Motor onbereikbaar.' }; },
    async boekGuard() { assert.fail('Geen nieuwe motorboeking bij ontoereikend spiegelsaldo'); } };
  Object.assign(w.ctx.pay, require('../server/kern/pay/boeking')({
    geldModus: 'motor', motorklant: motor,
    waardePoort: () => ({ status: 402, error: 'Onvoldoende saldo.' })
  }));
  geenKaart(w, await w.kaartKoop(session, aanvraag));
  assert.equal(gelezen, 1, 'onbekende koopbron stopt al vóór de betaalopdracht');
  assert.equal(w.oproepen.filter(x => x.soort === 'laden').length, 0);
});

test('OV-betaalbewijs: gevonden eerdere debit na saldoweigering geeft kaart zonder opladen', async () => {
  const w = wereld({ antwoord: () => ({ status: 402, error: 'Spiegelsaldo te laag.' }) });
  const r = await w.kaartKoop(session, aanvraag);
  assert.equal(r.ok, true);
  assert.equal(w.staat.saldo, 0);
  assert.equal(w.oproepen.filter(x => x.soort === 'laden').length, 0);
  assert.equal(w.oproepen.filter(x => x.soort === 'boeken').length, 1);
  assert.equal(r.kaartje.boekingRef, Object.values(w.staat.boekingen)[0].id);
});

for (const uit of [undefined, {}, { status: 404, error: 'Niet gevonden.' },
  { status: 404, code: 'PAY_BOEKING_ONBEKEND', onbekend: true, ok: true, error: 'Tegenstrijdig.' }])
  test('OV-betaalbewijs: onzekere afwezigheid ' + JSON.stringify(uit) + ' start geen oplading', async () => {
    const w = wereld(); w.staat.saldo = 0;
    w.ctx.pay.boekBekend = async () => uit;
    geenKaart(w, await w.kaartKoop(session, aanvraag));
    assert.equal(w.oproepen.filter(x => x.soort === 'laden').length, 0);
  });
