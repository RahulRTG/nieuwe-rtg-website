'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const maak = require('../server/kern/bureau/ai');
for (const stand of ['0', '1']) test('bureau-statusoverzicht gebruikt bestaande projectie zonder uitvoering of model, AI-uit=' + stand, async () => {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = stand;
  let modellen = 0;
  const beeld = { kop: 'Wij missen zicht', datum: '2026-12-08',
    tellingen: { beslissingen: 2, lopend: 1, achterstallig: 3, storingen: 1, afgekapt: 1, dezeWeek: 4, waarde: 999 },
    regels: [{ soort: 'storing', tekst: 'Bron niet leesbaar', detail: 'Telt niet mee', geheim: 'niet kopieren' }] };
  const voor = JSON.stringify(beeld);
  const bank = maak({ schoon: s => String(s || ''), graaf: key => { assert.equal(key, 'eigen'); return {}; },
    nuBeeld: () => beeld, delegatie: () => ({ domeinen: [{ naam: 'Gezondheid', niveau: 0 }] }),
    anthropic: { messages: { create: async () => { modellen++; throw Error('Verboden model'); } } } });
  try {
    const r = await bank.bureauAI('eigen', undefined, 'statusoverzicht');
    assert.equal(r.ai, false); assert.equal(r.handmatig, false); assert.equal(r.werkkaart, null);
    assert.equal(r.tellingen.storingen, 1); assert.equal(r.tellingen.afgekapt, 1);
    assert.equal(r.tellingen.waarde, undefined); assert.equal(r.regels[0].geheim, undefined);
    assert.match(r.antwoord, /geen garantie/); assert.match(r.antwoord, /niets aangevraagd of bevestigd/);
    assert.deepEqual(r.mandaten, [{ naam: 'Gezondheid', niveau: 0 }]);
    assert.equal(JSON.stringify(beeld), voor);
    for (const [vraag, opdracht] of [['Regel dit', 'statusoverzicht'], [undefined, 'regel'], [undefined, null]])
      assert.equal((await bank.bureauAI('eigen', vraag, opdracht)).status, 422);
    beeld.tellingen.storingen = NaN;
    assert.equal((await bank.bureauAI('eigen', undefined, 'statusoverzicht')).status, 422);
    beeld.tellingen.storingen = 0;
    assert.equal((await bank.bureauAI('eigen', undefined, 'statusoverzicht')).tellingen.storingen, 0);
    assert.equal(modellen, 0);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});
