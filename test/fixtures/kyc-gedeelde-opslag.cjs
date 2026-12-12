/* Twee echte processen: eigen SQLite-cache, gedeelde PostgreSQL en uploadmap.
   Alleen de interleaving wordt bestuurd. Routes, accounts, commit en wiswerk
   komen rechtstreeks uit productiecode. Geen nagemaakte databasecommit. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const web = require('../../server/web'), context = require('../../server/db/verzoekcontext');
const accounts = require('../../server/accounts');
const uploads = process.env.KYC_PROEF_UPLOADS;
const schrijf = fs.writeFileSync;
let pauzeUpload = null, pauzePlan = null;
function pauze(soort, vrij, gegevens) {
  process.send({ gebeurtenis: soort, ...gegevens });
  const wacht = new Int32Array(new SharedArrayBuffer(4)), einde = Date.now() + 20000;
  while (!fs.existsSync(vrij)) {
    if (Date.now() > einde) throw new Error('Interleaving niet vrijgegeven: ' + soort);
    Atomics.wait(wacht, 0, 0, 10);
  }
}
fs.writeFileSync = function (bestand, ...args) {
  const uit = schrijf.call(fs, bestand, ...args);
  if (pauzeUpload && path.dirname(String(bestand)) === uploads) {
    const vrij = pauzeUpload; pauzeUpload = null;
    pauze('uploadGeschreven', vrij, { naam: path.basename(String(bestand)) });
  }
  return uit;
};

(async () => {
  accounts.init();
  const { maakPg } = require('../../server/pg');
  const store = maakPg({ merge3: require('../../server/db/merge').merge3,
    kluis: require('../../server/kluis'), log: { warn() {} }, url: process.env.DATABASE_URL });
  await store.schema(); await accounts.startPostgres();
  let raw = {}, keten = Promise.resolve();
  const db = {};
  Object.defineProperty(db, 'data', { get: () => context.dataVoor(raw),
    set: v => { if (!context.zetWortel(v)) raw = v; } });
  const state = { db, getRuweData: () => raw, setRuweData: v => { raw = v; } };
  const slot = fn => { const r = keten.then(fn, fn); keten = r.catch(() => {}); return r; };
  const grens = require('../../server/db/postgres-verzoeken')({ store: 'postgres', db, state,
    motor: () => store, slot, basisKlaar: () => true });
  grens.gestart();
  const identiteitsmap = require('../../server/identiteitsmap').maakIdentiteitsmap(uploads);
  const planWissen = identiteitsmap.planWissen;
  identiteitsmap.planWissen = id => {
    const uit = planWissen(id);
    if (pauzePlan && Number(id) === pauzePlan.id) {
      const vrij = pauzePlan.vrij; pauzePlan = null;
      pauze('planGelezen', vrij, { id });
    }
    return uit;
  };
  const wiswerk = require('../../server/verificatie-wiswerk')({ accounts, identiteitsmap });
  const app = web(); app.use(grens.middleware()); app.use(web.json());
  app.post('/fixture/account', async (req, res) => {
    const u = await accounts.createUser({ email: req.body.email, password: 'geheim1234',
      realName: 'Twee processen', tier: 'rtg' });
    const scan = u.id + '-100.png', selfie = u.id + '-selfie-100.png';
    for (const naam of [scan, selfie]) schrijf(path.join(uploads, naam), 'bestaand bewijs ' + naam);
    accounts.wijzigVerificatie(u.id, { status: 'pending', docFilename: scan,
      memberState: { selfie, behouden: 'dossierinhoud' } });
    db.data.bewijs = (db.data.bewijs || []).concat([{ id: 'kyc-' + u.id }]);
    context.noteerSave();
    res.json({ id: u.id, scan, selfie });
  });
  require('../../server/routes/auth/verificatie')({ app, express: web, accounts,
    UPLOAD_DIR: uploads, fs, path, crypto: require('node:crypto'),
    auth(req, res, next) { req.session = { account: { id: Number(req.body.id) } }; next(); } });
  process.env.NODE_ENV = 'production';
  const srv = await new Promise((ja, nee) => {
    const s = app.listen(0, '127.0.0.1', () => ja(s)); s.on('error', nee);
  });
  process.on('message', async bericht => {
    try {
      let uit;
      if (bericht.wat === 'pauzeUpload') pauzeUpload = bericht.vrij;
      else if (bericht.wat === 'pauzePlan') pauzePlan = { vrij: bericht.vrij, id: bericht.id };
      else if (bericht.wat === 'herstel') uit = await wiswerk.herstel();
      else if (bericht.wat === 'synchroniseer') {
        await accounts.startPostgres(); await grens.herstelNu();
      } else if (bericht.wat === 'lees') uit = {
        user: accounts.getUserById(bericht.id), md: accounts.getMemberState(bericht.id) };
      else throw new Error('Onbekend proefcommando');
      process.send({ antwoord: bericht.vraag, uit });
    } catch (e) { process.send({ antwoord: bericht.vraag, fout: String(e.code || e.message) }); }
  });
  process.send({ gebeurtenis: 'gereed', basis: 'http://127.0.0.1:' + srv.address().port });
})().catch(e => { console.error(e); process.exitCode = 1; process.disconnect(); });
