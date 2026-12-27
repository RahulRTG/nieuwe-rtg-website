/* HERSLEUTELEN, DEEL "RIJEN": de verzegelde kolommen in SQLite en PostgreSQL.

   Een tabel gaat brok voor brok, elk brok in een eigen korte transactie. Er is
   geen boekhouding van hoe ver het is: elke waarde zegt zelf onder welke sleutel
   ze ligt, dus stoppen mag op elk moment en opnieuw beginnen slaat over wat klaar is.

   DE OUDE WAARDE STAAT IN DE UPDATE. Lezen en verzegelen gebeurt buiten de
   transactie, zodat de database niet op het rekenen wacht. Schreef een vergeten
   app intussen iets anders, dan raakt de UPDATE niets en blijft haar waarde staan;
   die ligt al onder de huidige sleutel. */
'use strict';
const kluis = require('../../server/kluis');
const { TABELLEN, CONTACT } = require('./opslagsleutel-lijst');

const telling = plek => ({ plek, huidig: 0, oud: 0, onversleuteld: 0, onleesbaar: 0, herzegeld: 0, gemist: 0, wacht: 0, stuk: [], vreemd: [] });
const teDoen = tel => tel.oud + tel.onversleuteld;

/* Een opgeslagen tekst: tel haar stand, en geef de nieuwe waarde als die er moet
   komen. Een waarde die niet opengaat blijft zoals ze is. `binnen` is er als er in
   de inhoud nog een bekend zegel kan zitten; het geeft de nieuwe inhoud, of niets.

   Bij het tellen kijkt dit ook naar zegels binnenin die `binnen` niet kent. Zo'n
   veld wordt niet overgezet, dus als het alleen met een oude sleutel opengaat, mag
   die sleutel niet weg. */
function tekst(tel, wie, waarde, hersleutel, binnen) {
  const stand = kluis.zegelstand(waarde);
  tel[stand]++;
  if (stand === 'onleesbaar') { tel.stuk.push(wie); return null; }
  const inhoud = kluis.ontsleutel(waarde), { anders = null, oud = 0 } = binnen ? binnen(inhoud) : {};
  if (hersleutel) return anders || stand !== 'huidig' ? kluis.versleutel(anders || inhoud) : null;
  if (oudBinnen(inhoud) > oud) tel.vreemd.push(wie);
  return null;
}
// Zonder naar aanhalingstekens te kijken: in JSON binnen JSON staat er een schuine streep voor.
const oudBinnen = inhoud => (inhoud.match(/RTGENC1:[A-Za-z0-9+/=]{40,}/g) || []).filter(z => kluis.zegelstand(z) === 'oud').length;

/* Het contact van een hulpvraag is binnen de collectie rtfos nog eens verzegeld.
   `pak` vindt die collectie in de ontlede inhoud. */
const hulpvragen = (tel, hersleutel, pak = x => x) => inhoud => {
  const data = JSON.parse(inhoud), root = pak(data), voor = tel.oud;
  let anders = false;
  for (const c of (root && Array.isArray(root.casussen) ? root.casussen : [])) {
    if (!c || typeof c.contact !== 'string' || !c.contact) continue;
    const nieuw = tekst(tel, 'hulpvraag ' + c.id, c.contact, hersleutel);
    if (nieuw) { c.contact = nieuw; anders = true; }
  }
  return { anders: anders ? JSON.stringify(data) : null, oud: tel.oud - voor };
};

/* De twee databases achter dezelfde bewegingen. De SQL staat er een keer, met $1,
   $2 in volgorde; SQLite kent alleen het vraagteken. */
function sqliteKant(bestand, schrijven) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(bestand, { readOnly: !schrijven });
  const zinnen = new Map();
  const zin = sql => { if (!zinnen.has(sql)) zinnen.set(sql, db.prepare(sql.replace(/\$\d+/g, '?'))); return zinnen.get(sql); };
  if (schrijven) {
    require('../../server/lib/sqlite-gelijktijdigheid')(db);
    db.exec('PRAGMA synchronous=FULL'); // wat hier als klaar geteld wordt, moet een stroomstoring overleven
  } else db.exec('PRAGMA busy_timeout=5000');
  const doe = async (sql, p) => Number(zin(sql).run(...p).changes);
  return {
    heeft: async tabel => !!zin("SELECT 1 FROM sqlite_master WHERE type='table' AND name=$1").get(tabel),
    lees: async (sql, p = []) => zin(sql).all(...p),
    async samen(werk) {
      db.exec('BEGIN IMMEDIATE');
      try { const uit = await werk(doe); db.exec('COMMIT'); return uit; }
      catch (e) { try { db.exec('ROLLBACK'); } catch (x) { /* was al teruggedraaid */ } throw e; }
    },
    // Een gewijzigde collectie krijgt een nieuw versienummer, zoals elke schrijver doet.
    async versie(key) {
      await doe("UPDATE meta SET v=v+1 WHERE k='ver'", []);
      await doe("UPDATE kv SET ver=(SELECT v FROM meta WHERE k='ver') WHERE key=$1", [key]);
    },
    kolommen: async () => zin("SELECT m.name AS tabel, c.name AS kolom FROM sqlite_master m, pragma_table_info(m.name) c WHERE m.type='table'").all(),
    async sluit() { if (schrijven) try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch (e) { /* een ander leest nog; de WAL staat al vast */ } db.close(); }
  };
}

function pgKant(url) {
  const { Pool } = require('../../server/pgwire');
  const { KANAAL } = require('../../server/pg/schrijflanen');
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: Number(process.env.PG_CONNECT_MS || 5000) });
  pool.on('error', () => {}); // een verbroken verbinding meldt zich bij de volgende vraag
  let client = null;
  const doe = async (sql, p) => (await client.query(sql, p)).rowCount;
  return {
    heeft: async tabel => !!(await pool.query('SELECT to_regclass($1) AS t', [tabel])).rows[0].t,
    lees: async (sql, p = []) => (await pool.query(sql, p)).rows,
    async samen(werk) {
      client = await pool.connect();
      try { await client.query('BEGIN'); const uit = await werk(doe); await client.query('COMMIT'); return uit; }
      catch (e) { try { await client.query('ROLLBACK'); } catch (x) { /* de verbinding is weg */ } throw e; }
      finally { client.release(); }
    },
    async versie(key) {
      await doe("UPDATE kv SET ver=nextval('kv_ver_seq'), bijgewerkt=now() WHERE key=$1", [key]);
      await doe('SELECT pg_notify($1, $2)', [KANAAL, key]);
    },
    kolommen: async () => (await pool.query("SELECT c.table_name AS tabel, c.column_name AS kolom FROM information_schema.columns c " +
      "JOIN information_schema.tables t USING (table_schema, table_name) WHERE c.table_schema=current_schema() " +
      "AND t.table_type='BASE TABLE' AND c.data_type IN ('text','character varying')")).rows,
    sluit: () => pool.end()
  };
}

/* Een tabel op volgorde van haar sleutel. Rijen die er tijdens de ronde bij komen
   zijn van een app met de huidige sleutel; missen we er een, dan telt de hertelling. */
async function tabel(kant, t, naam, { hersleutel, meld }) {
  const tel = telling(naam + ' ' + t.tabel), genest = telling(naam + ' ' + t.tabel + ': contact in hulpvragen');
  const k = t.sleutel, na = [], binnen = hulpvragen(genest, hersleutel);
  for (;;) {
    const rijen = await kant.lees('SELECT ' + [...k, t.kolom].join(', ') + ' FROM ' + t.tabel + ' WHERE ' + t.kolom + " <> ''" +
      (na.length ? ' AND (' + k.join(', ') + ') > (' + k.map((_, i) => '$' + (i + 1)).join(', ') + ')' : '') +
      ' ORDER BY ' + k.join(', ') + ' LIMIT ' + t.brok, na);
    if (!rijen.length) return [tel, genest];
    const werk = [];
    for (const rij of rijen) {
      const id = k.map(x => rij[x]), oud = rij[t.kolom], voor = teDoen(tel), voorGenest = teDoen(genest);
      const nieuw = tekst(tel, id.join(' / '), oud, hersleutel, t.tabel === 'kv' && id[0] === CONTACT.collectie && binnen);
      if (nieuw) werk.push({ id, oud, nieuw, zelf: teDoen(tel) - voor, genest: teDoen(genest) - voorGenest });
    }
    if (werk.length) for (const w of await kant.samen(async doe => {
      for (const w of werk) {
        w.raak = await doe('UPDATE ' + t.tabel + ' SET ' + t.kolom + '=$1 WHERE ' + k.map((x, i) => x + '=$' + (i + 2)).join(' AND ') +
          ' AND ' + t.kolom + '=$' + (k.length + 2), [w.nieuw, ...w.id, w.oud]);
        if (w.raak && w.genest) await kant.versie(w.id[0]);
      }
      return werk;
    })) if (w.raak) { tel.herzegeld += w.zelf; genest.herzegeld += w.genest; } else tel.gemist++;
    na.splice(0, na.length, ...k.map(x => rijen[rijen.length - 1][x]));
    meld(tel);
  }
}

const bekend = async kant => { const uit = []; for (const t of TABELLEN) if (await kant.heeft(t.tabel)) uit.push(t); return uit; };

/* Alle bekende tabellen die er in deze database zijn, en bij het tellen het vangnet:
   een andere kolom met een zegel erin is een plek die dit commando niet kent. */
async function database(kant, naam, opties) {
  const tellingen = [], onbekend = [], tabellen = await bekend(kant);
  for (const t of tabellen) tellingen.push(...await tabel(kant, t, naam, opties));
  if (!opties.hersleutel) for (const k of await kant.kolommen()) {
    if (tabellen.some(t => t.tabel === k.tabel && t.kolom === k.kolom)) continue;
    const r = await kant.lees('SELECT 1 AS n FROM "' + k.tabel + '" WHERE "' + k.kolom + "\" LIKE 'RTGENC1:%' LIMIT 1");
    if (r.length) onbekend.push(naam + ' ' + k.tabel + '.' + k.kolom);
  }
  return { tellingen, onbekend };
}

module.exports = { telling, teDoen, tekst, hulpvragen, sqliteKant, pgKant, bekend, database };
