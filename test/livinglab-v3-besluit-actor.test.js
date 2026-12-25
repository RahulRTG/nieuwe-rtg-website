'use strict';
/* Regressietoets voor VERDER.md V3: besluitZet mag b.door NIET als actor in
   het auditspoor, besluitenlog of de beloning schrijven. De actor komt altijd
   uit de geverifieerde sessie (wie); door blijft hoogstens als genoemd veld. */
const test = require('node:test');
const assert = require('node:assert/strict');
const maakCyclus = require('../server/kern/livinglab/cyclus');

test('V3: besluitZet gebruikt sessie-actor wie voor audit, besluitenlog en beloning (niet b.door)', () => {
  const audits = [];
  const beloningen = [];
  let saved = 0;
  const studie = {
    id: 'st-1',
    labId: 'lab-1',
    stap: 'besluit',
    dossier: { logboek: [], besluitenlog: [] }
  };
  let seq = 0;
  const cyclus = maakCyclus({
    kader: { STAPPEN: ['vraag', 'besluit'], CYCLUS: [{ naam: 'Vraag' }, { naam: 'Besluit' }] },
    vindStudie: (id) => (id === 'st-1' ? studie : null),
    schoon: (v, max) => String(v || '').trim().slice(0, max),
    rid: () => 'r-' + (++seq),
    nu: () => '2026-12-25T00:00:00.000Z',
    save: () => { saved++; },
    audit: (labId, actie, wie, ref, detail) => audits.push({ labId, actie, wie, ref, detail }),
    spel: { beloon: (s, soort, wie) => beloningen.push({ soort, wie }) }
  });

  const out = cyclus.besluitZet('st-1', {
    soort: 'gestopt',
    door: 'Vervalste Naam',
    reden: 'Het bewijs bleef ontoereikend voor opschaling in deze ronde.'
  }, 'sessie:jan-jansen');

  assert.equal(out.ok, true);
  assert.equal(saved, 1);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].wie, 'sessie:jan-jansen', 'auditlog moet de sessie-actor bevatten, niet b.door');
  assert.equal(beloningen.length, 1);
  assert.equal(beloningen[0].wie, 'sessie:jan-jansen', 'beloning moet naar de sessie-actor gaan');
  assert.equal(studie.dossier.besluitenlog[0].wie, 'sessie:jan-jansen');
  assert.equal(studie.dossier.besluitenlog[0].namens, 'Vervalste Naam');
  assert.equal(studie.besluit.door, 'Vervalste Naam');
  assert.equal(studie.besluit.actor, 'sessie:jan-jansen');
});
