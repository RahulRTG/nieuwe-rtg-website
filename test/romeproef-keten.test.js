/* Meet de actuele routes; het historische ROMEPROEF-register bewijst niet
   dat de persona vandaag nog de bedoelde geld- en reisdeur bereikt. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { meet } = require('../scripts/romeproef');
const helper = require('./helper');

test('de Rome-keten bereikt pot en reisaanvraag met betaald account en bewaakt de gratis grens', { timeout: 120000 }, async () => {
  const proef = await meet();
  const pot = proef.schakels.find(s => s.nr === 11);
  assert.equal(pot.status, 200);
  assert.equal(pot.stand, 'gesloten');
  assert.match(pot.ziet, /45317 centen, stand 0/);
  assert.equal(proef.schakels.find(s => s.nr === 13).stand, 'gesloten', 'Rome krijgt geen andere bestemming');
  assert.equal(proef.schakels.find(s => s.nr === 18).status, 200, 'de groepsproef bereikt de aanvraag');
  const verlof = proef.schakels.find(s => s.nr === 10);
  assert.equal(verlof.stand, 'openBekend', 'een wachtend verzoek bewijst nog geen toekomstige vrije dag');
  assert.match(verlof.ziet, /UNKNOWN/);
  assert.match(verlof.ziet, /bij de leidinggevende wachtend: true/);
  assert.match(verlof.ziet, /tijd vrijgemaakt: false/);
  for (const nr of [6, 7, 9]) {
    const storing = proef.storingen.find(s => s.nr === nr);
    assert.equal(storing.stand, 'gehouden', storing.wat);
  }
  assert.equal(proef.telling.open, 0);
  assert.equal(proef.telling.stuk, 0);
  assert.equal(proef.telling.gebroken, 0);
  assert.equal(proef.sluitMetBevinding, true);
  assert.match(proef.wereld.vrienden, /betaling is niet gemeten/);
});

test('een ontbrekende betaalpersona breekt de meetopstelling af vóór de keten', { timeout: 120000 }, async () => {
  const zetPas = helper.maakBetaaldRtgTestaccount;
  helper.maakBetaaldRtgTestaccount = () => {};
  try {
    await assert.rejects(meet(), /Anna: de eigen server bevestigt de betaalde RTG-testpersona niet/);
  } finally { helper.maakBetaaldRtgTestaccount = zetPas; }
});
