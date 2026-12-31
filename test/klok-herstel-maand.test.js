/* EEN DOORGEGEVEN EINDTIJD DIE PAS NA 31 DAGEN WORDT AFGEWEZEN (server/routes/staff/klok-regels.js).
   De medewerker was op tijd en de manager niet. Dan mag de dienst niet voor altijd onbetaald blijven:
   beiden kunnen hem nog herstellen. Met de klok veertig dagen verder, langs de echte routes. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { wachtOpWaarde } = require('./helper');
const lusFixture = require('./lib/lus-fixture');

test('na dag 31 afgewezen: de medewerker geeft opnieuw door en de manager stelt vast', async () => {
  const f = await lusFixture('klokmaand', { RTG_DEMO: '1' });
  try {
    let mgr = await f.manager('KIKUNOI');
    const nieuw = async name => { const n = await f.ok('/api/supplier/staff/add', { name }, mgr); return { id: n.staff.id, pin: n.pin }; };
    const inlog = async w => (await f.ok('/api/supplier/login', { code: 'KIKUNOI', staffId: w.id, pin: w.pin })).token;
    const zora = await nieuw('Zora'), cato = await nieuw('Cato'), dienst = {};
    for (const w of [zora, cato]) {
      const tok = await inlog(w);
      await f.ok('/api/staff/clock', { action: 'in' }, tok);
      const e = (await f.ok('/api/staff/mine', {}, tok)).herstel[0], sinds = Date.now();
      await wachtOpWaarde(() => Date.now() - sinds > 2000, { wat: 'een dienst van twee seconden' });
      dienst[w.id] = { id: e.id, uit: new Date().toISOString(), eerder: new Date(Date.parse(e.in) + 1000).toISOString() };
      await f.ok('/api/staff/klok/voorstel', { id: e.id, uit: dienst[w.id].uit }, tok);
    }
    await f.ok('/api/supplier/staff/remove', { staffId: cato.id }, mgr);
    await f.herstart({ RTG_KLOK: '+40d' });
    mgr = await f.manager('KIKUNOI');
    const keur = (w, b) => f.post('/api/staff/klok/beoordeel', { id: dienst[w.id].id, reden: 'Het rooster zegt iets anders.', ...b }, mgr);
    for (const w of [zora, cato]) assert.equal((await keur(w, { besluit: 'afwijzen', gezien: dienst[w.id].uit })).status, 200);

    // ZAKT OP: eindFout dat ook bij een doorgegeven dienst vanaf vandaag telt
    const tok = await inlog(zora), opnieuw = await f.post('/api/staff/klok/voorstel', { id: dienst[zora.id].id, uit: dienst[zora.id].eerder }, tok);
    assert.equal(opnieuw.status, 200, JSON.stringify(opnieuw.body));
    assert.equal((await keur(zora, { besluit: 'goed', gezien: dienst[zora.id].eerder })).status, 200);
    assert.deepEqual((await f.ok('/api/staff/mine', {}, tok)).herstel, [], 'er staat niets meer open');
    // wie weg is kan niets meer doorgeven: de manager ziet hem nog en stelt vast
    const weg = async () => (await f.ok('/api/staff/klok/overzicht', {}, mgr)).uitDienst.find(r => r.id === cato.id);
    assert.deepEqual(((await weg()) || { afgewezen: [] }).afgewezen.map(e => e.id), [dienst[cato.id].id]);
    const vast = await keur(cato, { besluit: 'anders', uit: dienst[cato.id].eerder });
    assert.equal(vast.status, 200, JSON.stringify(vast.body)); assert.equal(await weg(), undefined);
    // de termijn zelf blijft: iets nieuws bijboeken van veertig dagen terug kan niet
    const oud = await f.post('/api/staff/klok/correctie', { staffId: zora.id, in: new Date(Date.now() - 3 * 3600000).toISOString(), uit: new Date(Date.now() - 2 * 3600000).toISOString() }, mgr);
    assert.equal(oud.status, 400); assert.match(oud.body.error, /31 dagen/);
  } finally { await f.klaar(); }
});
