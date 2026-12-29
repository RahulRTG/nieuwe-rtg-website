/* WAT EEN VERKOPER VAN EEN REIS OPGEEFT (kern/luchthaven/verkoop-opgave.js), los van
   de vlucht waar het op komt te staan. Wat hier bewezen wordt:
   - een plek telt alleen als hij helemaal is ingevuld, tot en met de polen en de
     datumgrens; een lege breedte of lengte wordt nooit stilletjes nul;
   - elke weigering zegt wat er mist, en dat verschilt per soort reis;
   - wat er bij een verkochte reis stond ligt vast; wat er nog niet stond mag erbij,
     behalve een afspraak die de reiziger niet kende toen hij boekte.
   Draai los: node --test test/verkoop-opgave.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { verkoopVan, verschuift, opzet } = require('../server/kern/luchthaven/verkoop-opgave')({ schoon: (x, n) => String(x == null ? '' : x).trim().slice(0, n), nu: () => 'nu' });

const oslo = m => Object.assign({ plaats: 'Oslo', label: 'Gardermoen', lat: 60.2, lng: 11.1, minuten: 120 }, m), geld = m => Object.assign({ stoelen: 10, prijs: 5000 }, m);
const geef = (soort, m, oud) => verkoopVan(soort, oud || null, geld(m), 'staf'), fout = (soort, m, oud) => { const r = geef(soort, m, oud); assert.equal(r.status, 400, JSON.stringify([soort, m, r])); return r.error; };

test('een plek is helemaal ingevuld of hij telt niet, en een lege breedte is geen evenaar', () => {
  const VERTREK = 'Geef bij de aankomst een naam, een plek en de reisduur in minuten.';
  for (const m of [{ lat: null }, { lng: null }, { lat: undefined }, { lng: undefined }, { lat: 90.1 }, { lat: -90.1 }, { lng: 180.1 }, { lng: -180.1 }, { lat: 'noord' }, { label: ' ' }, { minuten: 9 }, { minuten: 1441 }, { minuten: 30.5 }, { minuten: undefined }])
    assert.equal(fout('vertrek', { aankomst: oslo(m) }), VERTREK, JSON.stringify(m));
  for (const m of [{ lat: 90 }, { lat: -90 }, { lng: 180 }, { lng: -180 }, { lat: 0, lng: 0 }, { minuten: 10 }, { minuten: 1440 }]) { const r = geef('vertrek', { aankomst: oslo(m) }); assert.ok(r.verkoop, JSON.stringify([m, r])); for (const k of Object.keys(m)) assert.equal(r.verkoop.aankomst[k], m[k]); }
  assert.equal(geef('vertrek', { aankomst: oslo() }).verkoop.aankomst.plaats, undefined, 'waar een vertrek landt staat al op het bord');
});

test('elke weigering zegt wat er mist: een aankomst heeft een reisduur nodig, een aansluiting een begin en een eind', () => {
  const zonderPlaats = oslo({ plaats: '' }), zonderDuur = oslo({ minuten: undefined });
  assert.equal(fout('aankomst', { vertrek: zonderPlaats }), 'Geef bij het vertrek een plaats, een naam en een plek op, met de reisduur in minuten.');
  assert.equal(fout('aankomst', { vertrek: zonderDuur }), 'Geef bij het vertrek een plaats, een naam en een plek op, met de reisduur in minuten.');
  assert.equal(fout('elders', { vertrek: zonderPlaats, aankomst: oslo() }), 'Geef bij het vertrek een plaats, een naam en een plek op.'); assert.ok(geef('elders', { vertrek: zonderDuur, aankomst: oslo() }).verkoop, 'bij een aansluiting staat de duur bij de aankomst');
  assert.equal(fout('aankomst', {}), 'Geef op waar deze reis vertrekt.'); assert.equal(fout('elders', { vertrek: oslo() }), 'Geef op waar en wanneer deze reis aankomt.');
  assert.equal(fout('elders', { vertrek: oslo({ plaats: ' rtg AIRPORT ' }), aankomst: oslo() }), 'Een reis van of naar deze luchthaven maakt u op het bord.');
  assert.equal(fout('vertrek', { aankomst: oslo({ zone: 'Mars/Olympus' }) }), 'Deze tijdzone kennen we niet. Schrijf hem zoals Europe/Lisbon.');
  assert.deepEqual([[0, 1], [901, 1], [2.5, 1], ['x', 1]].map(([stoelen, prijs]) => fout('vertrek', { stoelen, prijs })), Array(4).fill('Geef 1 tot 900 stoelen op.'));
  assert.deepEqual([-1, 10000001, 0.5, 'gratis'].map(prijs => fout('vertrek', { prijs })), Array(4).fill('Geef de prijs per stoel in hele centen.'));
  assert.deepEqual([geef('vertrek', { stoelen: 900, prijs: 0 }).verkoop.stoelen, geef('vertrek', { stoelen: 1, prijs: 10000000 }).verkoop.prijs], [900, 10000000]);
  assert.deepEqual([-1, 601, 1.5].map(minOverstap => fout('vertrek', { minOverstap })), Array(3).fill('De kortste overstap is 0 tot 600 minuten.')); assert.equal(geef('vertrek', { minOverstap: 600 }).verkoop.minOverstap, 600);
  assert.deepEqual([-1, 101, 'half'].map(terugDeel => fout('vertrek', { terugDeel })), Array(3).fill('Geef 0 tot 100 procent terug bij annuleren.')); assert.deepEqual([0, 100].map(t => geef('vertrek', { terugDeel: t }).verkoop.terugDeel), [0, 100]);
  for (const valuta of [{ code: 'kr', bedrag: '1' }, { code: 'NOK' }, { code: 'NOK', bedrag: 'veel' }, { code: 'NOK', bedrag: '1,2345' }]) assert.equal(fout('vertrek', { valuta }), 'Geef een munt van drie letters en een bedrag op.'); assert.deepEqual(geef('vertrek', { valuta: { code: 'NOK', bedrag: '1250,50', extra: 1 } }).verkoop.valuta, { code: 'NOK', bedrag: '1250,50' });
});

test('wat de verkoper weglaat blijft, wat hij leeg opstuurt vervalt', () => {
  const vol = geef('vertrek', { aankomst: oslo(), airline: 'Een', samen: 'Ster', minOverstap: 40, terugDeel: 50, valuta: { code: 'NOK', bedrag: '900' } }).verkoop, stil = geef('vertrek', {}, vol).verkoop;
  assert.deepEqual(opzet(stil), opzet(vol)); assert.deepEqual([stil.door, stil.at], ['staf', 'nu']);
  assert.deepEqual(opzet(geef('vertrek', { aankomst: null, airline: '', samen: '', minOverstap: 0, terugDeel: null, valuta: null }, vol).verkoop), opzet({}));
});

test('is er een plaats vergeven, dan ligt vast wat er stond; een plek of plaatsnaam die er nog niet was mag erbij', () => {
  const vol = geef('elders', { vertrek: oslo(), aankomst: oslo({ plaats: undefined, label: 'Rome', zone: 'Europe/Rome' }), airline: 'Een', samen: 'Ster', minOverstap: 40, terugDeel: 50 }).verkoop, anders = m => verschuift(vol, geef('elders', m, vol).verkoop);
  assert.equal(anders({}), false); assert.equal(anders({ prijs: 9999, stoelen: 20, valuta: { code: 'NOK', bedrag: '5' } }), false, 'prijs, stoelen en munt gelden voor wie nog komt');
  for (const m of [{ airline: 'Twee' }, { airline: '' }, { samen: 'Maan' }, { minOverstap: 0 }, { terugDeel: 0 }, { terugDeel: null }]) assert.equal(anders(m), true, JSON.stringify(m));
  for (const m of [{ label: 'Oslo S' }, { plaats: 'Bergen' }, { lat: 60.3 }, { lng: 11.2 }, { zone: 'Europe/Oslo' }]) assert.equal(anders({ vertrek: oslo(m) }), true, JSON.stringify(m)); assert.equal(anders({ vertrek: oslo() }), false);
  assert.equal(anders({ aankomst: oslo({ label: 'Rome', zone: 'Europe/Rome', minuten: 121 }) }), true, 'een andere reisduur'); assert.equal(anders({ aankomst: oslo({ label: 'Rome', zone: 'Europe/Rome' }) }), false);
  const { airline, samen, terugDeel, ...ouder } = geef('vertrek', {}).verkoop; assert.deepEqual([airline, samen, terugDeel, verschuift(ouder, geef('vertrek', {}, ouder).verkoop)], [null, null, null, false], 'een verkoop van voor deze velden is niet ineens anders');
  const kaal = geef('vertrek', {}).verkoop; assert.equal(verschuift(kaal, geef('vertrek', { aankomst: oslo() }, kaal).verkoop), false, 'er was nog geen plek: die mag erbij');
  assert.equal(verschuift(geef('vertrek', { aankomst: oslo() }).verkoop, geef('vertrek', { aankomst: null }).verkoop), true, 'een beloofde plek weghalen mag niet');
  for (const m of [{ airline: 'Een' }, { samen: 'Ster' }, { minOverstap: 10 }, { terugDeel: 0 }]) assert.equal(verschuift(kaal, geef('vertrek', m, kaal).verkoop), true, 'een afspraak die er bij het boeken niet stond: ' + JSON.stringify(m));
});
