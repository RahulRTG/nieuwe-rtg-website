'use strict';
// Verversen levert een huidige basis. Bewaren bindt een gezagsbesluit ook aan
// die basis tijdens de latere PostgreSQL-commit, onder dezelfde collectiesloten.
module.exports = ({ store, db, postgres, context }) => async (sleutel, opties = {}) => {
  if (store !== 'postgres') return;
  await postgres.verversPostgres();
  if (opties.bewaarLezing) {
    // Initialiseer de requestbasis ook als de route nog niets uit db las.
    void db.data;
    context.bewaarLezing(sleutel);
  }
};
