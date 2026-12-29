/* EEN SERVER OP EEN EIGEN, LEGE POSTGRESQL, voor de proeven onder de reis
   (test/reis-opslag.pg.test.js, test/reis-antwoord.pg.test.js en test/reis-tegelijk.pg.test.js).

   De server draait zoals in productie. Wat er misgaat komt van buitenaf, met een trigger
   in de database: een schrijfactie die wacht tot wij klaar zijn (`houdOp`), een server die
   daarbij omvalt (`valOm`), of een schrijfactie die wordt geweigerd (`breek`). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { startServer, stopHard, stopNet, wachtOpWaarde } = require('../helper');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
/* Elk antwoord legt als laatste zijn spoor vast. Wordt dat geweigerd, dan mislukt het
   antwoord, en blijft staan wat het verzoek al zelf had vastgelegd. */
const ANTWOORD = "NEW.key='apiSpoor'";

module.exports = async bron => {
  const iso = await require('./living-world-pg-database')(bron), map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reis-pg-'));
  const { Pool } = require('../../server/pgwire'), pool = new Pool({ connectionString: iso.url, max: 3 });
  const env = { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_ENC_KEY: '', SMTP_URL: '', RTG_DATA_DIR: map, OFFICE_CODE: 'KANTOOR-REIS-1',
    RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'), RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex') };
  let srv = null, minuten = 0;
  /* Een reis die bleef hangen is na twee minuten los te laten; na een uitval staat de klok
     van de volgende server drie minuten verder. */
  const start = async () => { srv = await startServer({ env: Object.assign({ RTG_KLOK: minuten ? '+' + minuten + 'm' : '' }, env) }); };
  const stop = async () => { await stopNet(srv.child); srv = null; };
  /* Er is weer een server, en hij slaat weer op. */
  const klaar = () => wachtOpWaarde(async () => { if (!srv) await start(); return (await vraag('/api/ready')).status === 200; }, { ms: 30000, wat: 'een server die weer opslaat' });
  /* Staat er geen server, dan is dat voor wie iets vraagt hetzelfde als een weggevallen verbinding. */
  const vraag = async (pad, opties) => { if (!srv) throw new TypeError('geen server'); return fetch(srv.base + pad, opties); };
  const post = (pad, body, token) => vraag(pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, token) => { const r = await post(pad, body, token); assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const zaak = async code => { const m = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
  const kantoor = async () => (await goed('/api/office/login', { code: env.OFFICE_CODE })).token;
  /* De eerste vraag van een lid schrijft iets kleins bij zijn abonnement, en dat zou een vergeten save verbergen. Die gaat dus vooraf. */
  const inlog = async () => { const token = (await goed('/api/auth/login', { login: 'reis@voorbeeld.test', password: 'ProefGeheim123!' })).token; await goed('/api/mijn/abonnement/automatisch/stand', {}, token); return token; };
  const bak = async naam => { const { rows } = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [naam]); return rows.length ? JSON.parse(rows[0].val) : null; };
  /* Alsof een andere server dit vastlegt. */
  const zetBak = async (naam, werk) => { const val = await bak(naam) || {}; werk(val); await pool.query("INSERT INTO kv(key,val,ver,weg,bijgewerkt) VALUES($1,$2,nextval('kv_ver_seq'),false,now()) ON CONFLICT(key) DO UPDATE SET val=$2, ver=nextval('kv_ver_seq'), weg=false, bijgewerkt=now()", [naam, JSON.stringify(val)]); };
  /* Een betaald lid, alleen in deze wegwerpdatabase. `vooraf` krijgt zijn sleutel terwijl de server uit staat. */
  async function lid(vooraf) {
    const reg = await goed('/api/auth/register', { name: 'Reis Proef', email: 'reis@voorbeeld.test', phone: '0612345678', password: 'ProefGeheim123!', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' });
    await stop();
    const { rows } = await pool.query("UPDATE users SET tier='rtg' WHERE codename=$1 AND tier='guest' RETURNING id", [reg.state.user.codename]); assert.equal(rows.length, 1);
    if (vooraf) await vooraf('user-' + rows[0].id);
    await start();
    const token = await inlog(); await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, token);
    return { token, key: 'user-' + rows[0].id, codenaam: reg.state.user.codename };
  }

  /* Zolang `werk` loopt doet elke schrijfactie waarvoor `als` geldt eerst `doe`. Elk heeft
     een eigen naam, dus een schrijfactie kan wachten terwijl een andere wordt geweigerd. */
  let breuken = 0;
  async function met(als, doe, werk) {
    const naam = 'reis_breuk_' + (++breuken);
    await pool.query(`CREATE FUNCTION ${naam}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF (${als}) THEN ${doe} END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER ${naam} BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION ${naam}()`);
    try { return await werk(); } finally { await pool.query(`DROP TRIGGER ${naam} ON kv`); await pool.query(`DROP FUNCTION ${naam}()`); }
  }
  /* pg_locks toont de sloten van alle databases op deze PostgreSQL; de onze telt. */
  const WACHT = "SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=4711 AND objid=1 AND NOT granted AND database=(SELECT oid FROM pg_database WHERE datname=current_database())";
  async function houdOp(als, tik, tussendoor) {
    const slot = await pool.connect(); let open = false;
    const los = async () => { if (!open) { open = true; await slot.query('SELECT pg_advisory_unlock(4711, 1)'); } };
    await slot.query('SELECT pg_advisory_lock(4711, 1)');
    try {
      return await met(als, 'PERFORM pg_advisory_xact_lock(4711, 1);', async () => {
        const loopt = tik();
        try {
          await wachtOpWaarde(async () => (await pool.query(WACHT)).rows[0].n > 0, { ms: 30000, wat: 'een server die op deze schrijfactie wacht' });
          await tussendoor();
        } finally { await los(); }
        return loopt;
      });
    } finally { await los(); slot.release(); }
  }
  const val = async () => { await stopHard(srv.child); srv = null; minuten += 3; };
  async function valOm(als, tik) {
    const uit = await houdOp(als, () => tik().then(r => 'antwoord ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 200), () => 'weg'), val);
    assert.equal(uit, 'weg', 'het lid kreeg geen antwoord');
  }
  /* Alleen de eerste keer; een teller van PostgreSQL telt door, ook als de actie niet doorging. */
  async function breek(als, werk) {
    await pool.query('CREATE SEQUENCE reis_keer');
    try { return await met(als, "IF nextval('reis_keer') = 1 THEN RAISE EXCEPTION 'proef: de opslag valt weg'; END IF;", werk); }
    finally { assert.equal((await pool.query('SELECT is_called FROM reis_keer')).rows[0].is_called, true, 'de breuk trad echt op'); await pool.query('DROP SEQUENCE reis_keer'); }
  }
  /* Een schrijfactie van een omgevallen server loopt in de database soms nog even door. */
  const stil = () => wachtOpWaarde(async () => (await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND state<>'idle'")).rows[0].n === 0, { ms: 20000, wat: 'een stille database' });
  const sluit = async () => { if (srv) await stopHard(srv.child); await stil().catch(() => {}); await pool.end().catch(() => {}); await iso.close(); fs.rmSync(map, { recursive: true, force: true }); };
  return { pool, start, stop, klaar, vraag, post, goed, zaak, kantoor, inlog, lid, bak, zetBak, houdOp, val, valOm, breek, sluit };
};
Object.assign(module.exports, { dag, ANTWOORD });
