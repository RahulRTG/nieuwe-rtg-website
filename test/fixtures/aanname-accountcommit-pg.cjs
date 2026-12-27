'use strict';
/* Testproces voor de echte productie-accountcommit, uitnodigingsclaim en
   Concern-opslag. De vaste identiteit is een fixture, geen auth- of bootproef. */
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const opslag = require('../../server/db'), accounts = require('../../server/accounts');
const web = require('../../server/web');

async function main() {
  assert.equal(process.env.NODE_ENV, 'production');
  assert.equal(require('../../server/accounts/duurzaamheid').gesloten(), true);
  opslag.load(); accounts.init();
  await opslag.startPostgres(); await accounts.startPostgres();
  const email = 'aanname-accountcommit@fixture.test';
  if (!accounts.findByLogin(email)) await accounts.achtergrondWerk(() =>
    accounts.createUserSync({ email, realName: 'Aanname PG', password: 'synthetische-proef-123', tier: 'guest' }));
  const lid = accounts.findByLogin(email), key = 'user-' + lid.id;
  const code = 'AANNAMEPG', sollicitatieId = 'aanname-accountcommit';
  let pauzeerActivering = false, hervatActivering;
  process.on('message', m => {
    if (m?.soort === 'hervat-activering' && hervatActivering) hervatActivering();
  });
  const claimCommit = async (...args) => {
    const ctx = require('../../server/db/verzoekcontext');
    if (pauzeerActivering && ctx.deelnemersMetWerk(ctx.huidige()).length) {
      pauzeerActivering = false;
      await new Promise(resolve => {
        hervatActivering = resolve; process.send({ soort: 'activering-klaar' });
      });
      hervatActivering = null;
    }
    return opslag.bewerkCollectie(...args);
  };
  const findSupplier = c => (opslag.db.data.suppliers || []).find(s => s.code === c);
  const concern = require('../../server/kern/concern')({ db: opslag.db, save: opslag.save,
    bewerkCollectie: opslag.bewerkCollectie, crypto, findSupplier, beheertZaak: () => true,
    schoon: (v, n) => String(v ?? '').trim().slice(0, n) });
  const werving = require('../../server/routes/supplier/werving/uitnodiging')({ kern: {
    db: opslag.db, save: opslag.save, bewerkCollectie: claimCommit, crypto, accounts,
    dienstverbandBronVoorAanname: concern.dienstverbandBronVoorAanname,
    dienstverbandUitAanname: concern.dienstverbandUitAanname,
    logActivity() {}, notifySupplier() {}
  } });
  const app = web(); app.use(opslag.postgresVerzoekMiddleware()); app.use(web.json());
  const route = (pad, fn) => app.post(pad, async (req, res) => {
    try { const r = await fn(req.body); res.status(r?.status || 200).json(r); }
    catch (e) { res.status(503).json({ error: e.message, code: e.code }); }
  });
  route('/voorbereid', async () => {
    await opslag.bewerkCollectie({ suppliers: 'lijst' }, w => {
      if (!w.suppliers.some(s => s.code === code)) w.suppliers.push({ code, name: 'Aanname PG', country: 'NL' });
    }, { duurzaam: true });
    const e = concern.entiteitNieuw(key, { naam: 'Aanname PG BV', land: 'NL' }).entiteit;
    const v = concern.vestigingNieuw(concern.entiteitVind(e.id), { naam: 'Werkplek' }).vestiging;
    assert.equal(concern.vestigingUnit(concern.vestigingVind(v.id), code, () => true).ok, true);
    return { entiteit: e.id, vestiging: v.id };
  });
  route('/aanname', async () => {
    const s = findSupplier(code);
    const inv = await werving.maakInvite(s, { name: 'Proefwerkgever' }, {
      naam: 'Aanname PG', role: 'staff', func: 'Kok', idem: 'sollicitatie:' + sollicitatieId,
      aanname: { sollicitatieId, memberId: Number(lid.id) }
    });
    if (inv.error && !inv.herhaald) return inv;
    return werving.neemAan(s, inv, key, sollicitatieId);
  });
  route('/pauzeer-activering', () => { pauzeerActivering = true; return { ok: true }; });
  route('/intrek-uitnodiging', () => werving.trekInviteIn(code,
    opslag.db.data.staffInvites[code][0].id, 'Proefwerkgever'));
  route('/beeindig', () => {
    const e = concern.employmentAlle().find(x => x.persoon === key);
    return concern.employmentBeeindig(e, new Date().toISOString().slice(0, 10));
  });
  route('/intrek', async () => {
    const staff = accounts.staffByMember(code, lid.id);
    accounts.deactivateStaff(staff.id);
    return werving.trekInVoorStaff(code, staff, 'Proefwerkgever');
  });
  app.get('/inspectie', (_req, res) => res.json({
    accountsTransactioneel: require('../../server/accounts/duurzaamheid').gesloten(),
    staff: accounts.listStaff(code), werk: concern.werkOverzicht(key)
  }));
  const srv = app.listen(0, '127.0.0.1', () => process.send({ port: srv.address().port, memberId: lid.id }));
}
main().catch(e => { console.error(e); process.exit(1); });
