'use strict';
/* WAL en afsluiten vormen samen de grens na de transactionele schrijver.
   De verbinding wordt pas bij gebruik gelezen: een nooit geopende opslag
   blijft ongemoeid. Backups moeten ook nog gewijzigde RAM bewaren. */
module.exports = ({ verbinding, saveSqlite }) => {
  function checkpoint(modus) {
    if (!verbinding()) return false;
    try {
      const r = verbinding().prepare('PRAGMA wal_checkpoint(' + modus + ')').get();
      return r?.busy === 0 && Number.isInteger(r.log) && Number.isInteger(r.checkpointed)
        && r.log >= 0 && r.checkpointed === r.log;
    }
    catch (e) { return false; } // andere lezer: de backup neemt de WAL mee
  }
  // Een duurzame netto-noop hoeft het bestand niet te verkleinen of actuele
  // lezers weg te wachten. FULL checkpoint synchroniseert alle WAL-frames en
  // de database; alleen een volledig bevestigd resultaat telt. Backup en
  // afsluiten houden TRUNCATE. https://sqlite.org/pragma.html#pragma_wal_checkpoint
  function bevestigWalSqlite() { return checkpoint('FULL'); }
  function vouwWalSqlite() { return checkpoint('TRUNCATE'); }

  function checkpointSqlite() {
    if (!verbinding()) return false;
    try { saveSqlite(true); } catch (e) {}
    return vouwWalSqlite();
  }

  /* WAT UIT EEN RIJ GEHAALD IS, STAAT NOG IN HET BESTAND: SQLite geeft de oude
     cel vrij en wist hem niet, dus de waarde blijft leesbaar tot er iets
     overheen komt. Voor een geheim dat bij de start uit de opslag gaat, is dat
     niet weg genoeg. VACUUM schrijft het bestand opnieuw zonder die ruimte. Dat
     kost een keer de omvang van de database aan schrijfwerk, dus de aanroeper
     vraagt dit alleen als er echt iets verdween (kern/sleutelwoorden-kluis.js).
     false = niet gelukt (een ander proces heeft het bestand vast, of de schijf is
     vol); een opslag die niet op SQLite staat, heeft hier niets te vegen. */
  function veegSqlite() {
    if (!verbinding()) return true;
    try { verbinding().exec('VACUUM'); } catch (e) { return false; }
    return vouwWalSqlite();
  }

  function afrondSqlite() {
    if (!verbinding()) return;
    try { saveSqlite(true); }
    catch (e) { console.warn('[db] laatste sqlite-save mislukt:', e.message); }
    vouwWalSqlite();
  }

  return { checkpointSqlite, vouwWalSqlite, bevestigWalSqlite, veegSqlite, afrondSqlite };
};
