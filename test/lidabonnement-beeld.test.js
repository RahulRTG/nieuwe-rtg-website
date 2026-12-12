/* Contractweergave is geen toegangsbewijs. Alle echte contractstanden moeten
   eerlijk leesbaar blijven, zonder dat een aanbod of onbekende stand actief
   heet. De lezer bewaart eigen-accountselectie en contractprijzen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakContracten } = require('../server/kern/commercie/contract');

function wereld(status, pas = 'rtg') {
  const contracten = maakContracten({ db: { data: {} }, save: () => {} });
  const c = contracten.open({ pas, aanmeldingId: 'a', startAt: '2026-01-15T10:00:00Z', afgesprokenCenten: 6500 });
  c.status = status;
  const a = { id: 'a', accountId: 42, status: 'geaccepteerd' };
  const lezer = require('../server/kern/aanmeldingen/lidabonnement')({
    A: () => [a], B: () => [{ aanmeldingId: 'a', contractId: c.id, termijnen: [] }],
    contracten, PASSEN: { rtg: { naam: 'RTG', stem: 'je' }, business: { naam: 'Business', stem: 'u' } },
    eur: centen => centen / 100 });
  return { c, a, lezer };
}

test('aanbod, concept, acceptatie, verwerking en onbekende stand zijn nooit Actief', () => {
  const verwacht = { CONCEPT: /Concept/, AANGEBODEN: /Aangeboden/, GEACCEPTEERD: /Geaccepteerd/,
    VERLENGD: /verwerkt/, ONBEKEND: /onbekend/ };
  for (const pas of ['rtg', 'business']) for (const [status, tekst] of Object.entries(verwacht)) {
    const w = wereld(status, pas), voor = JSON.stringify(w.c);
    const beeld = w.lezer.mijn(42).abonnement;
    assert.match(beeld.standTekst, tekst, status);
    assert.doesNotMatch(beeld.standTekst, /^Actief/);
    assert.equal(beeld.kan.opzeggen, false);
    assert.equal(beeld.maandBedrag, 65);
    assert.equal(w.lezer.mijn(77).abonnement, null);
    assert.equal(JSON.stringify(w.c), voor);
  }
});

test('lopende en beëindigde standen houden hun eigen boodschap en bediening', () => {
  for (const status of ['ACTIEF', 'VERLENGBAAR', 'OPZEGGEND', 'GEEINDIGD']) {
    const w = wereld(status);
    w.c.eindigtOp = '2027-01-15T10:00:00Z';
    const beeld = w.lezer.mijn(42).abonnement;
    assert.equal(beeld.kan.opzeggen, ['ACTIEF', 'VERLENGBAAR'].includes(status));
    assert.match(beeld.standTekst, { ACTIEF: /^Actief/, VERLENGBAAR: /minimumtermijn/,
      OPZEGGEND: /15 januari 2027/, GEEINDIGD: /Beeindigd/ }[status]);
  }
});

test('een ontbrekende opzegeinddatum wordt als onbekend gemeld, niet als null', () => {
  for (const eindigtOp of [null, 'ongeldige datum']) {
    const w = wereld('OPZEGGEND'); w.c.eindigtOp = eindigtOp;
    const beeld = w.lezer.mijn(42).abonnement;
    assert.match(beeld.standTekst, /einddatum.*niet bekend/);
    assert.doesNotMatch(beeld.standTekst, /null|Invalid/);
  }
});

test('een onbekende contractprijs blijft anders dan een afgesproken gratis prijs', () => {
  for (const centen of [null, 0, 12345]) {
    const w = wereld('ACTIEF'); w.c.afgesprokenCenten = centen;
    const voor = JSON.stringify(w.c), beeld = w.lezer.mijn(42).abonnement;
    assert.equal(beeld.maandBedrag, centen === null ? null : centen / 100);
    assert.equal(JSON.stringify(w.c), voor);
  }
});
