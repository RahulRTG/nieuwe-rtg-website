/* PostgreSQL-spiegel voor de accounts (server/accounts.js).

   Waarom: accounts.js draait op een LOKAAL SQLite-bestand. Met meerdere
   app-instances heeft elke instance dan zijn eigen gebruikers, en dat is fout:
   wie zich op instance A registreert, kan niet inloggen op instance B.

   Deze module maakt PostgreSQL de gedeelde waarheid, zonder de (synchrone)
   accounts-API te hoeven omschrijven:
   - SQLite blijft de lokale, synchrone leescache (bestaande code ongewijzigd);
   - elke wijziging wordt doorgeschreven naar Postgres (write-through);
   - bij het opstarten wordt de gedeelde staat uit Postgres in de lokale cache
     getrokken, en LISTEN/NOTIFY houdt instances daarna live in de pas;
   - id's komen uit een Postgres-reeks in blokken, zodat twee instances nooit
     hetzelfde id uitdelen.

   De kolommen zijn identiek aan het SQLite-schema. Wat in de identiteitskluis hoort
   (enc_name/enc_email/enc_phone/member_state, en supplier_staff.name) komt hier
   verzegeld binnen en gaat zo weer naar buiten; dit bestand heeft er geen sleutel
   voor. Leesbaar staan er wel: codenaam, pas, gebruikersnaam, de code van de zaak,
   de functie en de datums, naast de hashes van wachtwoord, pincode, e-mail en
   telefoon. Rijen van voor december 2026 kunnen nog een leesbare personeelsnaam
   dragen, en de oudste een leesbaar ledendossier: `npm run kluisbeheer` telt ze en
   zet ze om. */

const KANAAL = 'rtg_accounts';
const BLOK = 1000;          // id's per reservering
const BLOK_START = 1000000; // reeks begint hoog, zodat losse seed-id's (1,2,3) nooit botsen

const USER_COLS = ['id', 'email_hash', 'username', 'password_hash', 'tier', 'codename',
  'enc_name', 'enc_email', 'enc_phone', 'phone_hash', 'created_at', 'verified', 'id_doc',
  'member_state', 'email_verified', 'reset_hash', 'reset_expires', 'actief', 'sessies_vanaf',
  'public_mail_hash'];
// Houd de personeelsidentiteit ook in de gedeelde waarheid. Zonder member_id
// werkte "een account voor alles" alleen op de lokale SQLite-cache en raakte de
// koppeling kwijt zodra een volgende app-instance het verzoek afhandelde.
const STAFF_COLS = ['id', 'supplier_code', 'name', 'pin_hash', 'role', 'active', 'created_at', 'func',
  'member_id', 'member_tier'];

/* KOLOMMEN DIE GEEN NULL VERDRAGEN, met de waarde die de tabel zelf zou hebben
   ingevuld. Een rij die zo'n kolom niet noemt, komt hier binnen als undefined,
   en undefined werd hieronder een EXPLICIETE null -- dat is iets anders dan de
   kolom weglaten: de default slaat niet meer aan en Postgres weigert de rij.
   Op de JSON- en sqlite-opslag valt dat niemand op, want die kennen de eis niet;
   in Postgres viel de hele spiegel om ("null value in column actief violates
   not-null constraint") en daarmee alle tien de pg-toetsen tegelijk.
   Deze waarden staan woordelijk in de DDL hieronder. Komt er een kolom bij met
   NOT NULL DEFAULT, dan hoort hij hier ook. */
const NIET_NULL = { actief: 1, sessies_vanaf: 0 };
const waarde = (row, c) => (row[c] === undefined || row[c] === null
  ? (c in NIET_NULL ? NIET_NULL[c] : null)
  : row[c]);

function maakPgAccounts({ url, log, onFout }) {
  const { Pool } = require('./pgwire');
  const pool = new Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX || 10) });
  pool.on('error', e => {
    if (log) log.warn('pgaccounts-pool', { fout: e.message });
    if (typeof onFout === 'function') onFout(e, 'pool');
  });
  const intrekkingen = require('./pgaccounts-intrekking')(pool);
  let luisterClient = null;

  const schema = require('./pgaccounts-schema')({ pool, intrekkingen, BLOK, BLOK_START });

  // Reserveer een blok id's: de reeks springt met BLOK, dus dit proces bezit
  // [v, v+BLOK-1] exclusief; een ander proces krijgt het volgende blok.
  async function reserveerBlok() {
    const { rows } = await pool.query("SELECT nextval('rtg_id_seq') AS v");
    const v = Number(rows[0].v);
    return { volgende: v, eind: v + BLOK - 1 };
  }

  async function pullAlles() {
    const u = await pool.query('SELECT * FROM users');
    const s = await pool.query('SELECT * FROM supplier_staff');
    return { users: u.rows, staff: s.rows };
  }

  function upsertSQL(tabel, cols) {
    const ph = cols.map((_, i) => '$' + (i + 1)).join(', ');
    const set = cols.filter(c => c !== 'id').map(c => `${c} = EXCLUDED.${c}`).join(', ');
    return `INSERT INTO ${tabel} (${cols.join(', ')}) VALUES (${ph})
            ON CONFLICT (id) DO UPDATE SET ${set}`;
  }
  const upUserSQL = () => upsertSQL('users', USER_COLS);
  const upStaffSQL = () => upsertSQL('supplier_staff', STAFF_COLS);

  /* WIE HET BERICHT STUURDE. Elk proces zet zijn eigen kenmerk achter de melding,
     zodat het zijn EIGEN melding kan overslaan.

     Zonder dit trok een instance zijn eigen schrijfactie terug. De volgorde:
     de spiegel leest de lokale rij, duwt hem naar Postgres en stuurt een NOTIFY;
     valt er in dat gaatje een tweede lokale schrijfactie op dezelfde rij, dan
     komt de eigen melding daarna binnen, haalt de OUDE rij uit Postgres en zet
     die met INSERT OR REPLACE over de nieuwe heen.

     Dat is geen theorie. Met 100 miljoen leden in de gids is het in acht
     pogingen een keer gereproduceerd: een lid uploadt zijn paspoort, de stand
     gaat naar "pending", en een tel later leest hij "unverified" -- waarna RTG
     Pay hem netjes 403 geeft met "we hebben je paspoort nodig", voor een
     paspoort dat hij net heeft laten zien. De volgende spoelronde zette het
     weer goed, dus in de database is niets kapot; het is een venster waarin het
     systeem zijn eigen schrijfactie niet ziet. Elke kolom van een lid kan erin
     vallen -- de pas, de e-mailbevestiging, de codenaam.

     Een instance moet zijn eigen melding niet volgen: hij HEEFT de nieuwste
     stand al, dat is precies waarom hij hem stuurde. Meldingen van een andere
     instance blijven gewoon werken; daar is de melding voor. */
  const BRON = require('crypto').randomBytes(6).toString('hex');

  /* Ook het oude spiegelpad moet wijziging en melding samen committen. Twee
     losse pool.query-aanroepen lieten een crashvenster: PostgreSQL had de
     nieuwe sessiegrens al, maar andere workers kregen nooit de NOTIFY. Deze
     ene SQL-opdracht commit beide of geen van beide, ook als het proces het
     antwoord niet meer ontvangt. De requestparticipant heeft zijn eigen
     transactionele commitpad in pgaccounts-commit.js. */
  async function schrijfEnMeld(sql, waarden, soort, id) {
    const n = waarden.length;
    await pool.query(`WITH wijziging AS (${sql})
      SELECT pg_notify($${n + 1}, $${n + 2})`,
    [...waarden, KANAAL, soort + ':' + id + ':' + BRON]);
  }
  async function upsertUser(row) {
    await schrijfEnMeld(upUserSQL(), USER_COLS.map(c => waarde(row, c)), 'user', row.id);
  }
  async function upsertStaff(row) {
    await schrijfEnMeld(upStaffSQL(), STAFF_COLS.map(c => row[c] === undefined ? null : row[c]), 'staff', row.id);
  }
  async function deleteUser(id) {
    await schrijfEnMeld('DELETE FROM users WHERE id = $1', [id], 'user', id);
  }

  const pasAccountWijzigingenToe = require('./pgaccounts-commit')({
    kanaal: KANAAL, bron: BRON, userCols: USER_COLS, staffCols: STAFF_COLS, waarde
  });
  // voor de spiegel: is deze melding van onszelf?
  const vanMij = payload => String(payload || '').split(':')[2] === BRON;

  async function luister(onWijziging) {
    luisterClient = await pool.connect();
    luisterClient.on('notification', (msg) => onWijziging(msg.payload));
    luisterClient.on('error', (e) => {
      if (log) log.warn('pgaccounts-listen', { fout: e.message });
      if (typeof onFout === 'function') onFout(e, 'listen');
    });
    await luisterClient.query('LISTEN ' + KANAAL);
  }

  async function sluit() {
    try { if (luisterClient) luisterClient.release(); } catch (e) {}
    try { await pool.end(); } catch (e) {}
  }

  return { schema, reserveerBlok, pullAlles, upsertUser, upsertStaff, deleteUser,
    pasAccountWijzigingenToe, luister, sluit, pool, intrekkingen, vanMij, BRON,
    USER_COLS, STAFF_COLS };
}

module.exports = { maakPgAccounts };
