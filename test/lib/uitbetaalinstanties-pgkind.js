/* Een serverinstance voor test/uitbetaalinstanties.pg.test.js: echte PostgreSQL,
   echte verzoekpoort, echte Pay en opdrachtenrij. De rail is een bank in het
   ouderproces; die telt elke aanroep, ook een herhaalde.
   Argument: begin | dood-voor-rail | dood-na-rail | ronde */
'use strict';
const crypto = require('node:crypto');
const dbm = require('../../server/db'), { db } = dbm, context = require('../../server/db/verzoekcontext');
const [wat, zaak] = process.argv.slice(2);
const bank = process.env.PROEF_BANK, voor = Number(process.env.PROEF_VOORUIT_MS || 0);
const roep = async (pad, lijf) => (await fetch(bank + pad, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(lijf) })).json();
const sterf = () => process.kill(process.pid, 'SIGKILL');
const zeg = x => process.stdout.write(JSON.stringify(x) + '\n');
db.data = { suppliers: [], payBoekingen: [], betaalOpdrachten: [] };
(async () => {
  await dbm.startPostgres();
  const op = require('../../server/kern/betaalopdracht')({ d: () => db.data, save: dbm.save, crypto, nu: () => Date.now() + voor,
    inBundel: dbm.inBundel, log: { warn() {} },
    railNavragen: o => roep('/navraag', { sleutel: o.idemSleutel }),
    railInzenden: async o => { const u = await roep('/inzending', { sleutel: o.idemSleutel, centen: o.centen, pid: process.pid });
      if (wat === 'dood-na-rail') { sterf(); await new Promise(() => {}); } return u; } });
  const { pay } = require('../../server/kern/pay')({ db, save: dbm.save, bijeen: dbm.bijeen,
    economischeBoekingEenmaal: dbm.economischeBoekingEenmaal, payBoekingenVoegToe: dbm.payBoekingenVoegToe, crypto,
    betaal: { AANBIEDER: 'simulatie' }, schoon: x => String(x || ''), vrijgave: require('../../scripts/lib/proefvrijgave').proefVrijgave(),
    keyVanCodenaam: () => null, sseToCustomer() {}, betaaldienstKosten: () => 0, betaalOpdrachten: op, findSupplier: () => null });
  if (wat === 'ronde') {
    zeg({ klaar: true });
    await new Promise(k => process.stdin.once('data', k));   // alle instances tegelijk
    for (const tot = Date.now() + 12000; Date.now() < tot;) {
      await op.ronde();
      if (!db.data.betaalOpdrachten.some(o => o.status === 'GEBOEKT')) break;
      await new Promise(k => setTimeout(k, 30));
    }
    zeg({ rijen: db.data.betaalOpdrachten.map(o => ({ bron: o.bron, status: o.status, pogingen: o.pogingen, ref: o.settlementRef })),
      saldi: db.data.paySaldi, gezond: dbm.postgresSchrijfStand().writeHealthy });
    return setTimeout(() => process.exit(0), 50);
  }
  const web = require('../../server/web'), app = web();
  app.use(dbm.postgresVerzoekMiddleware()); app.use(web.json());
  app.post('/begin', (_req, res) => {
    const codes = Array.from({ length: 10 }, (_, i) => 'Z' + i);
    db.data.suppliers = codes.map(code => ({ code, name: code, settings: {}, uitbetaal: { iban: 'NL91ABNA0417164300', naam: code, bruikbaarVanaf: 1 } }));
    db.data.paySaldi = { 'extern:oplaad': -10000 }; for (const c of codes) db.data.paySaldi['partner:' + c] = 1000;
    // acht opdrachten die nog niemand aanbood: zo staat de rij erbij na een storing van de bank
    for (const c of codes.slice(2)) op.maak({ soort: 'pay-uit', centen: 1000, bron: 'partner:' + c, bestemming: 'NL91ABNA0417164300', ledgerRef: 'PB-' + c });
    dbm.save(); res.json({ ok: true });
  });
  app.post('/uit', async (_req, res) => {
    if (wat === 'dood-voor-rail') context.haakNaCommit(sterf);   // de eerste haak: boeking vast, bank nog niet gebeld
    res.json(await pay.partnerUitbetaal({ supplierCode: zaak, idem: 'proef' }));
  });
  const srv = await new Promise(k => { const s = app.listen(0, '127.0.0.1', () => k(s)); });
  const r = await fetch('http://127.0.0.1:' + srv.address().port + (wat === 'begin' ? '/begin' : '/uit'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  zeg({ status: r.status, lijf: await r.json() });
  if (wat === 'begin') return setTimeout(() => process.exit(r.status === 200 ? 0 : 1), 50);
  setTimeout(() => process.exit(3), 5000);   // had al dood moeten zijn
})().catch(e => { console.error(e.stack); process.exit(1); });
