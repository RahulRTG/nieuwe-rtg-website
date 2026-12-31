/* Een taak op iemands naam en een oordeel over zijn uren: een bewaard bericht op
   zijn eigen RTG-account, een keer, en nooit aan wie het zelf deed. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');

test('taak toegewezen en uren beoordeeld komen in de bel van wie het aangaat', async () => {
  const f = await fixture();
  try {
    const pia = await f.lid('Pia', ['directie']), anoniem = await f.lid('Zonder account', ['directie']);
    const reg = await f.api('/api/auth/register', { name: 'Pia Geheim', email: 'pia.werk@x.nl', phone: '0612340077', password: 'geheim123', geboortedatum: '1990-05-05', tier: 'rtg', pasApp: 'rtg' });
    const tok = reg.body.token; assert.ok(tok);
    const k = await f.api('/api/bedrijf/lid/koppel', { ...pia.context }, tok);
    assert.equal(k.status, 200, JSON.stringify(k.body));
    const bel = async () => ((await f.api('/api/notifications', {}, tok)).body.notifications || []);
    const tel = async t => (await bel()).filter(n => n.title === t).length;

    const b = { ...f.eigenaar.context, titel: 'Offerte nakijken', wie: 'Pia', deadline: '2027-06-01', idem: crypto.randomUUID() };
    const taak = (await f.api('/api/bedrijf/taak/maak', b)).body.taak;
    await f.api('/api/bedrijf/taak/maak', b);
    assert.equal(await tel('Taak voor u'), 1, 'de dubbele klik geeft geen tweede bericht');
    await f.api('/api/bedrijf/taak/maak', { ...pia.context, titel: 'Voor mezelf', wie: 'Pia', idem: crypto.randomUUID() });
    assert.equal(await tel('Taak voor u'), 1, 'wie zichzelf een taak geeft, krijgt geen bericht');
    assert.equal((await f.api('/api/bedrijf/taak/maak', { ...f.eigenaar.context, titel: 'x', wie: 'Zonder account', idem: crypto.randomUUID() })).status, 200, 'zonder RTG-account gaat het gewoon door');

    const uur = await f.api('/api/bedrijf/uren/schrijf', { ...pia.context, taakId: taak.id, minuten: 30, datum: new Date().toISOString().slice(0, 10), omschrijving: 'Gelezen', factureerbaar: false, idem: crypto.randomUUID() });
    assert.equal(uur.status, 200, JSON.stringify(uur.body));
    const oordeel = { ...f.eigenaar.context, taakId: taak.id, regelId: uur.body.regel.id, versie: 1, handeling: 'afwijzen', reden: 'Verkeerde dag.', idem: crypto.randomUUID() };
    assert.equal((await f.api('/api/bedrijf/uren/wijzig', oordeel)).status, 200);
    await f.api('/api/bedrijf/uren/wijzig', oordeel);
    assert.equal(await tel('Uw uren zijn afgekeurd'), 1);
    assert.match((await bel()).find(n => n.title === 'Uw uren zijn afgekeurd').body, /Verkeerde dag/);
    assert.ok(anoniem.id);
  } finally { await f.sluit(); }
});
