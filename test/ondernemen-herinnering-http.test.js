'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
let x, verzendBody, ontvangst;
const basis = { contactIndex: 0, reden: 'Vervallen bedrag gecontroleerd', toelichting: 'Neem gerust contact op.' };
const routes = { voorbeeld: '/api/bedrijf/ondernemen/factuur/herinnering/voorbeeld', verstuur: '/api/bedrijf/ondernemen/factuur/herinnering/verstuur' };
const roep = (pad, b = {}, auth = x.v.token) => x.f.api(routes[pad], { ...x.f.eigenaar.context, projectId: x.projectId, ...b }, auth);
test.before(async () => { x = await require('./lib/ondernemen-herinnering')(); });
test.after(async () => { if (x) await x.f.sluit(); });
test('herinneringsvoorbeeld gebruikt echte klant, huidige restschuld en persoonlijke afzender; verouderde bronnen verzenden niets', async () => {
  const opgave = { datum: new Date().toISOString().slice(0, 10), referentie: 'BANK-1', reden: 'Afschrift gecontroleerd', akkoord: true };
  assert.equal((await x.factuur('afwikkelen', { ...opgave, soort: 'ontvangst', bedragMinor: 4000, versie: 0, idem: crypto.randomUUID() })).status, 200);
  assert.equal((await x.factuur('afwikkelen', { ...opgave, soort: 'betwisting', bedragMinor: 2000, versie: 1, idem: crypto.randomUUID() })).status, 200);
  const p = await roep('voorbeeld', { ...basis, naar: 'valse@rtmail', van: 'valse@rtmail', bedragMinor: 1 });
  assert.equal(p.status, 200, JSON.stringify(p.body)); assert.equal(p.body.plan.bedragMinor, 6000); assert.equal(p.body.plan.naar, x.klant.adres);
  const van = (await x.f.api('/api/member/rtmail/adres', {}, x.v.token)).body.adres; assert.equal(p.body.plan.van, van);
  assert.equal((await x.inbox()).length, 0); assert.equal((await x.factuur('beeld')).body.herinnering.historie.length, 0);
  const oud = { ...basis, naar: 'valse@rtmail', van: 'valse@rtmail', bedragMinor: 1, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() };
  assert.equal((await x.contactZet({ ...x.contact, rol: 'Andere contactrol' })).status, 200);
  assert.equal((await roep('verstuur', oud)).status, 409); assert.equal((await x.contactZet(x.contact)).status, 200);
  assert.equal((await x.factuur('afwikkelen', { ...opgave, soort: 'ontvangst', bedragMinor: 1000, versie: 2, referentie: 'BANK-2', idem: crypto.randomUUID() })).status, 200);
  assert.equal((await roep('verstuur', oud)).status, 409); assert.equal((await x.inbox()).length, 0);
  await x.contactZet({ ...x.contact, email: 'klant@example.test' }); assert.equal((await roep('voorbeeld', basis)).status, 400);
  assert.equal((await x.contactZet(x.contact)).status, 200);
  assert.equal((await x.factuur('beeld')).body.herinneringContacten[0].email, x.contact.email);
  assert.equal((await roep('voorbeeld', { ...basis, contactIndex: -1 })).status, 400);
});
test('bevestigde herinnering heeft exact het restbedrag; concurrentie, nieuwe herhaalsleutel en harde herstart maken geen dubbele post', async () => {
  const p = await roep('voorbeeld', basis); assert.equal(p.status, 200, JSON.stringify(p.body)); assert.equal(p.body.plan.bedragMinor, 5000);
  verzendBody = { ...basis, akkoord: true, bronVersie: p.body.bronVersie, idem: crypto.randomUUID() };
  const r = await Promise.all([roep('verstuur', verzendBody), roep('verstuur', verzendBody)]);
  r.forEach(a => assert.equal(a.status, 200, JSON.stringify(a.body))); assert.deepEqual(r[0].body, r[1].body); ontvangst = r[0].body;
  assert.equal(ontvangst.herinnering.bedragMinor, 5000);
  for (let n = 0; n < 2; n++) {
    await x.f.herstart(); assert.deepEqual((await roep('verstuur', verzendBody)).body, ontvangst);
    const berichten = await x.inbox(); assert.equal(berichten.length, 1); assert.equal(berichten[0].id, ontvangst.herinnering.berichtId);
    assert.match(berichten[0].tekst, /EUR 50.00/); assert.equal(berichten[0].veiligheid.integriteit, 'ongeschonden');
    const d = (await x.factuur('beeld')).body; assert.equal(d.herinnering.historie.length, 1); assert.equal(d.factuur.totaal, 120); assert.equal(d.afwikkeling.openMinor, 7000);
  }
  assert.equal((await roep('verstuur', { ...verzendBody, idem: crypto.randomUUID() })).status, 409);
  assert.equal((await roep('verstuur', { ...verzendBody, toelichting: 'Andere tekst' })).status, 409);
  assert.equal((await roep('voorbeeld', basis)).status, 409); assert.equal((await x.inbox()).length, 1);
});
test('twee identiteiten en financiële rechten staan ook vóór herhaling; geen onbevoegde berichtinzage', async () => {
  assert.ok([401, 403].includes((await roep('verstuur', verzendBody, null)).status));
  for (const pad of ['voorbeeld', 'verstuur']) assert.equal((await roep(pad, verzendBody, x.klant.token)).status, 403);
  const ander = await x.f.lid('Andere financiële medewerker', ['directie']);
  assert.equal((await roep('verstuur', { ...verzendBody, ...ander.context })).status, 403);
  assert.equal((await x.f.api('/api/member/rtmail/lees', { id: ontvangst.herinnering.berichtId }, (await x.f.api('/api/auth/register', {
    name: 'Derde testpersoon', email: crypto.randomUUID() + '@example.test', password: 'Test-derde-123!', phone: '0612345678', geboortedatum: '1985-01-01', tier: 'rtg', pasApp: 'rtg' })).body.token)).status, 404);
  assert.equal((await x.f.api('/api/bedrijf/lid/rollen', { ...x.f.beheer, lidId: x.f.eigenaar.id, rollen: ['projectleider', 'verkoop'] })).status, 200);
  for (const pad of ['voorbeeld', 'verstuur']) assert.equal((await roep(pad, verzendBody)).status, 403);
  assert.equal((await x.inbox()).length, 1);
});
