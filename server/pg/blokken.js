/* Grote geldlijsten in blokken op PostgreSQL (server/db/kv-delen.js). Dezelfde
   vorm en dezelfde schakelaar als ../db/sqlite-blokken.js.

   Elke schrijver leest zijn rij eerst onder een rijslot en schrijft daarna in
   dezelfde transactie. `open` onthoudt per verbinding wat er onder dat slot lag;
   alleen dat is de basis voor `leg`. Zonder `open` weigert `leg`. */
'use strict';
const D = require('../db/kv-delen');
const sqlite = require('../db/sqlite-blokken');
const { Tekst, aan } = sqlite;
/* De twee logboeken erbij: hier zijn dat rijen in kv, op SQLite staan ze per regel in een eigen tabel
   (../db/audit-sqlite.js). Elke geslaagde handeling zet er een regel in. */
const LIJSTEN = new Set([...sqlite.LIJSTEN, 'handelingLog', 'apiSpoor']);

const maak = ({ pool, versleutel, ontsleutel }) => {
  const standen = new Map();        // collectie -> laatst gelezen of geschreven stand
  const onderSlot = new WeakMap();  // verbinding -> Map(collectie -> stand of null)
  const uit = v => v instanceof Tekst ? v.json : ontsleutel(v);
  const tabel = () => pool.query('CREATE TABLE IF NOT EXISTS kv_blok (key TEXT NOT NULL, naam TEXT NOT NULL, val TEXT NOT NULL, PRIMARY KEY(key, naam))');

  async function stand(q, k, tekst) {
    const oud = standen.get(k), namen = D.mist(tekst, oud), delen = new Map();
    for (let i = 0; i < namen.length; i += 200) {
      const deel = namen.slice(i, i + 200);
      const { rows } = await q.query('SELECT naam, val FROM kv_blok WHERE key=$1 AND naam IN (' +
        deel.map((_, n) => '$' + (n + 2)).join(',') + ')', [k, ...deel]);
      for (const r of rows) delen.set(r.naam, ontsleutel(r.val));
    }
    const nu = D.lees(tekst, oud, () => delen);
    standen.set(k, nu);
    return nu;
  }
  /* Een rij die onder een rijslot is gelezen: zet de hele tekst in `val`. */
  async function open(client, k, rij) {
    if (!LIJSTEN.has(k)) return rij;
    if (!onderSlot.has(client)) onderSlot.set(client, new Map());
    const tekst = rij && !rij.weg ? ontsleutel(rij.val) : '';
    const nu = D.isOpgave(tekst) ? await stand(client, k, tekst) : null;
    onderSlot.get(client).set(k, nu);
    if (nu) rij.val = new Tekst(nu.json);
    return rij;
  }
  /* Een rij die ZONDER slot is gelezen. Tussen de inhoudsopgave en de blokken kan
     een ander vastleggen, dus dan opnieuw, uit een momentopname. */
  async function openLos(k, rij) {
    if (!LIJSTEN.has(k) || !rij || rij.weg) return rij;
    const tekst = ontsleutel(rij.val);
    if (!D.isOpgave(tekst)) return rij;
    const bekend = standen.get(k);
    if (bekend && bekend.opgave === tekst) return { ...rij, val: new Tekst(bekend.json) };
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const vers = (await client.query('SELECT key, val, ver, weg FROM kv WHERE key=$1', [k])).rows[0];
      const inhoud = vers && !vers.weg ? ontsleutel(vers.val) : '';
      if (D.isOpgave(inhoud)) vers.val = new Tekst((await stand(client, k, inhoud)).json);
      await client.query('COMMIT');
      return vers;
    } catch (e) {
      try { await client.query('ROLLBACK'); } catch (x) { /* de verbinding is weg */ }
      throw e;
    } finally { client.release(); }
  }
  /* Geeft de waarde voor kv.val; de blokken gaan in dezelfde transactie mee. */
  async function leg(client, k, json) {
    if (!LIJSTEN.has(k)) return versleutel(json);
    const slot = onderSlot.get(client);
    if (!slot || !slot.has(k)) throw new Error('De collectie ' + k + ' is geschreven zonder eerst te lezen.');
    const oud = slot.get(k);
    if (aan() && json.length > D.DREMPEL) {
      const uit = D.schrijf(json, oud);
      for (const [naam, deel] of uit.nieuw)
        await client.query('INSERT INTO kv_blok(key,naam,val) VALUES($1,$2,$3)', [k, naam, versleutel(deel)]);
      for (const naam of uit.weg) await client.query('DELETE FROM kv_blok WHERE key=$1 AND naam=$2', [k, naam]);
      slot.set(k, uit.stand); standen.set(k, uit.stand);
      return versleutel(uit.stand.opgave);
    }
    if (oud) await wis(client, k);
    slot.set(k, null);
    return versleutel(json);
  }
  /* De ene schrijfregel voor een rij in kv. `weg=false` heft een grafsteen op: een opnieuw gevulde collectie zou anders
     als gewist blijven gelden en stil verdwijnen. */
  const zet = async (client, k, json, ver) => client.query(
    `INSERT INTO kv(key,val,ver,bijgewerkt,weg) VALUES($1,$2,$3,now(),false)
     ON CONFLICT(key) DO UPDATE SET val=EXCLUDED.val,ver=EXCLUDED.ver,bijgewerkt=now(),weg=false`,
    [k, await leg(client, k, json), ver]);
  async function wis(client, k) {
    if (!LIJSTEN.has(k)) return;
    await client.query('DELETE FROM kv_blok WHERE key=$1', [k]);
    standen.delete(k);
  }
  /* De rij wordt een grafsteen en haar blokken gaan in dezelfde transactie weg. */
  async function grafsteen(k) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE kv SET val = '', weg = true, ver = nextval('kv_ver_seq'), bijgewerkt = now()
         WHERE key = $1 AND weg = false RETURNING ver`, [k]);
      await wis(client, k);
      await client.query('COMMIT');
      return rows;
    } catch (e) {
      try { await client.query('ROLLBACK'); } catch (x) { /* de verbinding is weg */ }
      throw e;
    } finally { client.release(); }
  }
  return { uit, tabel, open, openLos, leg, zet, wis, grafsteen };
};

/* Een context (./index.js) heeft er een; wie een deel los gebruikt krijgt een eigen. */
maak.van = ctx => ctx.blokken || maak({ pool: ctx.pool, versleutel: ctx.naarStore, ontsleutel: ctx.uitStore });
module.exports = maak;
