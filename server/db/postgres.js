/* Opslag, deel "postgres": de write-behind koppeling met PostgreSQL: flush-pacing,
   het opstarten (gidsen, tx-grootboek, gedeelde data, LISTEN/NOTIFY met een poll
   als vangnet) en de gezondheidschecks. */
const kluis = require('../kluis');
const state = require('./state');
const { merge3 } = require('./merge');
const opslag = require('./opslag');
const gidsen = require('./gidsen');
const tx = require('./tx');
const db = state.db;
const { STORE, DATABASE_URL, schrijfLokaleSnapshotStil } = opslag;

let pg = null, pgKlaar = false, pgBasisKlaar = false, pgOpstart = false;
let pgStart = null, pgGeneratie = -1;
let pgVuil = false, pgFlushBezig = false, pgFlushTimer = null, pgPoll = null, pgVeilig = null;
const metOpslagSlot = require('./opslag-slot')();
const pgLog = { warn: (m, v) => console.warn('[pg]', m, v || '') };
const grafsteen = require('./grafsteen');
const verzoeken = require('./postgres-verzoeken')({
  store: STORE, db, state, motor: () => pg, slot: metOpslagSlot,
  topUp: () => tx.vensterTopUp(pgLog), extern: () => state.getExternCb(), basisKlaar: () => pgKlaar
});

/* Snelle geldstrook; selectie/reden staan bij VOORRANG in pg/sync.js. */
let snelVuil = false, snelBezig = false, snelTimer = null;
function planSnel() {
  snelVuil = true;
  if (snelTimer || !pgKlaar) return;
  snelTimer = setTimeout(snelNu, Number(process.env.PG_SNEL_MS || 60));
  if (snelTimer.unref) snelTimer.unref();
}
let snelBelofte = null;
async function snelNu() {
  snelTimer = null;
  if (!pg || !pgKlaar || snelBezig || !db.writable || !snelVuil || !pg.flushVoorrang) return;
  snelVuil = false; snelBezig = true;
  snelBelofte = metOpslagSlot(() => pg.flushVoorrang(state.getRuweData()));
  try { await snelBelofte; }
  catch (e) { snelVuil = true; verzoeken.ongezond(e, 'voorrang-flush'); console.warn('[pg] voorrang-flush mislukt:', e.message); }
  finally { snelBezig = false; snelBelofte = null; if (snelVuil && pgKlaar) planSnel(); }
}
/* Wacht tot de voorrangsstrook leeg is; buiten PostgreSQL een no-op. */
async function flushVoorrangDirect() {
  if (STORE !== 'postgres' || !pg || !pgKlaar || !db.writable || !pg.flushVoorrang) return;
  while (snelBezig) await (snelBelofte || new Promise(r => setTimeout(r, 5)));
  if (snelVuil) {
    if (snelTimer) { clearTimeout(snelTimer); snelTimer = null; }
    await snelNu();
  }
}

function planFlush() {
  pgVuil = true;
  planSnel();               // de geld-sleutels gaan meteen, los van de grote ronde
  if (pgFlushTimer || !pgKlaar) return;
  pgFlushTimer = setTimeout(flushNu, Number(process.env.PG_FLUSH_MS || 150));
  if (pgFlushTimer.unref) pgFlushTimer.unref();
}
/* save() buiten een request (timer/achtergrondtaak) krijgt geen vals antwoord:
   de verkeerspoort sluit meteen en deze mutatie landt via herstel atomair. Vóór
   de PG-start blijft de bestaande startflush gelden. */
function planSave() { if (!verzoeken.achtergrondSave()) planFlush(); }

// De lokale snapshot is met Postgres alleen een warme-start-cache: Postgres is
// de duurzame waarheid en wint bij het opstarten. Hem bij elke flush (elke
// ~150 ms) volledig serialiseren (bij een grote kast honderden MB's) blokkeert
// de event-loop seconden lang. Daarom ten hoogste eens per PG_SNAP_MS (5 min):
// een verse-genoeg cache, en de stringify-stall van het hele db.data raakt de
// p99 dan hooguit een paar keer per uur in plaats van elke halve minuut.
// (Bij het afsluiten schrijft flushBijAfsluiten sowieso nog een verse snapshot.)
let laatsteLokaleSnap = 0;
const PG_SNAP_MS = Number(process.env.PG_SNAP_MS || 300000);

/* Flush en LISTEN delen dezelfde snapshotrem. Alleen toegepaste wijzigingen
   vragen een snapshot; de volledige serialisatie mag niet elk verzoek blokkeren. */
function snapshotAlsHetMag() {
  if (Date.now() - laatsteLokaleSnap < PG_SNAP_MS) return false;
  laatsteLokaleSnap = Date.now();
  schrijfLokaleSnapshotStil();
  return true;
}
async function flushNu() {
  pgFlushTimer = null;
  if (!pg || !pgKlaar || pgFlushBezig || !db.writable || !pgVuil) return;
  pgVuil = false; pgFlushBezig = true;
  try {
    await metOpslagSlot(() => pg.flush(state.getRuweData()));
    // grote collecties die door de flush-pacing zijn uitgesteld: vuil blijven,
    // zodat de her-geplande flush ze na de pauze alsnog wegschrijft
    if (pg.heeftUitgesteld && pg.heeftUitgesteld()) pgVuil = true;
    snapshotAlsHetMag();
  }
  catch (e) { pgVuil = true; verzoeken.ongezond(e, 'flush'); console.warn('[pg] flush mislukt:', e.message); }
  finally { pgFlushBezig = false; if (pgVuil && pgKlaar) planFlush(); }
}

/* Eén start per laadgeneratie: schema, gedeelde data, ledger-topup, migraties,
   LISTEN/poll. Oud startwerk kan geen nieuwe bron vrijgeven. */
function startPostgres(voorGereed) {
  if (STORE !== 'postgres') return Promise.resolve(false);
  if (pgStart && pgGeneratie === tx.ledgerStartGeneratie() && (pgOpstart || tx.ledgerStartKlaar())) return pgStart;
  tx.resetLedgerStart(); pgGeneratie = tx.ledgerStartGeneratie();
  const taak = voerStartPostgres(voorGereed, pgGeneratie)
    .catch(e => { if (pgStart === taak) pgStart = null; throw e; });
  pgStart = taak;
  return taak;
}
async function voerStartPostgres(voorGereed, generatie) {
  pgKlaar = false; pgBasisKlaar = false; pgOpstart = true;
  for (const t of [pgPoll, pgVeilig, pgFlushTimer, snelTimer]) if (t) clearTimeout(t);
  pgPoll = pgVeilig = pgFlushTimer = snelTimer = null;
  const vorigePg = pg;
  const opstartPg = require('../pg').maakPg({ merge3, kluis, log: pgLog, url: DATABASE_URL,
    onFout: (e, bron) => { if (pg === opstartPg) verzoeken.ongezond(e, bron); } });
  const controleer = () => tx.controleerLedgerStart(generatie);
  const haalNieuw = () => { controleer(); return opstartPg.haalNieuwer(state.getRuweData(), state.getExternCb()); };
  pg = opstartPg;
  try {
    if (vorigePg) await vorigePg.sluit();
    controleer(); await opstartPg.schema(); controleer();
    await gidsen.init(opstartPg.pool, pgLog); controleer();
    await tx.initLedger(opstartPg.pool, pgLog); controleer();
    const pgData = await opstartPg.laadAlles(); controleer();
    if (pgData) {
      /* Postgres wint; seeded defaults vullen alleen nog ontbrekende collecties
         op een verse database aan terwijl een tweede schrijver aan het vullen is. */
      state.setRuweData(grafsteen.samenvoegen(state.getRuweData(), pgData, pgLog).dbData);
      if (state.getRuweData().__schema == null) state.getRuweData().__schema = 1;
      schrijfLokaleSnapshotStil();
      const ext = state.getExternCb(); if (ext) ext();
    } else if (db.writable) {
      opslag.leesLokaleSnapshot({ streng: true }); // sleutel kwijt? dan niet zaaien
      await opstartPg.flush(state.getRuweData(), true);
    }
    controleer(); await tx.vensterTopUp(pgLog); controleer();
    pgBasisKlaar = true;
    /* Migraties schrijven transactioneel; verkeer blijft nog dicht. */
    if (typeof voorGereed === 'function') await voorGereed();
    controleer();
    // Synchrone opstarthelpers kunnen collectiecommits hebben ingepland.
    // Laat die bestaande commitrij uitlopen zolang de migratiepoort open is.
    await metOpslagSlot(() => undefined); controleer();
    await opstartPg.luister(() => {
      metOpslagSlot(haalNieuw)
        .then(aantal => { controleer(); if (aantal) snapshotAlsHetMag(); })
        .catch(e => { if (pg === opstartPg) verzoeken.ongezond(e, 'listen-sync'); });
    });
    controleer();
    pgKlaar = true; pgOpstart = false; verzoeken.gestart();
    pgPoll = setInterval(() => metOpslagSlot(haalNieuw)
      .catch(e => { if (pg === opstartPg) verzoeken.ongezond(e, 'poll'); }), Number(process.env.RTG_POLL_MS || 2000));
    if (pgPoll.unref) pgPoll.unref();
    pgVeilig = setInterval(() => { if (pgVuil) flushNu(); }, 1000);
    if (pgVeilig.unref) pgVeilig.unref();
    if (pgVuil) planFlush();
    console.log('[db] PostgreSQL-opslag actief, rol:', db.writable ? 'schrijver' : 'lezer');
    return true;
  } catch (e) {
    if (pg === opstartPg) {
      pgKlaar = false; pgBasisKlaar = false; pgOpstart = false; pg = null;
      if (generatie === tx.ledgerStartGeneratie()) tx.resetLedgerStart();
    }
    try { await opstartPg.sluit(); } catch (x) {}
    throw e;
  }
}
// De pg-only laatste flush bij het afsluiten (de snapshot doet index erbovenop).
async function flushBijAfsluiten() {
  if (STORE !== 'postgres' || !pg || !db.writable) return;
  /* EERST DE GELD-SLEUTELS. De gewone flush slaat de voorrang-sleutels over
     (die rijden hun eigen strook), dus zonder deze regel zou een afsluiting ze
     juist NIET wegschrijven -- precies de bug die deze strook moest oplossen.
     Vooraan: het grace-venster kan afkappen. Falen staat in het log. */
  try { if (pg.flushVoorrang) await metOpslagSlot(() => pg.flushVoorrang(state.getRuweData())); } catch (e) { console.error('[pg] afsluit-voorrang:', e.message); }
  try { await metOpslagSlot(() => pg.flush(state.getRuweData(), true)); } catch (e) { console.error('[pg] afsluit-flush:', e.message); } // force: ook wat door pacing wachtte
}

// Ping de database voor de gezondheidscheck; geeft de antwoordtijd in ms.
async function pgPing() {
  if (STORE !== 'postgres' || !pg) throw new Error('PostgreSQL is niet actief.');
  const t = Date.now();
  try { await pg.pool.query('SELECT 1'); }
  catch (e) { verzoeken.ongezond(e, 'ping'); throw e; }
  return Date.now() - t;
}
// Pool-verzadiging (alleen in Postgres-modus) voor de health/ready-checks.
function pgPoolStatus() { return (pg && pg.poolStatus) ? pg.poolStatus() : null; }
function klaar() { return pgKlaar && tx.ledgerStartKlaar() && verzoeken.klaar(); }
const { bewerkCollectiePostgres, economischeBoekingPostgres, verversPostgres } = require('./postgres-poorten')({
  store: STORE, db, motor: () => pg,
  klaar: () => pgBasisKlaar && tx.ledgerStartKlaar() && (pgOpstart || (pgKlaar && verzoeken.klaar())), slot: metOpslagSlot,
  onFout: verzoeken.ongezond
});

module.exports = { planFlush, planSave, flushVoorrangDirect, bewerkCollectiePostgres, economischeBoekingPostgres, verversPostgres,
  startPostgres, flushBijAfsluiten, pgPing, pgPoolStatus, klaar,
  verzoekMiddleware: verzoeken.middleware, schrijfStand: verzoeken.stand, herstelNu: verzoeken.herstelNu };
