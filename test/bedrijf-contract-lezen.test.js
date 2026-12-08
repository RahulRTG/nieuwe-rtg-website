/* Echte handlers en contractklok, zonder HTTP-montageclaim. Lezen en
   geweigerde handelingen mogen geen ontbrekende contractopslag aanmaken. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
function wereld(w = {}) {
  const routes = new Map(); let start, saves = 0;
  require('../server/bedrijf/contract')({
    app: { post: (pad, fn) => routes.set(pad, fn) }, save: () => saves++,
    schoon: (v, n) => String(v ?? '').trim().slice(0, n), nu: () => '2026-12-08T12:00:00Z',
    dag: () => '2026-12-08', rid: () => 'nieuw', log: () => {},
    werkPoort: () => ({ w, l: { naam: 'eigenaar' } }),
    eigenVeld: (obj, key) => Object.hasOwn(obj, key) ? obj[key] : null,
    startBron: (naam, recht, fn) => { assert.equal(naam, 'contracten'); assert.equal(recht, 'recht'); start = fn; }
  });
  return { w, saves: () => saves, start: () => start({ w }), roep(pad, body = {}) {
    let status = 200, antwoord;
    routes.get('/api/bedrijf/' + pad)({ body }, { status(n) { status = n; return this; }, json(v) { antwoord = v; } });
    return { status, body: antwoord };
  } };
}

test('lijst en startbeeld laten ontbrekende contractopslag afwezig', () => {
  for (const actie of [w => w.roep('contracten'), w => w.start()]) {
    const w = wereld(), voor = JSON.stringify(w.w);
    actie(w);
    assert.equal(JSON.stringify(w.w), voor);
    assert.equal(w.saves(), 0);
  }
});

test('ontbrekend contract tekenen of opzeggen schrijft niets', () => {
  for (const actie of ['contract/teken', 'contract/opzeggen']) {
    const w = wereld(), voor = JSON.stringify(w.w);
    assert.equal(w.roep(actie, { contractId: 'mist', naam: 'Mens', partij: 'wij', reden: 'stop' }).status, 404);
    assert.equal(JSON.stringify(w.w), voor);
    assert.equal(w.saves(), 0);
  }
});

test('lijst bewaart bron, selecteert benoemde velden en gebruikt de gedeelde contractklok', () => {
  const w = wereld({ contracten: {
    a: { id: 'a', titel: 'Huur', soort: 'huur', status: 'actief', eindigt: '2026-12-28', opzegtermijnDagen: 30, tekst: 'privé', handtekeningen: ['privé'] },
    b: { id: 'b', titel: 'Licentie', soort: 'licentie', status: 'actief', eindigt: '2027-01-10', opzegtermijnDagen: 10 },
    c: { id: 'c', titel: 'Onbepaald', soort: 'huur', status: 'concept', eindigt: null }
  } });
  const voor = JSON.stringify(w.w), lijst = w.roep('contracten').body;
  assert.deepEqual(lijst.contracten.map(c => c.id), ['a', 'b', 'c']);
  assert.deepEqual(lijst.binnenkortOpzeggen.map(c => c.id), ['b']);
  assert.deepEqual(lijst.opzegdagVoorbij.map(c => c.id), ['a']);
  assert.equal(lijst.zonderEinddatum, 1);
  assert.deepEqual(w.roep('contracten', { soort: 'huur' }).body.contracten.map(c => c.id), ['a', 'c']);
  assert.deepEqual(w.start(), { binnenkortOpzeggen: 1, opzegdagVoorbij: 1 });
  for (const c of lijst.contracten) { assert.equal(c.tekst, undefined); assert.equal(c.handtekeningen, undefined); }
  lijst.contracten[0].titel = 'anders';
  assert.equal(JSON.stringify(w.w), voor);
  assert.equal(w.saves(), 0);
});
