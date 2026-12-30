/* EEN CONCEPT GAAT EEN KEER DE DEUR UIT, met twee echte servers op een PostgreSQL-database.

   Twee mensen van dezelfde zaak werken in hetzelfde postvak, elk op een andere server. Tot
   27 december 2026 haalden twee verzoeken tegelijk hetzelfde concept uit de lade (dat mag
   samen) en zetten ze elk een bericht met een eigen nummer in de post: de klant kreeg het
   twee keer. Bewezen wordt:
   - drukken er twee tegelijk op Versturen, dan gaat het een keer weg. De server doet het
     verzoek van de ander zelf nog eens op de verse stand (../server/db/herkans.js), en die
     hoort dus meteen wat er dan waar is: dit concept is er niet meer;
   - is een gepland concept aan de beurt en openen er twee tegelijk de lijst, dan gaat het een
     keer weg en krijgen ze allebei gewoon hun lijst.

   Zonder op toeval te rekenen: een buitenstaander houdt het slot op het spoor vast tot de
   eerste ervoor staat en de ander ook zover is (hij staat ervoor, of heeft al antwoord).

   Draai: DATABASE_URL=postgres://... node --test test/rtmail-concept.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, wachtOpWaarde } = require('./helper');
const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; twee servers met een postvak vragen PostgreSQL');

test('twee servers, een concept: het gaat een keer weg, met de hand en gepland', { timeout: 180000 }, async () => {
  const pg = await require('./lib/living-world-pg-database')(BRON), pool = new Pool({ connectionString: pg.url, max: 3 });
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-concept-pg-')), servers = [];
  const start = async (naam) => {
    const srv = await startServer({ env: { DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_DEMO: '1', SMTP_URL: '',
      RTG_ENC_KEY: '', RTG_AI_UIT: '1', RTG_DATA_DIR: path.join(map, naam) } });
    servers.push(srv);
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + '/api/supplier' + pad, { method: 'POST', body: JSON.stringify(body || {}),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    return async (code) => {
      const team = (await api('/roster', { code })).body.staff;
      const token = (await api('/login', { code, staffId: team.find((x) => x.role === 'manager').id, pin: '1234' })).body.token;
      assert.ok(token, 'manager van ' + code + ' op server ' + naam);
      return (pad, body) => api('/rtmail' + pad, body, token);
    };
  };
  /* Wat er werkelijk vaststaat, los van het geheugen van de servers. */
  const bezorgd = async (onderwerp) => JSON.parse(kluis.ontsleutel((await pool.query("SELECT val FROM kv WHERE key = 'rtmail'")).rows[0].val))
    .berichten.filter((m) => m.onderwerp === onderwerp).length;
  const wachtend = async () => Number((await pool.query("SELECT count(*) AS n FROM pg_locks l JOIN pg_database d ON d.oid = l.database WHERE d.datname = current_database() AND l.locktype = 'advisory' AND NOT l.granted")).rows[0].n);
  const slot = await pool.connect();
  const samen = async (eerst, dan) => {
    await slot.query("SELECT pg_advisory_lock(hashtext('apiSpoor')::bigint)");
    const een = eerst();
    await wachtOpWaarde(async () => (await wachtend()) >= 1, { ms: 20000, wat: 'dat de eerste voor het slot staat' });
    let klaar = false;
    const twee = dan().finally(() => { klaar = true; });
    await wachtOpWaarde(async () => klaar || (await wachtend()) >= 2, { ms: 20000, wat: 'dat de ander ook zover is' });
    await slot.query("SELECT pg_advisory_unlock(hashtext('apiSpoor')::bigint)");
    return Promise.all([een, twee]);
  };
  try {
    const a = await start('a'), b = await start('b');
    const hier = await a('KIKUNOI'), daar = await b('KIKUNOI');
    const naar = (await (await a('HOSHI'))('/instellingen')).body.adres;
    const ziet = (wie, id) => async () => (await wie('/concepten')).body.concepten.some((c) => c.id === id);
    const leg = async (onderwerp) => {
      const r = await hier('/concept/bewaar', { naar, onderwerp, tekst: 'Dag' });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      await wachtOpWaarde(ziet(daar, r.body.concept.id), { ms: 20000, wat: 'het concept op de andere server' });
      return r.body.concept.id;
    };

    const id = await leg('Met de hand');
    const druk = (wie) => () => wie('/concept/verstuur', { id });
    const uit = await samen(druk(hier), druk(daar));
    assert.equal(await bezorgd('Met de hand'), 1, 'de klant krijgt het een keer: ' + JSON.stringify(uit));
    assert.deepEqual(uit.map((r) => r.status), [200, 400], JSON.stringify(uit));
    assert.equal(uit[1].body.error, 'Dit concept bestaat niet in dit postvak.', 'de ander hoort wat er nu waar is, geen "laad opnieuw"');
    await wachtOpWaarde(async () => !(await ziet(daar, id)()), { ms: 20000, wat: 'dat het concept ook bij de ander weg is' });
    assert.deepEqual(await druk(daar)(), { status: 400, body: { error: 'Dit concept bestaat niet in dit postvak.' } }, 'nog eens drukken stuurt niets');

    /* Pas plannen als de ander het concept kent: wie de lijst opent, verstuurt wat aan de beurt is. */
    const gepland = await leg('Gepland'), plan = new Date(Date.now() + 2000).toISOString();
    assert.equal((await hier('/concept/bewaar', { id: gepland, plan })).status, 200);
    await wachtOpWaarde(() => Date.now() > Date.parse(plan) + 300, { ms: 20000, wat: 'het moment van versturen' });
    const lijsten = await samen(() => hier('/concepten'), () => daar('/concepten'));
    assert.equal(await bezorgd('Gepland'), 1, 'een gepland bericht gaat een keer weg: ' + JSON.stringify(lijsten));
    assert.deepEqual(lijsten.map((r) => [r.status, Array.isArray(r.body.concepten)]), [[200, true], [200, true]], JSON.stringify(lijsten));
    assert.equal(lijsten.flatMap((r) => r.body.zojuistVerstuurd).length, 1, 'en een van de twee schermen meldt het');
    await wachtOpWaarde(async () => !(await ziet(daar, gepland)()), { ms: 20000, wat: 'dat het geplande concept ook bij de ander weg is' });
    assert.deepEqual([await bezorgd('Met de hand'), await bezorgd('Gepland')], [1, 1]);
  } finally {
    slot.release();
    for (const srv of servers) await stopHard(srv.child);
    await pool.end().catch(() => {});
    await pg.close().catch(() => {});
    fs.rmSync(map, { recursive: true, force: true });
  }
});
