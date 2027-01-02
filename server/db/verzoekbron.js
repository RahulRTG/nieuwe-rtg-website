'use strict';
// Verversen levert een huidige basis. Bewaren bindt een gezagsbesluit ook aan
// die basis tijdens de latere PostgreSQL-commit, onder dezelfde collectiesloten.
// SQLite leest dan meteen de versiekolom in plaats van op de pollronde te wachten;
// zonder nieuws wordt er geen collectie ingelezen.
module.exports = ({ store, db, postgres, context, sqlite }) => async (sleutel, opties = {}) => {
  if (store === 'sqlite') return (sqlite || require('./sqlite')).pollSqlite({ streng: true });
  if (store !== 'postgres') return;
  await postgres.verversPostgres();
  if (opties.bewaarLezing) {
    // Initialiseer de requestbasis ook als de route nog niets uit db las.
    void db.data;
    for (const naam of Array.isArray(sleutel) ? sleutel : [sleutel]) context.bewaarLezing(naam);
  }
};
