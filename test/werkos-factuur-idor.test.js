'use strict';
/* Werk OS-gatenlijst, punt 1 (MARKETING.md par. 6.8): kan een werkruimte bij de
   facturen van een andere? Alle factuurroutes zoeken een factuur via
   ondernemen-factuur.js `vind`: alleen binnen de eigen werkruimte, bij een eigen
   opdracht, met de eigen verkoper. Deze proef probeert het van buiten, ook met
   een tweede werkruimte die aan HETZELFDE bedrijf (dezelfde verkoper) hangt. */
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');

const LEZEN = ['/api/bedrijf/ondernemen/factuur/beeld', '/api/bedrijf/ondernemen/factuur/pdf',
  '/api/bedrijf/ondernemen/factuur/herinnering/voorbeeld'];
const SCHRIJVEN = ['/api/bedrijf/ondernemen/factuur/afwikkelen', '/api/bedrijf/ondernemen/factuur/herinnering/verstuur',
  '/api/bedrijf/ondernemen/factuur/boek'];

test('een andere werkruimte kan een factuur niet lezen, afwikkelen, aanmanen of overschrijven', { timeout: 120000 }, async () => {
  let f;
  try {
    f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI' });
    const v = await verkoper(f);
    const projectA = await f.maakWerk(), a = f.eigenaar.context;
    const fb = { ...a, projectId: projectA, betaaltermijn: 14,
      regels: [{ omschrijving: 'Afgesproken dienst', aantal: 1, stukMinor: 12000, btw: 21 }] };
    const voor = await f.api('/api/bedrijf/ondernemen/factuur/voorbeeld', fb);
    assert.equal(voor.status, 200, JSON.stringify(voor.body));
    const boek = await f.api('/api/bedrijf/ondernemen/factuur/boek', { ...fb, bronVersie: voor.body.bronVersie,
      akkoord: true, idem: crypto.randomUUID() });
    assert.equal(boek.status, 200, JSON.stringify(boek.body));
    const factuurA = boek.body.factuur;
    assert.equal((await f.api('/api/bedrijf/ondernemen/factuur/beeld', { ...a, projectId: projectA })).status, 200,
      'de eigen werkruimte leest haar eigen factuur');

    // Werkruimte B, door hetzelfde account ingericht en aan hetzelfde bedrijf gekoppeld.
    const ruimte = await f.maakRuimte('Tweede vestiging');
    const beheerB = { werkruimte: ruimte.werkruimte, beheerToken: ruimte.beheerToken };
    const aanmeld = (await f.api('/api/bedrijf/lid/aanmeld', { werkruimte: ruimte.werkruimte, naam: 'Ondernemer B' })).body;
    assert.equal((await f.api('/api/bedrijf/lid/besluit', { ...beheerB, lidId: aanmeld.lidId, akkoord: true })).status, 200);
    assert.equal((await f.api('/api/bedrijf/lid/rollen', { ...beheerB, lidId: aanmeld.lidId, rollen: ['directie'] })).status, 200);
    const b = { werkruimte: ruimte.werkruimte, lidToken: aanmeld.lidToken };
    assert.equal((await f.api('/api/bedrijf/lid/koppel', b, v.token)).status, 200);
    const zelfdeVerkoper = await f.api('/api/bedrijf/werkruimte/entiteit', { ...b, entiteitId: v.entiteit }, v.token);
    assert.equal(zelfdeVerkoper.status, 200, 'B hangt aan hetzelfde bedrijf: het zwaarste geval ' + JSON.stringify(zelfdeVerkoper.body));

    const pogingen = [
      { ...b, projectId: projectA },                                        // andermans opdracht
      { ...b, projectId: projectA, factuurId: factuurA.id },                // plus het factuurnummer
      { ...b, projectId: projectA, creditnotaId: factuurA.id, contactIndex: 0 },
      { ...a, lidToken: b.lidToken, projectId: projectA },                  // A's werkruimte met B's sleutel
    ];
    for (const pad of [...LEZEN, ...SCHRIJVEN]) for (const poging of pogingen) {
      const r = await f.api(pad, { ...poging, soort: 'betaald', akkoord: true, regels: fb.regels,
        bronVersie: voor.body.bronVersie, idem: crypto.randomUUID() }, v.token);
      // B's eigen sleutel: de opdracht bestaat in B niet. A's werkruimte met B's sleutel: de sleutel past niet.
      const verwacht = poging.werkruimte === a.werkruimte ? 403 : 404;
      assert.equal(r.status, verwacht, pad + ' met ' + JSON.stringify(poging).slice(0, 80) + ': ' + JSON.stringify(r.body));
      assert.ok(!JSON.stringify(r.body || {}).includes(factuurA.nummer), pad + ' lekt het factuurnummer');
    }
    // Niets veranderde aan de factuur van A.
    const na = await f.api('/api/bedrijf/ondernemen/factuur/beeld', { ...a, projectId: projectA });
    assert.equal(na.status, 200);
    assert.equal(na.body.betaaldGenoteerd, false);
    assert.deepEqual(na.body.factuur, (await f.api('/api/bedrijf/ondernemen/factuur/beeld', { ...a, projectId: projectA })).body.factuur);
    assert.equal(na.body.factuur.id, factuurA.id);
    assert.equal(na.body.herinnering?.verstuurd || 0, 0);
  } finally { if (f) await f.sluit(); }
});
