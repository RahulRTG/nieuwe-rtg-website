'use strict';

/* De centrale provider wordt in de echte server al null in de strikte stand.
   Deze gerichte toets geeft de drie kantoormodules bewust tóch een provider:
   zo bewaken we dat hun eigen directe paden RTG_AI_UIT vóór iedere aanroep
   sluiten en een eerlijk gelabelde handmatige/regelwaarde teruggeven. */
process.env.RTG_AI_UIT = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakIdeeen } = require('../server/kern/ideeen');
const { maakWerkplaats } = require('../server/kern/werkplaats');
const { maakRedactie } = require('../server/kern/redactie');

const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200);
const provider = (tel) => ({ messages: { create: async () => { tel.aantal++; throw new Error('model mag niet draaien'); } } });

test('Ideeenkamer sluit ook een aanwezige provider en bewaart een regelkaart met herkomst', async () => {
  const tel = { aantal: 0 };
  const db = { data: { ideeen: { _seed: true, lijst: [{
    id: 'idee-strict', titel: 'Veilige werkbank', brief: 'Een werkbank voor makers.', bureaus: ['atelier'],
    status: 'nieuw', uitwerking: null, spinoffs: [], reacties: [], at: '2026-01-01T00:00:00.000Z'
  }] } } };
  const kern = maakIdeeen({ db, save() {}, crypto, anthropic: provider(tel), schoon });
  const r = await kern.ideeen.aiUitwerken('idee-strict');
  assert.equal(tel.aantal, 0, 'strict mag de provider niet aanraken');
  assert.deepEqual({ ai: r.ai, modus: r.modus, bron: r.bron, handmatig: r.handmatig },
    { ai: false, modus: 'regels', bron: 'ideeenkamer-regelkaart', handmatig: true });
  assert.equal(r.werkkaart.uitvoering, 'handmatig');
  assert.equal(r.idee.uitwerkingMeta.bron, 'ideeenkamer-regelkaart');
  assert.match(r.idee.uitwerking.atelier, /Handmatige werkkaart/);
});

test('Werkplaats sluit ook een aanwezige provider en bewaart geen nagebootste cheftekst', async () => {
  const tel = { aantal: 0 };
  const db = { data: { werkplaats: { _seed: true, items: [{
    id: 'wp-strict', soort: 'nieuw', doelSoort: null, doel: null, naam: 'Veilige app', brief: '',
    status: 'idee', plan: null, kritiek: null, at: '2026-01-01T00:00:00.000Z'
  }] } } };
  const kern = maakWerkplaats({ db, save() {}, crypto, anthropic: provider(tel), schoon });
  const uit = await kern.werkplaats.aiUitwerken('wp-strict');
  const kritiek = await kern.werkplaats.aiKritiek('wp-strict');
  assert.equal(tel.aantal, 0, 'strict mag ook de kritiekroute niet laten infereren');
  for (const r of [uit, kritiek]) {
    assert.equal(r.ai, false);
    assert.equal(r.modus, 'regels');
    assert.equal(r.bron, 'werkplaats-regelkaart');
    assert.equal(r.handmatig, true);
    assert.equal(r.werkkaart.uitvoering, 'handmatig');
  }
  assert.match(uit.item.plan.doel, /Handmatig doel/);
  assert.match(kritiek.item.kritiek, /Handmatige controlekaart/);
  assert.equal(kritiek.item.planMeta.bron, 'werkplaats-regelkaart');
  assert.equal(kritiek.item.kritiekMeta.bron, 'werkplaats-regelkaart');
});

test('Redactie sluit ook een aanwezige provider en levert een conceptkaart plus regelcontrole', async () => {
  const tel = { aantal: 0 };
  const db = { data: { redactie: { _seed: true, artikelen: [{
    id: 'art-strict', kop: 'Controleerbare feiten', rubriek: 'nieuws', intro: '', tekst: '[check]',
    auteur: 'Redactie', status: 'concept', at: '2026-01-01T00:00:00.000Z', publicatieAt: null
  }], edities: [] } } };
  const kern = maakRedactie({ db, save() {}, crypto, anthropic: provider(tel), schoon }).redactie;
  const schrijf = await kern.aiSchrijf('een controleerbaar onderwerp', 'nieuws');
  const redactie = await kern.aiRedactie('art-strict');
  assert.equal(tel.aantal, 0, 'strict mag geen schrijf- of redactie-aanroep doen');
  assert.deepEqual({ ai: schrijf.ai, modus: schrijf.modus, bron: schrijf.bron, handmatig: schrijf.handmatig },
    { ai: false, modus: 'handmatig', bron: 'redactie-handmatige-conceptkaart', handmatig: true });
  assert.equal(schrijf.werkkaart.uitvoering, 'handmatig');
  assert.match(schrijf.tekst, /Handmatige conceptkaart/);
  assert.deepEqual({ ai: redactie.ai, modus: redactie.modus, bron: redactie.bron, handmatig: redactie.handmatig },
    { ai: false, modus: 'regels', bron: 'redactie-regelcontrole', handmatig: true });
  assert.equal(redactie.werkkaart.uitvoering, 'handmatig');
  assert.match(redactie.redactie, /^Regelcontrole/);
});
