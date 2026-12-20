'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
test('uren doorlopen schrijven, beoordeling, correctie, factuur en duurzame herhaling', async () => {
  let f;
  try {
    f = await fixture({ DEMO_SUPPLIER: 'KIKUNOI' }); await verkoper(f);
    const projectId = await f.maakWerk(), c = f.eigenaar.context, controle = await f.lid('Beoordelaar', ['directie']);
    const taak = await f.api('/api/bedrijf/taak/maak', { ...c, titel: 'Advies uitvoeren', projectId, idem: crypto.randomUUID() });
    assert.equal(taak.status, 200); const taakId = taak.body.taak.id;
    const b = { ...c, taakId, minuten: 90, datum: new Date().toISOString().slice(0, 10), omschrijving: 'Advies uitgevoerd', factureerbaar: true, idem: crypto.randomUUID() };
    const schrijf = () => f.api('/api/bedrijf/uren/schrijf', b);
    const dubbel = await Promise.all([schrijf(), schrijf()]); dubbel.forEach(r => assert.equal(r.status, 200, JSON.stringify(r.body)));
    assert.equal(dubbel[0].body.regel.id, dubbel[1].body.regel.id); const regelId = dubbel[0].body.regel.id;
    const beoordeel = { taakId, regelId, versie: 1, handeling: 'goedkeuren', reden: 'Resultaat gecontroleerd', idem: crypto.randomUUID() };
    assert.equal((await f.api('/api/bedrijf/uren/wijzig', { ...beoordeel, ...c })).status, 403);
    assert.equal((await f.api('/api/bedrijf/uren/wijzig', { ...beoordeel, ...controle.context })).status, 200);
    const fb = { ...c, projectId, betaaltermijn: 14, regels: [{ omschrijving: 'Afgesproken dienst', aantal: 1, stukMinor: 12000, btw: 21 }], urenIds: [regelId] };
    const voor = await f.api('/api/bedrijf/ondernemen/factuur/voorbeeld', fb); assert.equal(voor.status, 200, JSON.stringify(voor.body));
    const correctie = await f.api('/api/bedrijf/uren/wijzig', { ...b, regelId, versie: 2, handeling: 'correctie', minuten: 60, reden: 'Pauze verwijderd', idem: crypto.randomUUID() });
    assert.equal(correctie.status, 200);
    assert.equal((await f.api('/api/bedrijf/ondernemen/factuur/boek', { ...fb, bronVersie: voor.body.bronVersie, akkoord: true, idem: crypto.randomUUID() })).status, 409);
    assert.equal((await f.api('/api/bedrijf/uren/wijzig', { ...controle.context, ...beoordeel, versie: 3, idem: crypto.randomUUID() })).status, 200);
    const nieuw = await f.api('/api/bedrijf/ondernemen/factuur/voorbeeld', fb);
    const boek = await f.api('/api/bedrijf/ondernemen/factuur/boek', { ...fb, bronVersie: nieuw.body.bronVersie, akkoord: true, idem: crypto.randomUUID() });
    assert.equal(boek.status, 200, JSON.stringify(boek.body));
    const lees = () => f.api('/api/bedrijf/uren/beeld', { ...c, projectId });
    let r = (await lees()).body.taken[0].regels[0]; assert.equal(r.factuurRef, boek.body.factuur.id); assert.equal(r.historie.length, 3);
    assert.equal((await f.api('/api/bedrijf/uren/wijzig', { ...b, regelId, versie: r.versie, handeling: 'correctie', reden: 'Nogmaals', idem: crypto.randomUUID() })).status, 409);
    await f.herstart(); r = (await lees()).body.taken[0].regels[0]; assert.equal(r.factuurRef, boek.body.factuur.id);
    assert.equal((await schrijf()).body.regel.id, regelId);
    await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen: ['verkoop'] });
    assert.equal((await schrijf()).status, 403);
  } finally { if (f) await f.sluit(); }
});
