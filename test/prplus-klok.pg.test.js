/* DE PR-KLOK MET TWEE ECHTE SERVERS OP EEN POSTGRESQL-DATABASE.

   Elke server heeft zijn eigen geheugen en zijn eigen klok, en allebei zien ze dezelfde
   planning. Bewezen wordt:
   - een geplande post komt EEN keer op De Salon, en elke volger krijgt EEN melding;
   - een post die op het moment zelf niet mag, wordt EEN keer aan de zaak gemeld;
   - hetzelfde plan staat er EEN keer, ook als beide servers het tegelijk krijgen
     (server/routes/supplier/prplus-plan.js);
   - gewoon werk gaat intussen door. Voor 22 december 2026 bewaarde de klok met save()
     buiten een verzoek: dan sluit met PostgreSQL de schrijfpoort van het hele platform tot
     het vaststaat, en kreeg een ander die op dat moment iets bewaarde een 503.

   De regels per geval (geschorst, Salon uit, beeld weg) staan in test/prplus-klok.test.js.
   Draai: DATABASE_URL=postgres://... node --test test/prplus-klok.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop } = require('./helper');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; twee servers met een planning vragen PostgreSQL');
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
const AANTAL = 6;

test('twee servers, een planning: elke post en elke melding een keer, en niemand wordt geweigerd', { timeout: 150000 }, async () => {
  const pg = await require('./lib/living-world-pg-database')(BRON);
  const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
  const pool = new Pool({ connectionString: pg.url, max: 1 });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-prklok-pg-'));
  const servers = [];
  const start = async (naam, code) => {
    const srv = await startServer({ env: { DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_DEMO: '1', SMTP_URL: '',
      RTG_ENC_KEY: '', RTG_DATA_DIR: path.join(tmp, naam), RTG_PRKLOK_MS: '200' } });
    servers.push(srv);
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    const manager = async (van) => {
      const team = (await api('/api/supplier/roster', { code: van })).body.staff;
      const token = (await api('/api/supplier/login', { code: van, staffId: team.find((x) => x.role === 'manager').id, pin: '1234' })).body.token;
      assert.ok(token, 'manager van ' + van + ' op server ' + naam);
      return token;
    };
    return { api, manager, zaak: await manager(code) };
  };
  /* Wat er werkelijk vaststaat, los van het geheugen van de servers. */
  const vast = async () => {
    const { rows } = await pool.query("SELECT key, val FROM kv WHERE key IN ('posts','campagnes','notifications','supplierNotifications') AND NOT weg");
    return Object.fromEntries(rows.map((r) => [r.key, JSON.parse(kluis.ontsleutel(r.val))]));
  };
  try {
    // elk een eigen zaak: twee servers die in dezelfde lijst schrijven botsen terecht
    const a = await start('a', 'KIKUNOI'), b = await start('b', 'HOSHI');
    const volger = (await a.api('/api/login', { tier: 'business' })).body.token;
    assert.equal((await a.api('/api/salon/volg', { code: 'KIKUNOI' }, volger)).body.volgIk, true);

    /* Een dubbele klik, een tweede tabblad, een tweede server: elk krijgt dezelfde post terug. */
    const EENS = { tekst: 'Een keer gepland', publiceerOp: new Date(Date.now() + 86400e3).toISOString() }, ookB = await b.manager('KIKUNOI');
    const tegelijk = await Promise.all([[a, a.zaak], [b, ookB], [a, a.zaak], [b, ookB]].map(([s, token]) => s.api('/api/supplier/pr/plan', EENS, token)));
    assert.deepEqual(tegelijk.map((r) => r.status), [200, 200, 200, 200], JSON.stringify(tegelijk));
    assert.equal(tegelijk.filter((r) => !r.body.stondAl).length, 1, 'een van de vier zet hem neer');
    const staat = (await vast()).campagnes.KIKUNOI.filter((c) => c.tekst === EENS.tekst).map((c) => c.id);
    assert.equal(staat.length, 1, 'hij staat er een keer');
    assert.deepEqual([...new Set(tegelijk.map((r) => r.body.campagne.id))], staat);

    const moment = Date.now() + 2500, teksten = Array.from({ length: AANTAL }, (_, i) => 'Gepland bericht ' + (i + 1));
    for (const [i, tekst] of teksten.entries()) {
      const r = await a.api('/api/supplier/pr/plan', { tekst, publiceerOp: new Date(moment + i * 250).toISOString() }, a.zaak);
      assert.equal(r.status, 200, JSON.stringify(r.body));
    }
    /* De andere zaak plant ook iets, en zet daarna haar Salon-marketing uit. */
    const DICHT = 'Deze post blijft staan';
    assert.equal((await b.api('/api/supplier/pr/plan', { tekst: DICHT, publiceerOp: new Date(moment + 400).toISOString() }, b.zaak)).status, 200);
    assert.equal((await b.api('/api/supplier/zaak/functie', { id: 'salon', aan: false }, b.zaak)).status, 200);
    /* Gewoon werk op beide servers, rond en na het moment van plaatsen. */
    const antwoorden = [];
    const klaar = () => Date.now() > moment + AANTAL * 250 + 2500;
    await Promise.all([a, b].map(async (s, n) => {
      for (let i = 0; !klaar(); i++) { antwoorden.push((await s.api('/api/supplier/team/message', { text: 'server ' + n + ' bericht ' + i }, s.zaak)).status); await wacht(15); }
    }));

    const d = await vast();
    const gepland = d.campagnes.KIKUNOI.filter((c) => teksten.includes(c.tekst));
    assert.deepEqual(gepland.map((c) => [c.tekst, c.status]), teksten.map((t) => [t, 'geplaatst']));
    for (const c of gepland) {
      const posts = d.posts.filter((p) => p.text === c.tekst);
      assert.equal(posts.length, 1, c.tekst + ' staat er een keer');
      assert.equal(posts[0].id, c.postId);
    }
    for (const [wie, bak] of Object.entries(d.notifications)) for (const t of teksten)
      assert.ok(bak.filter((n) => n.body === t).length <= 1, wie + ' kreeg "' + t + '" meer dan een keer');
    assert.equal(Object.values(d.notifications).flat().filter((n) => teksten.includes(n.body)).length, AANTAL, 'de volger kreeg van elke post een melding');

    assert.equal(d.campagnes.HOSHI.find((c) => c.tekst === DICHT).status, 'tegengehouden');
    assert.equal(d.posts.some((p) => p.text === DICHT), false);
    assert.equal(d.supplierNotifications.HOSHI.filter((n) => n.body.includes(DICHT)).length, 1, 'de zaak hoort het een keer, van een van de twee servers');

    assert.ok(antwoorden.length > 40, 'er is werkelijk doorgewerkt: ' + antwoorden.length);
    assert.deepEqual(antwoorden.filter((x) => x !== 200), [], 'geen enkel ander verzoek werd geweigerd');
  } finally {
    for (const s of servers) stop(s.child);
    for (const s of servers) if (s.child.exitCode === null && s.child.signalCode === null) await new Promise((r) => { s.child.once('exit', r); setTimeout(r, 5000); });
    await pool.end().catch(() => {});
    await pg.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
