/* VANDAAG IS OVERAL DEZELFDE DAG, OOK OM HALF EEN 'S NACHTS.

   Een factuur krijgt de Nederlandse kalenderdag (kern/facturatie/motor.js). Vier plekken legden
   daar "vandaag" in UTC naast. In het uur na middernacht, en in de zomer twee uur lang, was het
   bij hen nog gisteren. Op `main` gemeten in de nacht van 28 december 2026:
     - een verse factuur stond in de kasprognose een week te laat, en telde als "morgen";
     - de verkoper kon een ontvangst of betaalafspraak van vandaag niet boeken ("niet in de
       toekomst");
     - een herinnering uit Werk OS kreeg de dag van gisteren, dus zag de marketingbalie hem niet
       en stuurde een tweede.
   Overdag is er niets te zien, en daarom staat hier elk moment vast.
   Draai los: node --test test/factuurdag-nacht.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { herinnering: herinneringNu } = require('../server/kern/marketing/nogwaar');
const ouderdom = require('../server/kern/onderneming/ouderdom');

/* [het moment, de dag in Nederland, de dag erna]; in alle drie is het in UTC nog een dag eerder. */
const NACHT = [
  ['2026-12-27T23:30:00.000Z', '2026-12-28', '2026-12-29'],
  ['2026-07-14T22:30:00.000Z', '2026-07-15', '2026-07-16'],
  ['2026-12-31T23:00:00.000Z', '2027-01-01', '2027-01-02']
];
const verkoper = { code: 'ZAAK', naam: 'Zaak' }, wie = { factuurId: 'f1', verkoperCode: 'ZAAK', actor: 'u1' };
const factuur = (datum, vervaldatum) => ({ id: 'f1', nummer: 'F-1', documentSoort: 'factuur', totaal: 120, datum, vervaldatum, betaald: false, verkoper, koper: { codenaam: 'Stille Reiger' } });
function facturatie(f, nu) {
  const deps = { vind: (x) => (x === f.id ? f : null), save: () => {}, crypto, nu: () => nu, inBundel: () => true };
  return { af: require('../server/kern/facturatie/afwikkeling')(deps), regel: require('../server/kern/facturatie/betaalregeling')(deps), herinner: require('../server/kern/facturatie/herinnering')(deps) };
}

for (const [nu, vandaag, morgen] of NACHT) {
  test(nu + ': een post die vandaag vervalt is vandaag aan de beurt', () => {
    const over = (vervaldatum) => ouderdom.dagenOver({ vervaldatum }, Date.parse(nu));
    assert.deepEqual([over(vandaag), over(morgen)], [0, -1]);
  });

  test(nu + ': een ontvangst en een betaalafspraak van vandaag mogen, van morgen niet', () => {
    const boek = (datum) => facturatie(factuur(vandaag, morgen), nu).af.afwikkelInBundel({ ...wie, versie: 0, soort: 'ontvangst', bedragMinor: 4000, datum, referentie: 'R-1', reden: 'bank nagekeken', akkoord: true });
    assert.equal(boek(vandaag).ok, true, JSON.stringify(boek(vandaag)));
    assert.match(boek(morgen).error, /niet in de toekomst/);
    const spreek = (afgesprokenOp) => facturatie(factuur(vandaag, morgen), nu).regel.regelingVoorbeeld({ ...wie, soort: 'regeling-vastleggen', reden: 'in twee keer', afgesprokenOp, klantBevestiging: 'per mail', termijnen: [{ datum: morgen, bedragMinor: 12000 }] });
    assert.equal(spreek(vandaag).ok, true, JSON.stringify(spreek(vandaag)));
    assert.match(spreek(morgen).error, /niet in de toekomst/);
  });

  test(nu + ': een herinnering uit Werk OS draagt de dag van vandaag, en de marketingbalie ziet hem', () => {
    const f = factuur('2026-06-01', '2026-06-15'), beeld = facturatie(f, nu).herinner.herinnering(f);
    assert.deepEqual([beeld.datum, beeld.bedragMinor], [vandaag, 12000]);
    /* Hetzelfde uur: de balie legde dit voorstel al klaar, en daarna ging Werk OS voor. */
    const nog = { posten: [{ bedrag: 120, vervaldatum: '2026-06-15' }], laatsteHerinnering: beeld.datum, origineel: 120 };
    const v = { op: nu, concept: 'Er staat nog € 120,00 open.', factuur: { nummer: 'F-1', bedrag: 120, sinds: '2026-06-15' } };
    assert.match(herinneringNu(nog, v, new Date(nu)).error, /al een herinnering uit via Werk OS/);
  });

  test(nu + ': wat vandaag vervalt is nog niet te laat voor een herinnering', () => {
    const f = factuur(vandaag, vandaag), b = facturatie(f, nu).herinner.herinnering(f);
    assert.deepEqual([b.mogelijk, b.bedragMinor], [false, 0]);
  });
}
