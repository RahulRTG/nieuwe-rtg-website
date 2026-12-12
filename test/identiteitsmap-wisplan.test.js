/* Een wisopdracht bezit alleen de vastgelegde bestanden en bytes. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { maakIdentiteitsmap } = require('../server/identiteitsmap');

test('gewijzigde bytes stoppen het wiswerk; een gedeeltelijke retry raakt geen latere upload', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wisplan-'));
  try {
    const map = maakIdentiteitsmap(tmp), bestand = naam => path.join(tmp, naam);
    fs.writeFileSync(bestand('5-100.png'), 'scan');
    fs.writeFileSync(bestand('5-selfie-100.png'), 'selfie');
    fs.writeFileSync(bestand('55-100.png'), 'andermans scan');
    const plan = map.planWissen(5).sort((a, b) => a.naam.localeCompare(b.naam));
    assert.equal(plan.length, 2);
    fs.writeFileSync(bestand('5-200.png'), 'later bewijs');
    fs.writeFileSync(bestand('5-selfie-100.png'), 'andere bytes');
    assert.throws(() => map.wisGepland(5, plan), /gewijzigd sinds het wisbesluit/);
    assert.equal(fs.existsSync(bestand('5-100.png')), false, 'eerste bestand was al gewist');
    assert.equal(fs.readFileSync(bestand('5-selfie-100.png'), 'utf8'), 'andere bytes');
    fs.writeFileSync(bestand('5-selfie-100.png'), 'selfie');
    map.wisGepland(5, plan); map.wisGepland(5, plan);
    assert.equal(fs.existsSync(bestand('5-selfie-100.png')), false);
    assert.equal(fs.readFileSync(bestand('5-200.png'), 'utf8'), 'later bewijs');
    assert.equal(fs.readFileSync(bestand('55-100.png'), 'utf8'), 'andermans scan');
    assert.throws(() => map.wisGepland(5, map.planWissen(55)), /Ongeldige afbakening/);
    assert.equal(fs.readFileSync(bestand('55-100.png'), 'utf8'), 'andermans scan');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
