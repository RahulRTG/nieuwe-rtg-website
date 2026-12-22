/* Accounts, deel "onderhoud-gedeeld": het beheer uit ./onderhoud, maar dan op de
   gedeelde accounts in PostgreSQL.

   Met DATABASE_URL is rtg.db een kopie: bij elke start wint PostgreSQL. Een rotatie
   die alleen rtg.db herzegelde, stond na de eerstvolgende start dus weer op de sleutel
   die juist weg moest, terwijl het commando "de kluis is rond" had gezegd.

   Wat er met een rij moet gebeuren beslist ./onderhoud (vernieuw, tel); hier staat
   alleen hoe het in PostgreSQL komt. `pg` is de laag uit server/pgaccounts.js. */
'use strict';
const g = require('./gebonden');
const onderhoud = require('./onderhoud');

const BLADZIJDE = 500;

async function* bladzijden(pg) {
  // een database waar de app nog nooit op startte, heeft geen accounts
  if (!(await pg.pool.query('SELECT to_regclass($1) AS er', [g.TABEL])).rows[0].er) return;
  for (let na = 0; ;) {
    const { rows } = await pg.pool.query(`SELECT id, ${g.KOLOMMEN.join(', ')} FROM ${g.TABEL}
      WHERE id > $1 ORDER BY id LIMIT ${BLADZIJDE}`, [na]);
    if (!rows.length) return;
    yield rows;
    na = rows[rows.length - 1].id;
  }
}

async function stand(pg) {
  const uit = onderhoud.legeStand();
  for await (const rijen of bladzijden(pg)) onderhoud.tel(uit, rijen);
  return uit;
}

/* Rij voor rij, elk een eigen transactie: afbreken mag, want elke waarde zegt zelf
   onder welke sleutel ze ligt. Wat een app intussen schreef blijft staan en telt niet
   mee; de stand achteraf laat zien of er nog iets over is. */
async function migreer(pg) {
  let rijen = 0, kolommen = 0;
  for await (const bladzijde of bladzijden(pg)) for (const rij of bladzijde) {
    const nieuw = onderhoud.vernieuw(rij), n = Object.keys(nieuw).length;
    if (n && await pg.vervangKluis(rij, nieuw)) { rijen++; kolommen += n; }
  }
  return { rijen, kolommen };
}

module.exports = { stand, migreer };
