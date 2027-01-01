'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');

function omgeving(soort) {
  const boekingen = [];
  const db = { data: { suppliers: [] }, writable: true };
  const k = maak({ db, save() {}, schoon: (v, n) => String(v || '').slice(0, n), acties: {
    careBoek() { throw new Error('Gebruik de bestaande bevestigde boekactie'); },
    careOverzicht: () => ({ aanbieders: [{ id: 'TEST', naam: 'Testpraktijk', behandelingen: [
      { id: 'TEST-B', naam: 'Testbehandeling', soort, tijden: ['10:00'], duurMin: 20, prijs: 10 }
    ] }] }),
    async boekBehandeling(sess, body) { boekingen.push({ sess, body }); return { ok: true, boeking: { ref: 'TEST-BOEKING' } }; }
  } });
  const zeg = q => metBroncontrole(() => true, () => k.fluisterZeg('user-17', 'Testlid', q, { key: 'user-17', tier: 'rtg' }));
  return { zeg, boekingen };
}
for (const soort of ['medisch', 'wellness']) {
  test(soort + ': boekvoorstel belooft geen automatische gezondheidsdeling', async () => {
    const x = omgeving(soort);
    const r = await x.zeg('boek een behandeling bij Testpraktijk morgen om 10:00');
    assert.equal(r.voorstel, true);
    assert.equal(x.boekingen.length, 0);
    assert.doesNotMatch(r.antwoord, /zorgprofiel reist mee/i);
    if (soort === 'medisch') assert.match(r.antwoord, /apart een intake delen/);
  });
  test(soort + ': bevestigde boekactie is geen bewijs van gezondheidsdeling', async () => {
    const x = omgeving(soort);
    await x.zeg('boek een behandeling bij Testpraktijk morgen om 10:00');
    const r = await x.zeg('ja');
    assert.equal(r.gedaan, true);
    assert.equal(x.boekingen.length, 1);
    assert.equal(x.boekingen[0].sess.key, 'user-17');
    assert.match(r.antwoord, /TEST-BOEKING/);
    assert.doesNotMatch(r.antwoord, /zorgprofiel reisde mee/i);
    if (soort === 'medisch') assert.match(r.antwoord, /Deel een intake/);
  });
}
