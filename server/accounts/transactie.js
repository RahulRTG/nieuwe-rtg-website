/* De request-lokale werkkopie van users en supplier_staff, als deelnemer aan
   de PostgreSQL-requestcommit (protocol: ../db/deelnemers.js).

   SQLite is hier nadrukkelijk GEEN waarheid. Een productieverzoek schrijft op
   een aparte verbinding binnen een nog niet gecommitte SQLite-transactie. De
   globale verbinding blijft daardoor de laatst bevestigde cache en andere
   verzoeken kunnen nooit half werk lezen. Aan het einde levert deze module de
   exacte geraakte rijen plus hun basis aan de PostgreSQL-requesttransactie.
   Alleen als DIE commit slaagt, committen we ook de lokale cache.

   Eén proces laat maximaal één accountwerkkopie tegelijk schrijven. SQLite kan
   een tweede synchrone schrijver anders laten wachten terwijl de eerste op een
   asynchrone PostgreSQL-commit wacht: de event-loop zou zichzelf dan blokkeren.
   De tweede schrijver krijgt daarom direct een herhaalbare 503. Lezers blijven
   door WAL gewoon op de laatst bevestigde cache werken.

   EN DE GLOBALE VERBINDING WACHT NIET MEER. Zolang een werkkopie het
   schrijfslot houdt staat busy_timeout op S.db op 0: een schrijver die er
   toch langs S.db bij wil (een ander verzoek, een timer) krijgt meteen
   SQLITE_BUSY in plaats van tot vijf seconden de event loop vast te zetten --
   de loop die de PostgreSQL-commit moet afmaken die het slot vrijgeeft.
   Wie mag wachten (de NOTIFY-pull, de volledige herbouw) wacht asynchroon met
   wachtVrij() en kijkt daarna naar de generatie. */
'use strict';

const { DatabaseSync } = require('node:sqlite');
const verzoekcontext = require('../db/verzoekcontext');
const S = require('./state');

let actief = null;
let generatieTeller = 0;
let wachters = [];
const LEVENSDUUR_MS = 30000;
const BUSY_MS = 5000; // dezelfde waarde als ../lib/sqlite-gelijktijdigheid.js

const fout = (code, tekst, status = 503) =>
  Object.assign(new Error(tekst), { code, status });
const { q, maakVolgers, wijzigingenVan } = require('./transactie-volgers')(fout);

function herstelCache(e, bron) {
  try { require('./mirror').planAccountHerstel(e, bron); } catch (x) {}
}

function ruim(tx, commit) {
  if (!tx || tx.afgerond) return;
  tx.afgerond = true;
  if (tx.timer) clearTimeout(tx.timer);
  let rolFout = null;
  try { tx.db.exec(commit ? 'COMMIT' : 'ROLLBACK'); } catch (e) {
    /* PostgreSQL kan al gecommit zijn. Een cache-publicatiefout mag dan nooit
       een 503 over een geslaagde autoritatieve commit veroorzaken -- maar de
       eigen NOTIFY wordt overgeslagen (mirror.js, vanMij), dus zonder expliciete
       herbouw bleef de cache tot een herstart achter. PostgreSQL is de waarheid:
       de accountauthority gaat dicht tot de volledige pull hem opnieuw vult. */
    if (commit) { console.error('[accounts] lokale cachepublicatie na PostgreSQL-commit mislukt:', e.message);
      herstelCache(e, 'lokale-publicatie'); }
    else rolFout = e;
  }
  try { tx.db.close(); } catch (e) {}
  if (actief === tx) {
    actief = null;
    if (commit) generatieTeller++;
    try { S.db && S.db.exec('PRAGMA busy_timeout=' + BUSY_MS); } catch (e) {}
    const klaar = wachters; wachters = [];
    for (const w of klaar) setImmediate(w);
  }
  if (rolFout) throw rolFout;
}

/* Voor wie niet mag schrijven terwijl een werkkopie open staat. */
function bezet() { return !!actief; }
function bezetDoorAnder() {
  return !!actief && actief.ctx !== verzoekcontext.huidige();
}
function generatie() { return generatieTeller; }
/* Lezen uit PostgreSQL om daarna de lokale cache bij te werken (de NOTIFY-pull,
   de volledige herbouw). Wacht tot er geen werkkopie open staat, leest, en leest
   OPNIEUW als er ondertussen een eigen commit is gepubliceerd -- anders zet de
   aanroeper een oudere rij over een zojuist gepubliceerde heen. Na de laatste
   await is er geen werkkopie open, dus de synchrone schrijfstap erna wacht niet.

   BEGRENSD, en dat was hij niet. Een reeks werkkopieen zonder pauze (of een
   commit tijdens elke lezing) hield deze lus eindeloos aan de gang, met elke
   wachtende NOTIFY-pull erbij in het geheugen. Na de grens faalt hij hardop;
   beide aanroepers (accounts/mirror.js) vallen dan in planAccountHerstel:
   readiness dicht en alles opnieuw inlezen -- dezelfde weg als elke andere
   gemiste accountmelding, en nooit een oude rij over een nieuwe heen. */
const LEES_POGINGEN = 25;
const LEES_WACHT_MAX = 1000;
async function leesVers(lees) {
  for (let poging = 0; poging < LEES_POGINGEN; poging++) {
    for (let w = 0; actief && w < LEES_WACHT_MAX; w++) await wachtVrij();
    if (actief) break;
    const g = generatieTeller;
    const uit = await lees();
    if (!actief && generatieTeller === g) return uit;
  }
  throw fout('PG_ACCOUNTS_LEES_ONRUSTIG', 'De accountstand bleef veranderen tijdens het inlezen; ' +
    'de cache wordt volledig opnieuw opgebouwd.');
}
function wachtVrij() {
  return actief ? new Promise(r => wachters.push(r)) : Promise.resolve();
}
/* `vrij` zegt wanneer het weer kan: daar wacht een tweede kans op (../db/herkans.js). */
const bezetFout = tekst => Object.assign(fout('PG_ACCOUNTS_BEZET', tekst + '; probeer opnieuw.'), { vrij: wachtVrij });
/* Een schrijver op S.db binnen een ANDER verzoek: faal nu, hard en
   herhaalbaar. hardeFout houdt ook een oude catch-en-2xx dicht. */
function eisVrij(onderdeel) {
  if (!bezetDoorAnder()) return;
  const e = bezetFout('Een accountmutatie wordt nog duurzaam bevestigd (' + String(onderdeel || 'accounts').slice(0, 60) + ')');
  const ctx = verzoekcontext.huidige();
  if (ctx) ctx.hardeFout = e;
  throw e;
}

function begin() {
  const ctx = verzoekcontext.huidige();
  if (!ctx || !ctx.open) throw fout('PG_ACCOUNTS_GEEN_REQUEST',
    'Een productie-accountmutatie moet binnen de PostgreSQL-requestgrens vallen.');
  if (actief && actief.ctx === ctx) return actief;
  if (actief) throw bezetFout('Een andere accountmutatie wordt nog duurzaam bevestigd');
  const mirror = require('./mirror');
  if (!mirror.authoriteitKlaar()) throw fout('PG_ACCOUNTS_NIET_KLAAR',
    'De gedeelde PostgreSQL-accountwaarheid is nog niet gereed.');
  if (!S.DB_FILE) throw fout('PG_ACCOUNTS_CACHEPAD',
    'De request-lokale accountcache heeft geen databasepad.');
  if (typeof verzoekcontext.registreerDeelnemer !== 'function')
    throw fout('PG_ACCOUNTS_DEELNEMER_ONTBREEKT',
      'De accountlaag is nog niet verbonden met de PostgreSQL-requesttransactie.');

  const db = new DatabaseSync(S.DB_FILE);
  let tx;
  try {
    // secure_delete: per verbinding, dus ook hier (zie ./index.js)
    db.exec('PRAGMA busy_timeout=0; PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
    tx = { ctx, db, afgerond: false, toegepast: false, lezingen: new Map(),
      volgers: [maakVolgers(db, 'users', 'rtg_users'),
        maakVolgers(db, 'supplier_staff', 'rtg_staff')] };
    actief = tx;
    try { S.db.exec('PRAGMA busy_timeout=0'); } catch (e) {}
    /* Een antwoord dat nooit eindigt mag het schrijfslot niet eeuwig houden.
       Loopt de commit al ('toepassen'), dan maakt die hem af. */
    tx.timer = setTimeout(() => {
      if (tx.afgerond || (tx.deelnemer && tx.deelnemer.fase === 'toepassen')) return;
      ctx.hardeFout = fout('PG_ACCOUNTS_TE_LANG', 'De accountmutatie bleef te lang onbevestigd.');
      if (tx.deelnemer) tx.deelnemer.fase = 'geannuleerd';
      try { ruim(tx, false); } catch (e) {}
    }, LEVENSDUUR_MS);
    if (tx.timer.unref) tx.timer.unref();
    const deelnemer = {
      naam: 'accounts',
      heeftWerk: () => !tx.afgerond && (tx.lezingen.size > 0 || tx.volgers.some(v =>
        tx.db.prepare(`SELECT 1 AS ja FROM ${q(v.prefix + '_geraakt')} LIMIT 1`).get())),
      pasToe: async client => {
        const lijst = tx.volgers.flatMap(v => wijzigingenVan(tx, v));
        for (const lezing of tx.lezingen.values()) {
          if (!lijst.some(w => w.tabel === lezing.tabel && w.id === lezing.id)) lijst.push(lezing);
        }
        if (!lijst.length) return { geschreven: 0 };
        const uit = await mirror.commitAccountWijzigingen(client, lijst);
        tx.toegepast = true;
        return uit;
      },
      publiceer: () => ruim(tx, true),
      annuleer: () => ruim(tx, false),
      onzeker: () => herstelCache(fout('PG_ACCOUNTS_COMMIT_ONZEKER',
        'De uitkomst van de accountcommit is onbekend.'), 'commit-onzeker')
    };
    tx.deelnemer = deelnemer;
    if (!verzoekcontext.registreerDeelnemer('accounts', deelnemer)) {
      ruim(tx, false);
      throw fout('PG_ACCOUNTS_DEELNEMER_DUPLICAAT',
        'De accountdeelnemer kon niet aan dit verzoek worden gebonden.');
    }
    return tx;
  } catch (e) {
    if (tx && !tx.afgerond) { try { ruim(tx, false); } catch (x) {} }
    else { try { db.close(); } catch (x) {} }
    throw e;
  }
}

// Bind a read-only outcome to the same authority as a mutation. A repeated
// acceptance must not return a stale receipt merely because it writes nothing.
function bindUserLezing(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw fout('PG_ACCOUNTS_ID', 'Ongeldig account-id.');
  const tx = begin();
  if (!tx.lezingen.has(id)) {
    const basis = tx.db.prepare('SELECT * FROM users WHERE id=?').get(id) || null;
    tx.lezingen.set(id, { tabel: 'users', id, basis, na: basis, alleenLezen: true });
  }
}

function database() {
  const ctx = verzoekcontext.huidige();
  return actief && actief.ctx === ctx && !actief.afgerond ? actief.db : null;
}

function resetVoorToets() {
  if (actief) { try { ruim(actief, false); } catch (e) {} }
  actief = null;
  const klaar = wachters; wachters = [];
  for (const w of klaar) w();
}

module.exports = { begin, bindUserLezing, database, resetVoorToets, bezet, bezetDoorAnder, eisVrij,
  wachtVrij, generatie, leesVers, fout };
