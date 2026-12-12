'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fixture = require('./lib/ondernemen');
test('budget en meerwerk: rechten, versie, gelijktijdige herhaling, herstart en oude schrijver', async () => {
  const f = await fixture();
  try {
    const id = await f.maakWerk();
    const beeld = async () => (await f.beeld()).body.opdrachten.find(p => p.id === id);
    let p = await beeld();
    const budget = { ...f.eigenaar.context, projectId: id, versie: p.versie, stap: 'budget', budgetMinor: 5000,
      resterendMinor: 0, kostenBron: p.budget.kostenBron, akkoord: true, toelichting: 'Uitgavenplafond vastgesteld', idem: crypto.randomUUID() };
    const beperkt = await f.lid('Verkoop en uitvoering', ['projectleider', 'verkoop']);
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', { ...budget, ...beperkt.context })).status, 403);
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', { ...budget, lidToken: undefined, ...f.beheer })).status, 403);
    const r = await Promise.all([f.api('/api/bedrijf/praktijk/stap', budget), f.api('/api/bedrijf/praktijk/stap', budget)]);
    r.forEach(x => assert.equal(x.status, 200, JSON.stringify(x)));
    p = await beeld(); assert.equal(p.budget.historie.length, 1); assert.equal(p.budget.bedragMinor, 5000);
    assert.equal(p.budget.totaalVerwachtMinor, null, 'lege kostenbron is geen complete nulbegroting');
    assert.equal((await f.api('/api/bedrijf/project/wijzig', { ...f.eigenaar.context, projectId: id, budget: 1, reden: 'Omweg' })).status, 409);
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', { ...budget, budgetMinor: 6000 })).status, 409);
    const voorstel = { ...f.eigenaar.context, projectId: id, versie: p.versie, stap: 'wijziging-voorstel', akkoord: true,
      omschrijving: 'Workshop met uitgebreid verslag', bedragMinor: 18000, toelichting: 'Klant vraagt extra verslag', idem: crypto.randomUUID() };
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', voorstel)).status, 200);
    p = await beeld(); assert.equal(p.geld.afgesprokenMinor, 12000); assert.equal(p.afspraak.wijzigingen.length, 1);
    assert.equal((await f.doe('betaalverzoek', { projectId: id, versie: p.versie, aan: true })).status, 409);
    const akkoord = { ...f.eigenaar.context, projectId: id, versie: p.versie, stap: 'wijziging-akkoord', wijzigingId: p.afspraak.wijzigingen[0].id,
      akkoord: true, toelichting: 'Klant bevestigt nieuw totaal per telefoon', idem: crypto.randomUUID() };
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', akkoord)).status, 200);
    await f.herstart();
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', akkoord)).status, 200);
    p = await beeld(); assert.equal(p.geld.afgesprokenMinor, 18000); assert.equal(p.budget.historie.length, 1);
    assert.equal(p.afspraak.wijzigingen[0].van.bedragMinor, 12000);
    const verborgen = (await f.beeld({}, beperkt.context)).body.opdrachten[0];
    assert.equal(verborgen.afspraak, undefined); assert.equal(verborgen.budget, undefined);
    const project = await f.api('/api/bedrijf/project', { ...beperkt.context, projectId: id });
    assert.equal(project.body.project.budgetHistorie, undefined); assert.equal(project.body.project.budgetVerwachting, undefined);
    await f.api('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: f.eigenaar.id, rollen: ['projectleider','verkoop'] });
    assert.equal((await f.api('/api/bedrijf/praktijk/stap', akkoord)).status, 403, 'ingetrokken recht blijft ook bij herhaling van kracht');
  } finally { await f.sluit(); }
});
