'use strict';
/* De productiepoort van Werk OS (MARKETING.md par. 6.8): in productie dicht tot
   een eigen, commit-gebonden en getekende vrijgave; buiten productie open. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const maakPoort = require('../server/middleware/werkos-productiepoort');
const vrijgave = require('../server/config/werkos-vrijgave');
const { maakGetekendeVrijgave } = require('./foundation-vrijgave-fixture');

function vraag(poort, pad, methode = 'POST') {
  const req = { method: methode, path: pad, body: {} };
  return new Promise(resolve => {
    const koppen = {};
    const res = { code: 200,
      set(n, w) { koppen[String(n).toLowerCase()] = String(w); return res; },
      status(c) { res.code = c; return res; },
      json(b) { resolve({ status: res.code, cache: koppen['cache-control'] || null, body: b }); return res; } };
    poort(req, res, () => resolve({ status: 200, door: true }));
  });
}
const DICHT = ['/api/bedrijf/ondernemen/factuur/maak', '/api/bedrijf/ondernemen/factuur/herinnering/verstuur',
  '/api/bedrijf/mijn', '/api/bedrijf', '/api/bedrijf/', '/api/werk-gast/beeld', '/api/werk-gast/betaling/start',
  '/api/werk-leverancier/besluit'];
const DICHT_ENV = Object.freeze({ RTG_WERKOS_DICHT: '1' });
const OPEN = ['/api/bedrijfsprofiel', '/api/werk-gastenlijst', '/api/supplier/marketing/balie', '/api/salon/feed'];

test('0. in productie staat Werk OS standaard open (besluit van de eigenaar, 21 december 2026)', async () => {
  const poort = maakPoort({ productie: true, env: {} });
  for (const pad of DICHT) assert.equal((await vraag(poort, pad)).door, true, pad);
  assert.deepEqual(vrijgave.status({ productie: true, env: { RTG_WERKOS_DICHT: '0' } }),
    { productie: true, open: true, reden: 'open-zonder-vrijgave' });
  assert.equal(vrijgave.DICHT_NAAM, 'RTG_WERKOS_DICHT');
});

test('1. dichtgezet in productie zonder vrijgave: de drie deuren zijn dicht, met 503 en no-store', async () => {
  const poort = maakPoort({ productie: true, env: DICHT_ENV });
  for (const pad of DICHT) {
    const r = await vraag(poort, pad);
    assert.equal(r.status, 503, pad);
    assert.equal(r.body.code, 'functie-niet-beschikbaar', pad);
    assert.equal(r.cache, 'no-store', pad);
  }
  for (const pad of OPEN) assert.equal((await vraag(poort, pad)).door, true, pad + ' hoort niet bij Werk OS');
});

test('2. veilige uitgangen blijven open, maar alleen met hun eigen methode', async () => {
  const poort = maakPoort({ productie: true, env: DICHT_ENV });
  for (const sleutel of maakPoort.VEILIGE_UITGANGEN) {
    const [methode, pad] = sleutel.split(' ');
    assert.equal((await vraag(poort, pad, methode)).door, true, sleutel);
    assert.equal((await vraag(poort, pad, 'GET')).status, 503, 'GET ' + pad);
  }
  assert.deepEqual([...maakPoort.VEILIGE_UITGANGEN].sort(), ['POST /api/bedrijf/sleutel/intrek',
    'POST /api/bedrijf/storing/meld', 'POST /api/bedrijf/uitgave/goedkeuring/intrekken',
    'POST /api/werk-gast/betaling/status']);
});

test('3. buiten productie staat Werk OS open', async () => {
  const poort = maakPoort({ productie: false, env: {} });
  for (const pad of DICHT) assert.equal((await vraag(poort, pad)).door, true, pad);
  assert.equal(vrijgave.status({ productie: false }).open, true);
});

test('4. de vlag alleen opent niets; een andere spelling ook niet', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkos-leeg-'));
  try {
    assert.deepEqual(vrijgave.beoordeel({ env: {}, root }),
      { aangevraagd: false, vrijgegeven: false, reden: 'standaard-gesloten' });
    assert.equal(vrijgave.beoordeel({ env: { [vrijgave.ENV_NAAM]: 'true' }, root }).reden, 'vlag-ongeldig');
    assert.equal(vrijgave.beoordeel({ env: { [vrijgave.ENV_NAAM]: '1' }, root }).reden, 'runtimebewijs-ongeldig');
    assert.equal(vrijgave.status({ productie: true, env: { ...DICHT_ENV, [vrijgave.ENV_NAAM]: '1' }, root }).open, false);
    // Een verschrijving van de dicht-instelling sluit; ze opent nooit.
    assert.equal(vrijgave.status({ productie: true, env: { RTG_WERKOS_DICHT: 'ja' }, root }).open, false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('5. vlag plus getekend dossier met de Werk OS-controles opent de poort', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkos-vrij-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  maakGetekendeVrijgave(root);
  const env = { ...DICHT_ENV, [vrijgave.ENV_NAAM]: '1' };
  const b = vrijgave.beoordeel({ env, root });
  assert.equal(b.vrijgegeven, true, JSON.stringify(b));
  const poort = maakPoort({ productie: true, env, root });
  for (const pad of DICHT) assert.equal((await vraag(poort, pad)).door, true, pad);
  // Zonder vlag blijft hetzelfde dossier dicht.
  assert.equal((await vraag(maakPoort({ productie: true, env: DICHT_ENV, root }), DICHT[0])).status, 503);
});

test('6. een rode pentest of een dossier voor andere code houdt Werk OS dicht', async t => {
  const env = { [vrijgave.ENV_NAAM]: '1' };
  const rood = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkos-rood-'));
  t.after(() => fs.rmSync(rood, { recursive: true, force: true }));
  maakGetekendeVrijgave(rood, { wijzigDossier: d => { d.controles.onafhankelijkePentest.status = 'FAIL'; } });
  assert.equal(vrijgave.beoordeel({ env, root: rood }).vrijgegeven, false);
  const ander = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkos-ander-'));
  t.after(() => fs.rmSync(ander, { recursive: true, force: true }));
  maakGetekendeVrijgave(ander, { runtimeCommit: 'c'.repeat(40) });
  assert.equal(vrijgave.beoordeel({ env, root: ander }).vrijgegeven, false);
  assert.deepEqual([...vrijgave.WERKOS_CONTROLES],
    ['juridischeVrijgave', 'privacyDpia', 'onafhankelijkePentest', 'backupHerstel']);
});

test('7. de poort hangt vóór de domeinroutes en de interne ingangen sluiten mee', () => {
  const bron = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const lijf = bron('server/opzet/lijfpoort.js');
  assert.ok(lijf.indexOf("werkos-productiepoort')()") > lijf.indexOf("foundation-productiepoort')()"),
    'na de body-parser en de Foundation-poort');
  assert.ok(lijf.indexOf("werkos-productiepoort')()") > 0);
  assert.match(bron('server/opzet/routetoegang.js'), /werkos-vrijgave'\)\.open\(\) \? kern\.bedrijf : null/);
  assert.match(bron('server/kern/experience/broker-workos.js'), /werkos-vrijgave'\)\.open\(\) \? kern\.bedrijf : null/);
  assert.match(bron('server/kern/experience/workos-runtime.js'), /!require\('\.\.\/\.\.\/config\/werkos-vrijgave'\)\.open\(\)/);
});
