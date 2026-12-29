/* Alleen een testproces: de maandgift achter een ECHTE pasafwikkeling op echte
   PostgreSQL. Echt zijn: de abonnementsdienst, RTG Pay, de giftlaag, de haak en
   de requestcommit. Synthetisch zijn: de kaartprovider en de afdracht van 30%.
   De vaste accountkeuze is geen authproef. */
'use strict';
const crypto = require('node:crypto');
const opslag = require('../../server/db'), accounts = require('../../server/accounts');
const web = require('../../server/web');
const haak = require('../../server/kern/maandgift-haak');

async function main() {
  opslag.load(); accounts.init();
  await opslag.startPostgres(); await accounts.startPostgres();
  const email = 'pg-maandgift@fixture.test';
  if (!accounts.findByLogin(email)) await accounts.achtergrondWerk(() => {
    const u = accounts.createUserSync({ email, realName: 'PG maandgiftproef',
      password: 'alleen-synthetische-proef-123', tier: 'guest' });
    accounts.saveMemberState(u.id, { invoices: [] });
  });
  const accountId = accounts.findByLogin(email).id;
  const ik = () => accounts.getUserById(accountId).codename;
  const { db, save, bijeen, bewerkCollectie } = opslag;
  const berichten = [], bijgeladen = { keren: 0 };
  /* In productie geldt de ECHTE vrijgavepoort, en die staat dicht tot
     geld.intern_saldo is vrijgegeven. De open proefpoort bestaat alleen buiten
     productie; de databaselaag is in beide standen dezelfde. */
  const vrijgave = process.env.NODE_ENV === 'production' ? undefined
    : require('../../scripts/lib/proefvrijgave').proefVrijgave();
  const kern = { meldLid: (sleutel, note) => berichten.push({ sleutel, note }) };

  const { pay } = require('../../server/kern/pay')({ db, save, bijeen, bewerkCollectie, crypto, vrijgave,
    economischeBoekingEenmaal: opslag.economischeBoekingEenmaal, payBoekingenVoegToe: opslag.payBoekingenVoegToe,
    accounts, keyVanCodenaam: c => (c === ik() ? 'user-' + accountId : null), sseToCustomer() {},
    schoon: (x, n) => String(x == null ? '' : x).slice(0, n || 200), betaaldienstKosten: () => 0,
    betaal: {},
    betaalOpdrachten: { registreerTeruggang() {}, maak: () => ({ id: 'proef' }), dienIn: async () => ({}) } });
  /* Een bank die een tekort WEL zou dekken, precies zoals in het echt: laadt de
     maandgift bij, dan lukt dat hier, en ziet de toets het. */
  pay.koppelBank(async ({ codenaam, centen }) => { bijgeladen.keren++;
    return pay.boekAsync({ van: 'extern:bank', naar: pay.rekLid(codenaam), centen, soort: 'oplaad', oms: 'Bankdekking proef' }); });
  /* De boeking kost echte tijd, zoals met de geldmotor over het netwerk. Wie er
     niet op wacht, is dan te laat voor de requestcommit. */
  const trageGift = { ...pay, partnerIn: async o => { await new Promise(k => setTimeout(k, 80)); return pay.partnerIn(o); } };

  const f = require('../abonnementen-keten-fixture.cjs').keten({ db, accounts, bewerkCollectie, save,
    naBetaling: ctx => kern.pasAfgewikkeld(ctx) });
  kern.aanmeldingen = { automatisch: f.service, contracten: {
    rij: () => db.data.contracten || [], vind: id => (db.data.contracten || []).find(c => c.id === id) } };
  Object.assign(kern, require('../../server/kern/rtfos')({ db, save, bewerkCollectie, crypto,
    boardroomWie: () => null, magBoardroom: () => false, pay: trageGift,
    lopendePas: haak.lopendePas(kern), volgendePas: haak.volgendePas(kern) }));
  kern.pasAfgewikkeld = haak.maakPasAfgewikkeld(kern, { accounts, log: console });

  const app = web(); app.use(opslag.postgresVerzoekMiddleware()); app.use(web.json());
  const route = (pad, werk) => app.post('/' + pad, async (req, res) => {
    try {
      const uit = await werk(req.body || {});
      res.status(uit && Number.isInteger(uit.status) ? uit.status : 200).json(uit === undefined ? { ok: true } : uit);
    } catch (e) { res.status(503).json({ error: String(e.stack || e) }); }
  });
  for (const actie of ['aanbod', 'teken', 'betaal', 'herstel']) route(actie, b => f.service[actie](accountId, b));
  route('provider/bevestig', () => { f.bevestig(); });
  route('klok', b => { f.stand.at = b.at; });
  route('ronde', () => f.service.ronde());
  route('gift/open', () => {
    if (!(db.data.rtfos && (db.data.rtfos.steden || []).length)) {
      kern.rtfos.gift.stand();
      db.data.rtfos = db.data.rtfos || {};
      (db.data.rtfos.steden = db.data.rtfos.steden || []).push({ id: 'S1', naam: 'Haarlem', status: 'actief' });
    }
    return kern.rtfos.gift.standZet({ stand: 'open', ontvanger: { soort: 'wallet', code: 'RTF01' },
      vormen: ['eenmalig'], anbi: 'onbekend' }, 'eigenaar');
  });
  route('gift/zet', b => kern.rtfos.gift.maand.zet(ik(), b, { accountId }));
  // Startsaldo: een gewone boeking in het echte grootboek, zonder kaart.
  route('saldo', b => pay.boekAsync({ van: 'extern:oplaad', naar: pay.rekLid(ik()), centen: b.centen,
    soort: 'oplaad', oms: 'Startsaldo proef' }));
  app.get('/inspectie', (_req, res) => res.json({ berichten, bijgeladen: bijgeladen.keren, codenaam: ik(),
    lid: pay.rekLid(ik()), rtf: pay.rekPartner('RTF01') }));
  const srv = app.listen(0, '127.0.0.1', () => process.send({ port: srv.address().port, accountId }));
}
main().catch(e => { console.error(e); process.exit(1); });
