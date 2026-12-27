/* Het kluisbeheer waar PostgreSQL de waarheid is.

   rtg.db is daar een kopie die elke instance bij de start uit PostgreSQL vult. Alleen
   die kopie herzegelen helpt dus niet: de volgende start haalt de oude waarden terug,
   en tot die tijd wijkt de rij af van de gedeelde en strandt elk verzoek erop met
   PG_REQUEST_CONFLICT (server/pgaccounts-commit.js).

   Het werk gebeurt daarom in PostgreSQL, via dezelfde commitfunctie als een gewoon
   verzoek: per rij het slot, de vergelijking met wat we lazen en een melding. De
   draaiende instances halen de nieuwe rij daarna zelf op. */
'use strict';
const onderhoud = require('../../server/accounts/onderhoud');

const TABELLEN = Object.keys(onderhoud.TABELLEN);
const PER_KEER = 200;

const lees = async (pg, tabel, na, tot) => (await pg.pool.query(
  `SELECT * FROM ${tabel} WHERE id > $1 AND id <= $2 ORDER BY id LIMIT ${PER_KEER}`, [na, tot])).rows;
async function* delen(pg, tabel) {
  // een database waar de app nog nooit op startte, heeft geen accounts
  if (!(await pg.pool.query('SELECT to_regclass($1) AS er', [tabel])).rows[0].er) return;
  let na = 0;
  for (;;) {
    const rijen = await lees(pg, tabel, na, Number.MAX_SAFE_INTEGER);
    if (!rijen.length) return;
    const tot = Number(rijen[rijen.length - 1].id);
    yield { rijen, na, tot };
    na = tot;
  }
}

async function stand(pg) {
  const som = onderhoud.legeStand();
  for (const tabel of TABELLEN)
    for await (const { rijen } of delen(pg, tabel)) onderhoud.tel(som, rijen, tabel);
  return som;
}

async function binnenTransactie(pg, werk) {
  const client = await pg.pool.connect();
  try {
    await client.query('BEGIN');
    await werk(client);
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (x) {}
    throw e;
  } finally { client.release(); }
}

/* Een lid of medewerker kan tussen lezen en schrijven wijzigen. Dan weigert de commit
   het hele deel en lezen we het opnieuw; de nieuwere rij gaat altijd voor. */
async function migreer(pg) {
  let rijen = 0, kolommen = 0;
  for (const tabel of TABELLEN) for await (const deel of delen(pg, tabel)) {
    for (let poging = 1, gelezen = deel.rijen; gelezen.length; poging++) {
      const lijst = [];
      let velden = 0;
      for (const rij of gelezen) {
        const nieuw = onderhoud.nieuweWaarden(rij, tabel), n = Object.keys(nieuw).length;
        if (n) { velden += n; lijst.push({ tabel, id: Number(rij.id), basis: rij, na: { ...rij, ...nieuw } }); }
      }
      if (!lijst.length) break;
      try {
        await binnenTransactie(pg, client => pg.pasAccountWijzigingenToe(client, lijst));
        rijen += lijst.length; kolommen += velden;
        break;
      } catch (e) {
        if (e.code !== 'PG_REQUEST_CONFLICT' || poging >= 5) throw e;
        gelezen = await lees(pg, tabel, deel.na, deel.tot);
      }
    }
  }
  return { rijen, kolommen };
}

/* PostgreSQL laat een overschreven rij in zijn bestanden staan, ook na een gewone
   VACUUM (gemeten: 491 van de 500). Alleen VACUUM FULL herschrijft de tabel, en die
   sluit hem zolang af. Voor het personeel is dat een klein bestand en stond de naam er
   tot december 2026 leesbaar in, dus dat doen we hier. `users` kan groot zijn, en op de
   oudste ledendossiers na staan daar alleen oude versleutelde waarden: dat moment
   kiest de beheerder. De grens voorkomt dat het wachten op een lopend verzoek alles
   erachter ophoudt. */
async function ruimOp(pg) {
  const client = await pg.pool.connect();
  try {
    await client.query("SET lock_timeout = '5s'");
    await client.query('VACUUM FULL supplier_staff');
    await client.query('RESET lock_timeout');
  } finally { client.release(); }
}

/* De kopie op deze machine volgt op de melding. Draait de app hier niet, dan volgt hij
   pas bij de volgende start; de aanroeper hoort dat aan de stand te zien. */
async function wachtOpKopie(db, ms = 15000) {
  for (const tot = Date.now() + ms; ;) {
    const s = onderhoud.stand(db);
    if ((!s.ongebonden && !s.oudeSleutel) || Date.now() >= tot) return s;
    await new Promise(r => setTimeout(r, 500));
  }
}

module.exports = { stand, migreer, ruimOp, wachtOpKopie };
