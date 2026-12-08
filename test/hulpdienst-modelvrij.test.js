'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/hulpdienst');
const projectie = require('../server/kern/hulpdienst/bordfeiten');
for (const stand of ['0', '1']) test('zes korpssoorten: eigen bordfeiten, geen model of inzet, AI-uit=' + stand, async () => {
  const oud = process.env.RTG_AI_UIT; process.env.RTG_AI_UIT = stand;
  let modellen = 0, saves = 0;
  const db = { data: { suppliers: [], hulp: { meldingen: [{ korps: 'A', tekst: 'Privetekst A', status: 'gemeld' },
    { korps: 'B', tekst: 'Privetekst B', status: 'gemeld' }],
    eenheden: { A: [{ status: 'vrij' }, { status: 'onderweg' }], B: [{ status: 'vrij' }] },
    opnames: [{ ziekenhuis: 'A', patient: 'geheim' }], consulten: { A: [{ patient: 'geheim' }] }, bedden: { A: { totaal: 12, bezet: 5 } } } } };
  const voor = JSON.stringify(db.data);
  const { hulpdienst: hulp } = maak({ db, save: () => { saves++; }, crypto: require('node:crypto'), findSupplier: () => null,
    anthropic: { messages: { create: async () => { modellen++; throw Error('Verboden model'); } } } });
  try {
    for (const type of ['politie', 'brandweer', 'ambulance', 'specials', 'ziekenhuis', 'huisarts']) {
      const r = await hulp.meldkamerAi({ code: 'A', type, name: 'Eigen' }, undefined, 'bordoverzicht');
      assert.equal(r.ai, false); assert.equal(r.handmatig, false); assert.equal(r.werkkaart, null);
      assert.equal(r.tellingen.eenheden, 2); assert.equal(r.tellingen.vrijeEenheden, 1);
      assert.equal(r.tellingen.openGetoondeMeldingen, 1);
      assert.doesNotMatch(JSON.stringify(r), /Privetekst|patient|geheim/);
      assert.match(r.antwoord, /maximaal 50/); assert.match(r.antwoord, /niets toegewezen of gewijzigd/);
      if (type === 'ziekenhuis') { assert.equal(r.tellingen.beddenBezet, 5); assert.match(r.antwoord, /minus bezet: 7/); }
      if (type === 'huisarts') assert.equal(r.tellingen.getoondeConsulten, 1);
    }
    assert.equal((await hulp.meldkamerAi({ code: 'B', type: 'politie' }, undefined, 'bordoverzicht')).tellingen.eenheden, 1);
    assert.equal((await hulp.meldkamerAi({ code: 'A', type: 'restaurant' }, undefined, 'bordoverzicht')).status, 403);
    assert.equal((await hulp.meldkamerAi(null, undefined, 'bordoverzicht')).status, 403);
    assert.equal((await hulp.meldkamerAi({ code: 'A', type: 'politie' }, 'Wijs toe', 'bordoverzicht')).status, 422);
    assert.equal(modellen, 0); assert.equal(saves, 0); assert.equal(JSON.stringify(db.data), voor);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
test('ongeldige beddenbron geeft geen capaciteit, een conflict wordt expliciet getoond', () => {
  assert.equal(projectie({ bedden: { totaal: '12', bezet: 5 } }, true).status, 422);
  const conflict = projectie({ bedden: { totaal: 2, bezet: 5 } }, true);
  assert.match(conflict.antwoord, /Bronconflict/); assert.doesNotMatch(conflict.antwoord, /minus bezet:/);
  assert.match(projectie({ bedden: { totaal: 12, bezet: 5 } }, true).antwoord, /minus bezet: 7/);
  const onbekend = projectie({ bedden: { totaal: 0, bezet: 0 } });
  assert.equal(onbekend.tellingen.beddenTotaal, undefined); assert.match(onbekend.antwoord, /capaciteit is onbekend/);
});
