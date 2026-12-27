'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/werk-overdracht');
test('echte overdracht: persoonlijk aannemen, canonieke uitvoerder, dubbele ontvangst en harde herstart', async () => {
  let f;
  try {
    f = await fixture(); const c = f.eigenaar.context, vc = f.vervanger.context;
    const voor = await f.invoer('voorstellen');
    const dubbel = await Promise.all([f.api('/api/bedrijf/overdracht/wijzig', voor), f.schrijf(voor)]);
    dubbel.forEach(r => assert.equal(r.status, 200, JSON.stringify(r.body))); assert.deepEqual(dubbel[0].body, dubbel[1].body);
    assert.equal((await f.schrijf({ ...voor, toelichting: 'Andere inhoud' })).status, 409);
    assert.equal((await f.rij()).wieId, f.eigenaar.id);
    const neem = await f.invoer('aannemen', vc);
    const zonder = { ...neem }; delete zonder.confirmationDigest;
    assert.equal((await f.schrijf(zonder)).status, 428);
    assert.equal((await f.schrijf({ ...neem, confirmationDigest: '0'.repeat(64) })).status, 409);
    assert.equal((await f.rij()).wieId, f.eigenaar.id);

    assert.equal((await f.schrijf({ ...neem, ...c })).status, 403);
    assert.equal((await f.schrijf(neem)).status, 200);
    let t = (await f.api('/api/bedrijf/taken', { ...vc, projectId: f.projectId })).body.taken[0];
    assert.equal(t.wieId, f.vervanger.id); assert.equal(t.wie, 'Vervanger'); assert.equal(t.overdrachtHistorie.length, 2);
    assert.equal((await f.api('/api/bedrijf/overdracht/beeld', c)).body.telling.afgedekt, 1);
    const rollen = (await f.api('/api/bedrijf/mijn-rechten', vc)).body.rollen;
    assert.deepEqual(rollen.sort(), ['projectleider', 'verkoop']);
    await f.herstart(); assert.deepEqual((await f.schrijf(neem)).body, (await f.schrijf(neem)).body);
    assert.equal((await f.rij()).wieId, f.vervanger.id); assert.equal((await f.rij()).historie.length, 2);
    const terug = await f.invoer('teruggeven', vc); assert.equal((await f.schrijf(terug)).status, 200);
    t = (await f.api('/api/bedrijf/taken', { ...c, projectId: f.projectId })).body.taken[0];
    assert.equal(t.wieId, f.eigenaar.id); assert.equal(t.overdrachtHistorie.length, 3);
    await f.herstart(); assert.equal((await f.rij()).historie.length, 3);
    assert.equal((await f.schrijf(terug)).status, 200);
    assert.equal((await f.api('/api/bedrijf/project/wijzig', { ...c, projectId: f.projectId, eigenaar: 'Vervanger', reden: 'Projectleiding overgedragen' })).status, 200);
    assert.equal((await f.overdrachtBeeld()).body.andere.find(a => a.soort === 'Projecteigenaarschap').aantal, 0, 'eigenaars-id volgt de gewijzigde naam');
    await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.vervanger.id, rollen: ['medewerker'] });
    assert.equal((await f.schrijf(neem)).status, 403); assert.equal((await f.schrijf(terug)).status, 403);
  } finally { if (f) await f.sluit(); }
});
test('voorstel veroudert bij planning of kenniswijziging en wordt niet namens vervanger goedgekeurd', async () => {
  let f;
  try {
    f = await fixture(); const c = f.eigenaar.context;
    assert.equal((await f.schrijf(await f.invoer('voorstellen'))).status, 200);
    assert.equal((await f.doe('stap', { projectId: f.projectId, versie: 4, stap: 'plannen', datum: f.vandaag,
      wie: 'Ondernemer', locatie: 'Andere zaal' })).status, 200);
    assert.equal((await f.schrijf(await f.invoer('aannemen', f.vervanger.context))).status, 409);
    assert.equal((await f.schrijf(await f.invoer('intrekken'))).status, 200);
    assert.equal((await f.schrijf(await f.invoer('voorstellen'))).status, 200);
    assert.equal((await f.api('/api/bedrijf/kennis/schrijf', { ...c, vervangtId: f.artikelId, titel: 'Nieuwe instructie', tekst: 'Eerst locatie controleren.',
      geldigTot: f.tot })).status, 200);
    const r = await f.schrijf(await f.invoer('aannemen', f.vervanger.context)); assert.equal(r.status, 409);
    assert.equal((await f.rij()).wieId, f.eigenaar.id);
    assert.equal((await f.schrijf(await f.invoer('intrekken', f.vervanger.context))).status, 200);
  } finally { if (f) await f.sluit(); }
});
test('werkruimte-isolatie, actuele kennisrechten, intrekking en gedeeld beheer gelden vóór herhaling', async () => {
  let f;
  try {
    f = await fixture(); const c = f.eigenaar.context, vc = f.vervanger.context;
    const r = await f.overdrachtBeeld(vc, { lidId: f.eigenaar.id }); assert.equal(r.status, 403);
    assert.equal((await f.overdrachtBeeld(f.beheer)).status, 403);
    const voor = await f.invoer('voorstellen'); assert.equal((await f.schrijf(voor)).status, 200);
    const neem = await f.invoer('aannemen', vc); assert.equal((await f.schrijf(neem)).status, 200);
    const ander = await f.maakRuimte('Ander bedrijf');
    assert.notEqual((await f.schrijf({ ...neem, werkruimte: ander.werkruimte })).status, 200);
    await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.vervanger.id, rollen: ['projectleider'] });
    assert.equal((await f.schrijf(neem)).status, 403, 'klantrecht hoort bij de taak, ook bij replay');
    assert.equal((await f.overdrachtBeeld()).body.telling.afgedekt, 0);
    await f.api('/api/bedrijf/lid/uit-dienst', { ...f.beheer, lidId: f.vervanger.id, reden: 'Lidmaatschap beëindigd' });
    assert.notEqual((await f.schrijf(neem)).status, 200);
    const d = (await f.overdrachtBeeld(c)).body;
    assert.equal(d.telling.afgedekt, 0); assert.match(d.taken[0].overdracht.belemmeringen.join(' '), /actief intern lid/);
    assert.equal((await f.schrijf({ ...voor, idem: crypto.randomUUID() })).status, 409);
  } finally { if (f) await f.sluit(); }
});
