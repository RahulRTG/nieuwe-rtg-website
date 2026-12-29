/* Accounts, deel "mirror": de PostgreSQL-spiegel (alleen met DATABASE_URL).
   SQLite blijft de synchrone lokale cache; elke wijziging wordt (gecoalesceerd)
   naar Postgres doorgeschreven, en bij het opstarten trekken we de gedeelde
   staat uit Postgres. Zonder DATABASE_URL is dit alles inert. Afgesplitst uit
   accounts.js; de SQLite-handle komt live uit ./state. */
const S = require('./state');
const duurzaamheid = require('./duurzaamheid');
const transactie = require('./transactie');

const DATABASE_URL = process.env.DATABASE_URL || process.env.PG_URL || null;
const PGMODE = !!DATABASE_URL;

let pg = null, pgKlaar = false, idBlok = null, idRefillBezig = false, externCb = null;
let startBezig = null, herstelTimer = null, herstelPoging = 0, gestopt = false;
const pgLog = { warn: (m, v) => console.warn('[pgaccounts]', m, v || '') };

function planAccountHerstel(err, bron) {
  if (!PGMODE || gestopt) return;
  pgKlaar = false;
  if (err) pgLog.warn('accountauthority ongezond' + (bron ? ' (' + bron + ')' : ''), { fout: err.message });
  if (herstelTimer || startBezig) return;
  const basis = Math.max(50, Number(process.env.PG_HERKANS_MS || 1000));
  const wacht = Math.min(30000, basis * Math.pow(2, Math.min(herstelPoging++, 5)));
  herstelTimer = setTimeout(() => {
    herstelTimer = null;
    startPostgres().catch(e => planAccountHerstel(e, 'herstart'));
  }, wacht);
  if (herstelTimer.unref) herstelTimer.unref();
}

function rawUser(id) { return S.zin('SELECT * FROM users WHERE id = ?').get(id) || null; }
function rawStaff(id) { return S.zin('SELECT * FROM supplier_staff WHERE id = ?').get(id) || null; }
function transactioneleProductie() { return duurzaamheid.gesloten(); }
const wachtrij = require('./mirror-wachtrij')({
  postgres: () => pg,
  rawUser,
  rawStaff,
  gereed: () => pgKlaar,
  magPlannen: () => PGMODE && pgKlaar && !gestopt,
  /* Een rij in een open werkkopie gaat met de requestcommit mee. Hier nog eens
     naschrijven kan een oude rij over een nieuwere, bevestigde zetten. */
  magMarkeren: () => PGMODE && !transactioneleProductie() && !transactie.database()
});

function nieuwId() {
  if (!PGMODE) return null;
  if (!idBlok || idBlok.volgende > idBlok.eind) {
    refillBlok();
    if (duurzaamheid.gesloten()) {
      const e = new Error('Geen gereserveerd PostgreSQL-id beschikbaar voor deze accountmutatie.');
      e.code = 'PG_ACCOUNTS_ID_ONZEKER'; e.status = 503; throw e;
    }
    return null;
  }
  const id = idBlok.volgende++;
  if (idBlok.eind - idBlok.volgende < 100) refillBlok(); // ruim op tijd bijvullen
  return id;
}
async function refillBlok() {
  if (idRefillBezig || !pg) return;
  idRefillBezig = true;
  try { idBlok = await pg.reserveerBlok(); }
  catch (e) { pgLog.warn('id-blok reserveren mislukt', { fout: e.message }); }
  finally { idRefillBezig = false; }
}

function authoriteitKlaar() { return !PGMODE || !!(pgKlaar && pg); }
async function commitAccountWijzigingen(client, wijzigingen) {
  if (!PGMODE || !pgKlaar || !pg || typeof pg.pasAccountWijzigingenToe !== 'function') {
    const e = new Error('De transactionele PostgreSQL-accountauthority is niet gereed.');
    e.code = 'PG_ACCOUNTS_NIET_KLAAR'; throw e;
  }
  return pg.pasAccountWijzigingenToe(client, wijzigingen);
}
// voor ./achtergrond.js
function accountPool() { return PGMODE && pgKlaar && pg ? pg.pool : null; }
const { leesVers } = transactie;
async function leesStaffVanLidVers(code, id) {
  if (!accountPool()) throw new Error('De gedeelde accountwaarheid is niet gereed.');
  try {
    const { rows } = await leesVers(() => pg.pool.query(
      'SELECT * FROM supplier_staff WHERE supplier_code=$1 AND member_id=$2 ORDER BY id', [code, id]));
    for (const r of rows) upsertLocalStaff(r);
    return rows;
  } catch (e) { planAccountHerstel(e, 'eigenaar-herlezen'); throw e; }
}

/* De gedeelde intrekkingsoutbox is een eigen onderwerp: ./mirror-intrekking.js. */
const { bewaarIntrekking, gedeeldeIntrekkingen, voltooiIntrekkingen } =
  require('./mirror-intrekking')({ PGMODE, laag: () => (pgKlaar && pg ? pg.intrekkingen : null) });

// Trek een enkele, door NOTIFY gemelde rij van een ander proces in de lokale cache.
function upsertLocalUser(r) {
  const cols = pg.USER_COLS;
  duurzaamheid.internePublicatie(() =>
    S.zin(`INSERT OR REPLACE INTO users (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
      .run(...cols.map(c => r[c] === undefined ? null : r[c])));
}
function upsertLocalStaff(r) {
  const cols = pg.STAFF_COLS;
  duurzaamheid.internePublicatie(() =>
    S.zin(`INSERT OR REPLACE INTO supplier_staff (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
      .run(...cols.map(c => r[c] === undefined ? null : r[c])));
}
async function pullEen(payload) {
  try {
    /* Onze eigen melding overslaan. Volgt dit proces zijn eigen NOTIFY, dan
       haalt het de rij op zoals die op DAT moment in Postgres staat en zet die
       met INSERT OR REPLACE over de lokale heen. Is er in de tussentijd lokaal
       nog iets aan diezelfde rij geschreven -- en dat gaatje is precies een
       Postgres-heen-en-weer breed -- dan gaat die schrijfactie verloren tot de
       volgende spoelronde. Zie server/pgaccounts.js voor de meting: op 100M
       leden reverteerde een net geuploade paspoortstand zichtbaar naar
       "unverified", waarna RTG Pay om een paspoort vroeg dat er al lag.

       Wij hebben de nieuwste stand al -- dat is waarom we de melding stuurden.
       Meldingen van een ANDERE instance blijven gewoon binnenkomen; daar is het
       hele kanaal voor. */
    if (pg && pg.vanMij && pg.vanMij(payload)) return;
    const [soort, idStr] = String(payload).split(':'); const id = Number(idStr);
    const tabel = soort === 'user' ? 'users' : soort === 'staff' ? 'supplier_staff' : null;
    if (!tabel) return;
    const { rows } = await leesVers(() => pg.pool.query('SELECT * FROM ' + tabel + ' WHERE id = $1', [id]));
    if (soort === 'user') {
      if (rows.length) upsertLocalUser(rows[0]);
      else duurzaamheid.internePublicatie(() => S.zin('DELETE FROM users WHERE id = ?').run(id));
      if (externCb) externCb();
    } else if (rows.length) upsertLocalStaff(rows[0]);
  } catch (e) {
    /* Een gemiste accountmelding kan een ingetrokken user/staff-binding lokaal
       actief laten lijken. Dat is een identity-storing, geen best-effort
       cachemisser: readiness dicht en eerst volledig opnieuw inlezen. */
    planAccountHerstel(e, 'notify-pull');
  }
}

/* Start de Postgres-spiegel: schema klaarzetten, gedeelde staat ophalen
   (Postgres wint), lokale rijen die nog niet gedeeld zijn erheen duwen (eerste
   migratie), een id-blok reserveren en live meeluisteren. */
async function startPostgresEenmaal() {
  if (!PGMODE) return false;
  gestopt = false; pgKlaar = false;
  const vorig = pg;
  const nieuw = require('../pgaccounts').maakPgAccounts({ url: DATABASE_URL, log: pgLog,
    onFout: (e, bron) => { if (pg === nieuw) planAccountHerstel(e, bron); } });
  pg = nieuw;
  if (vorig && vorig !== nieuw) { try { await vorig.sluit(); } catch (e) {} }
  await nieuw.schema();
  const { users, staff } = await leesVers(() => nieuw.pullAlles());
  if (transactioneleProductie()) {
    /* Productie kent geen lokale oorsprong. Ook lokaal achtergebleven rijen die
       in PostgreSQL bewust zijn gewist moeten verdwijnen, anders kan een koude
       node een ingetrokken identiteit opnieuw laten binnenkomen. */
    duurzaamheid.internePublicatie(() => {
      S.db.exec('BEGIN IMMEDIATE');
      try {
        S.zin('DELETE FROM supplier_staff').run();
        S.zin('DELETE FROM users').run();
        for (const r of users) upsertLocalUser(r);
        for (const r of staff) upsertLocalStaff(r);
        S.db.exec('COMMIT');
      } catch (e) { try { S.db.exec('ROLLBACK'); } catch (x) {} throw e; }
    });
  } else {
    for (const r of users) upsertLocalUser(r);   // Postgres wint
    for (const r of staff) upsertLocalStaff(r);
    /* Alleen buiten productie: eenmalige migratie van een lokale installatie. Wat
       daar nog leesbaar staat, gaat verzegeld naar PostgreSQL. */
    const { herzegel } = require('./onderhoud');
    const pgUserIds = new Set(users.map(r => Number(r.id)));
    const pgStaffIds = new Set(staff.map(r => Number(r.id)));
    for (const r of S.zin('SELECT id FROM users').all())
      if (!pgUserIds.has(Number(r.id))) { herzegel(S.db, r.id); wachtrij.markUser(r.id); }
    for (const r of S.zin('SELECT id FROM supplier_staff').all())
      if (!pgStaffIds.has(Number(r.id))) { herzegel(S.db, r.id, 'supplier_staff'); wachtrij.markStaff(r.id); }
  }
  idBlok = await nieuw.reserveerBlok();
  await nieuw.luister(pullEen);
  pgKlaar = true;
  herstelPoging = 0;
  wachtrij.plan(); // buiten productie: duw eventuele lokaal-only rijen nu weg
  console.log('[accounts] PostgreSQL-spiegel actief (gedeelde accounts over instances).');
  return true;
}
function startPostgres() {
  if (!PGMODE) return Promise.resolve(false);
  if (startBezig) return startBezig;
  startBezig = startPostgresEenmaal();
  return startBezig.finally(() => { startBezig = null; });
}
function onExternalChange(cb) { externCb = cb; }
async function flushBijAfsluiten() {
  gestopt = true;
  if (herstelTimer) clearTimeout(herstelTimer);
  herstelTimer = null;
  /* Bij het afsluiten mag een flush de rest niet tegenhouden, maar wat niet is
     weggeschreven hoort in het log te staan (STILSPOOR.json). */
  if (PGMODE && pg && pgKlaar) { try { await wachtrij.flush(); } catch (e) { console.error('[accounts] de laatste accountmutaties niet weggeschreven:', e && e.message); } }
  if (pg) { try { await pg.sluit(); } catch (e) {} }
  pgKlaar = false;
}

module.exports = {
  PGMODE, rawUser, rawStaff, nieuwId,
  markUser: wachtrij.markUser, markStaff: wachtrij.markStaff, markDelete: wachtrij.markDelete,
  authoriteitKlaar, postgresKlaar: authoriteitKlaar, commitAccountWijzigingen,
  accountPool, planAccountHerstel, leesStaffVanLidVers,
  bewaarIntrekking, gedeeldeIntrekkingen, voltooiIntrekkingen,
  startPostgres, onExternalChange, flushBijAfsluiten
};
