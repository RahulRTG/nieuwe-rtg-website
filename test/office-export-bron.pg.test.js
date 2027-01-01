'use strict';
/* Twee echte servers, gedeelde PG-bron, geen notificaties of snelle poll.
   De testbarrière zit uitsluitend in de testwrapper, vóór of na de tweede bronlezing. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, wachtOpWaarde } = require('./helper');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'Office-exportbron tussen processen vereist PostgreSQL');
test('Office-export herleest gewijzigde bronnen tussen PostgreSQL-processen', { timeout: 90000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-office-export-bron-'));
  const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
  const pool = new Pool({ connectionString: iso.url, max: 1 });
  const arm = path.join(tmp, 'arm'), begonnen = path.join(tmp, 'begonnen'), vrij = path.join(tmp, 'vrij');
  const wrapper = path.join(tmp, 'exportgrens.cjs'), rondes = path.join(tmp, 'rondes');
  fs.writeFileSync(wrapper, [
    'const fs = require("node:fs");',
    'const pg = require(' + JSON.stringify(require.resolve('../server/pg')) + '); const maak = pg.maakPg;',
    'pg.maakPg = (...args) => { const p = maak(...args), luister = p.luister; p.luister = () => luister(() => {}); return p; };',
    'const pad = ' + JSON.stringify(require.resolve('../server/kern/office/formaten')) + '; const formaten = require(pad);',
    'require.cache[pad].exports = (state, basis) => { let lezingen = 0; const api = formaten(state, { ...basis,',
    'verversDocument: async (id, controle) => { const wacht = fs.existsSync(' + JSON.stringify(arm) + ') && ++lezingen === 2;',
    'const na = wacht && fs.readFileSync(' + JSON.stringify(arm) + ', "utf8") === "na";',
    'const pauze = async () => { fs.writeFileSync(' + JSON.stringify(begonnen) + ', "");',
    'await new Promise(resolve => { const timer = setInterval(() => { if (fs.existsSync(' + JSON.stringify(vrij) + ')) { clearInterval(timer); resolve(); } }, 10); }); };',
    'if (wacht && !na) await pauze(); const uit = await basis.verversDocument(id, controle);',
    'if (na) await pauze(); return uit; } });',
    'const uitvoer = api.exporteer; api.exporteer = (...args) => { fs.appendFileSync(' + JSON.stringify(rondes) + ', "."); lezingen = 0; return uitvoer(...args); }; return api; };',
    'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
  ].join('\n'));
  const crypto = require('node:crypto'), geheim = crypto.randomBytes(32).toString('hex'), vault = crypto.randomBytes(32).toString('hex');
  const start = naam => startServer({ ...(naam === 'b' ? { script: wrapper } : {}), env: {
    DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_POLL_MS: '3600000',
    RTG_DEMO: '1', RTG_ENC_KEY: '', RTG_SECRET_KEY: geheim, RTG_VAULT_KEY: vault,
    RTG_BEARER_RING: '', SMTP_URL: '', OFFICE_CODE: 'OFFICE-EXPORT-PROEF', RTG_DATA_DIR: path.join(tmp, naam)
  } });
  const post = async (server, pad, body, token) => {
    const r = await fetch(server.base + '/api/' + pad, { method: 'POST', headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
    }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() };
  };
  const goed = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const opgeslagen = async () => {
    const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'officeDocs' AND NOT weg");
    assert.equal(rows.length, 1); return JSON.parse(kluis.ontsleutel(rows[0].val));
  };
  let a, b;
  try {
    a = await start('a'); const ta = goed(await post(a, 'office/login', { code: 'OFFICE-EXPORT-PROEF' })).token;
    const gevallen = [['classificatie', 'beheer', { classificatie: 'strikt' }],
      ['inhoud', 'bewaar', { inhoud: { tekst: 'NIEUWE-BRON' } }], ['verwijdering', 'weg', {}]].flatMap(([naam, route, wijzig]) =>
        ['voor', 'na'].map(fase => [naam, route, wijzig, fase]));
    for (const geval of gevallen) {
      const id = goed(await post(a, 'office/kantoorpakket/maak', { soort: 'tekst', titel: geval[0] }, ta)).id;
      goed(await post(a, 'office/kantoorpakket/bewaar', { id, inhoud: { tekst: 'PRIVE-BRON' } }, ta)); geval.push(id);
    }
    b = await start('b'); assert.notEqual(a.child.pid, b.child.pid);
    const tb = goed(await post(b, 'office/login', { code: 'OFFICE-EXPORT-PROEF' })).token;
    for (const [naam, route, wijzig, fase, id] of gevallen) await t.test(naam + ' ' + fase + ' laatste bronlezing', async () => {
      const vraag = { id, formaat: 'html' };
      const positief = goed(await post(b, 'office/kantoorpakket/exporteer', vraag, tb));
      assert.match(Buffer.from(positief.bestand, 'base64').toString(), /PRIVE-BRON/);
      fs.rmSync(vrij, { force: true }); fs.rmSync(begonnen, { force: true }); fs.writeFileSync(arm, fase); fs.writeFileSync(rondes, '');
      const bezig = post(b, 'office/kantoorpakket/exporteer', vraag, tb); bezig.catch(() => {});
      try {
        await wachtOpWaarde(() => fs.existsSync(begonnen), { ms: 10000, wat: 'Office-export op de gekozen bronleesgrens op B' });
        goed(await post(a, 'office/kantoorpakket/' + route, { id, ...wijzig }, ta));
        const voor = await opgeslagen(); fs.writeFileSync(vrij, '');
        const uit = await bezig, na = await opgeslagen();
        assert.equal(fs.readFileSync(rondes, 'utf8').length, fase === 'na' ? 2 : 1,
          'een commitconflict verwerpt de eerste uitvoer en beoordeelt het hele verzoek opnieuw');
        if (fase === 'voor' || naam === 'verwijdering') {
          assert.equal(uit.status, fase === 'voor' ? 403 : 404, JSON.stringify(uit));
          assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE|bestand/);
          assert.deepEqual(na, voor, 'geweigerde export overschrijft bron of auditspoor niet');
        } else {
          const bestand = Buffer.from(goed(uit).bestand, 'base64').toString();
          if (naam === 'inhoud') {
            assert.match(bestand, /NIEUWE-BRON/); assert.doesNotMatch(bestand, /PRIVE-BRON/);
          } else {
            assert.equal(uit.body.classificatie, 'strikt'); assert.match(uit.body.naam, /Strikt/);
            assert.match(bestand, /rtg-classificatie" content="Strikt"/);
            assert.doesNotMatch(bestand, /Classificatie: Intern/);
          }
          const oud = Object.values(voor).find(d => d.id === id), nieuw = Object.values(na).find(d => d.id === id);
          assert.equal(nieuw.uitgaand.length, oud.uitgaand.length + 1, 'alleen de geslaagde nieuwe ronde krijgt een auditregel');
          assert.equal(nieuw.uitgaand[0].classificatie, uit.body.classificatie);
          assert.equal(nieuw.uitgaand[0].actie, 'geexporteerd');
          assert.deepEqual(nieuw.uitgaand.slice(1), oud.uitgaand);
          nieuw.uitgaand = oud.uitgaand;
          assert.deepEqual(na, voor, 'herkansing behoudt de gewijzigde bron en alle andere documenten');
        }
      } finally { fs.writeFileSync(vrij, ''); fs.rmSync(arm, { force: true }); await bezig; }
    });
  } finally {
    fs.writeFileSync(vrij, ''); await stop(a?.child); await stop(b?.child);
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
