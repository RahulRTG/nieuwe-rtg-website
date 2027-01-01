/* HET EIGEN MODEL OP POSTGRESQL, TERWIJL ER OP DE BALIE WORDT DOORGEWERKT.

   Een model denkt seconden na over elke tekst. Tot 22 december 2026 hield het verzoek al die
   tijd zijn werk vast: keurde iemand intussen een ouder voorstel goed, dan botste het
   journaal, eindigde "Vragen beantwoorden" in een 409 en stond er geen enkel antwoord op de
   balie. Bewezen wordt, met twee echte servers op een database:
   - de voorstellen staan vast in de database terwijl het model nog aan het eerste begint;
   - een collega keurt intussen iets goed en past een voorstel aan, en allebei lukt;
   - dezelfde knop op de andere server maakt voor dezelfde gast geen tweede voorstel;
   - het model schrijft daarna de rest, laat de tekst van de collega staan, en het journaal
     is een gave keten.
   De volgorde zelf staat in test/marketing-proza.test.js 7 tot en met 9.
   Draai: DATABASE_URL=postgres://... node --test test/marketing-model.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, wachtOpWaarde } = require('./helper');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; een traag model naast ander werk vraagt PostgreSQL');
const M = '/api/supplier/marketing/', EIGEN = 'Ja, onze taart bevat noten. Geef haar die niet.';

test('een traag model houdt de balie niet vast, en verliest geen werk', { timeout: 150000 }, async () => {
  const pg = await require('./lib/living-world-pg-database')(BRON);
  const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
  const pool = new Pool({ connectionString: pg.url, max: 1 });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-model-pg-'));
  let door = null, rem = new Promise((r) => { door = r; });
  const model = await require('./lib/modelserver')({ antwoord: () => 'Dank voor uw vraag. Wij zoeken het voor u uit.', denkt: () => rem });
  const modelUit = path.join(tmp, 'vrijgegeven.log'), wrapper = path.join(tmp, 'providergrens.cjs');
  fs.writeFileSync(wrapper, [
    'const pad = ' + JSON.stringify(require.resolve('../server/local-ai')) + ';',
    'const Origineel = require(pad);',
    'class Gemeten extends Origineel { constructor(...args) { super(...args); const create = this.messages.create; this.messages.create = async p => { const r = await create(p); require("node:fs").appendFileSync(' + JSON.stringify(modelUit) + ', "vrij\\n"); return r; }; } }',
    'require.cache[pad].exports = Gemeten;',
    'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
  ].join('\n'));
  const vrijgegeven = () => fs.existsSync(modelUit) ? fs.readFileSync(modelUit, 'utf8') : '';
  const servers = [];
  const start = async (naam) => {
    const srv = await startServer({ script: wrapper, env: { DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_DEMO: '1', SMTP_URL: '',
      RTG_ENC_KEY: '', RTG_DATA_DIR: path.join(tmp, naam), ...model.omgeving } });
    servers.push(srv);
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    const manager = async () => {
      const team = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body.staff;
      return (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: team.find((x) => x.role === 'manager').id, pin: '1234' })).body.token;
    };
    return { api, manager };
  };
  /* Wat er werkelijk vaststaat, los van het geheugen van de servers. */
  const vast = async () => {
    const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'marketingbalie' AND NOT weg");
    return ((rows[0] ? JSON.parse(kluis.ontsleutel(rows[0].val)) : {}).KIKUNOI || []).filter((v) => v.gastlijn);
  };
  const goed = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300)); return r.body; };
  try {
    const a = await start('a'), b = await start('b');
    const baas = await a.manager(), collega = await a.manager(), ander = await b.manager();
    assert.ok(baas && collega && ander);
    goed(await a.api(M + 'dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon', 'website'] }, baas));
    const oud = goed(await a.api(M + 'balie/voorstel', { soort: 'post', uitgang: 'salon', agent: 'eigen', concept: 'De winterkaart is er.' }, baas)).voorstel;
    const gasten = [];
    for (const tier of ['rtg', 'lifestyle', 'business']) {
      const gast = goed(await a.api('/api/login', { tier, pasApp: tier })).token;
      gasten.push(gast);
      goed(await a.api('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Zitten er noten in de taart?' }, gast));
    }

    const klik = a.api(M + 'support/antwoorden', {}, baas);
    klik.catch(() => {});   // zakt er iets, dan stoppen de servers voordat hij antwoordt
    await wachtOpWaarde(() => model.verzoeken.length > 0, { ms: 20000, wat: 'de eerste vraag aan het model' });
    const nu = await vast();
    assert.equal(nu.length, 3, 'alle drie staan in de database voordat het model iets schreef');
    assert.ok(nu.every((v) => v.versie === 1 && !v.aangepast));

    /* Intussen gaat het werk door: goedkeuren, een tekst verbeteren, en dezelfde knop op de andere server. */
    const salon = goed(await a.api(M + 'balie/beslis', { id: oud.id, actie: 'goedkeuren', versie: 1 }, collega)).voorstel;
    assert.equal(salon.uitgevoerd, true, JSON.stringify(salon));
    goed(await a.api(M + 'balie/beslis', { id: nu[0].id, actie: 'aanpassen', concept: EIGEN, versie: 1 }, collega));
    await wachtOpWaarde(async () => ((await b.api(M + 'balie', {}, ander)).body.voorstellen || []).some((v) => v.id === nu[0].id && v.concept === EIGEN), { ms: 15000, wat: 'de verbeterde tekst op de andere server' });
    const tweede = goed(await b.api(M + 'support/antwoorden', {}, ander));
    assert.deepEqual([tweede.gemaakt, tweede.overgeslagen], [0, 3], 'geen tweede voorstel voor dezelfde gast');

    door(); rem = null;
    assert.deepEqual(goed(await klik).model, { herschreven: 2, gelaten: 1, opzet: 0, redenen: [] });
    const na = await vast();
    assert.deepEqual(na.map((v) => [v.id, v.aangepast.door === 'lokaal model', v.versie]), [[nu[0].id, false, 2], [nu[1].id, true, 2], [nu[2].id, true, 2]]);
    assert.equal(na[0].concept, EIGEN);
    const balie = goed(await a.api(M + 'balie', {}, collega));
    assert.equal(balie.journaal.klopt, true, 'het journaal is een gave keten');
    assert.equal(model.verzoeken.length, 2, 'het model kreeg de aangepaste tekst niet te zien');
    const positief = goed(await a.api(M + 'agent', { agent: 'post', onderwerp: 'Positieve controle', kern: 'Een tekst op de geldige bron.' }, baas));
    assert.equal(positief.voorstel.bron.agent, 'Post Writer');
    const schrijvers = async () => {
      const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'marketingbalie' AND NOT weg");
      return (JSON.parse(kluis.ontsleutel(rows[0].val)).KIKUNOI || []).filter(v => v.bron.agent === 'Post Writer');
    };
    const voorSchrijvers = await schrijvers();
    const voorModelUit = vrijgegeven();
    assert.ok(voorModelUit, 'positieve modelantwoorden passeren de gemeten providergrens');
    assert.equal(voorSchrijvers.length, 1);
    rem = new Promise(resolve => { door = resolve; });
    const beginAantal = model.verzoeken.length;
    const wachtend = a.api(M + 'agent', { agent: 'post', onderwerp: 'Bronrevisieproef', kern: 'Een tekst op de eerdere bron.' }, baas);
    wachtend.catch(() => {});
    await wachtOpWaarde(() => model.verzoeken.length > beginAantal, { ms: 20000, wat: 'wachtende schrijver op de eerste server' });
    const dossier = goed(await b.api(M + 'dossier', {}, ander));
    goed(await b.api(M + 'dossier/zet', { versie: dossier.versie, voice: { aanspreekvorm: 'je' },
      publiek: 'Een nieuw publiek', uitgangen: ['salon', 'website'] }, ander));
    door(); rem = null;
    const geweigerd = await wachtend;
    assert.equal(geweigerd.status, 403, JSON.stringify(geweigerd));
    assert.equal(vrijgegeven(), voorModelUit, 'ingetrokken bronantwoord verliet de provider');
    assert.deepEqual(await schrijvers(), voorSchrijvers, 'de oude modelafleiding is toch in PostgreSQL bewaard');
    for (const v of na) goed(await a.api(M + 'balie/beslis', { id: v.id, actie: 'goedkeuren', versie: v.versie }, collega));
    for (const gast of gasten) goed(await a.api('/api/partner/chat/send', {
      supplierCode: 'KIKUNOI', dept: 'Team', text: 'Mag ik daarnaast de ingrediënten weten?' }, gast));
    rem = new Promise(resolve => { door = resolve; });
    const beginProza = model.verzoeken.length;
    const proza = a.api(M + 'support/antwoorden', {}, baas); proza.catch(() => {});
    await wachtOpWaarde(() => model.verzoeken.length > beginProza, { ms: 20000, wat: 'wachtend afdelingsproza op de eerste server' });
    const nieuweOpzetten = (await vast()).filter(v => v.status === 'wacht');
    assert.equal(nieuweOpzetten.length, 3);
    const laatsteDossier = goed(await b.api(M + 'dossier', {}, ander));
    goed(await b.api(M + 'dossier/zet', { versie: laatsteDossier.versie, voice: { aanspreekvorm: 'u' },
      publiek: 'Opnieuw gewijzigd publiek', uitgangen: ['salon', 'website'] }, ander));
    door(); rem = null;
    const prozaAntwoord = await proza;
    assert.equal(vrijgegeven(), voorModelUit, 'ingetrokken afdelingsantwoord verliet de provider');
    const bewaard = (await vast()).filter(v => nieuweOpzetten.some(o => o.id === v.id));
    assert.deepEqual(bewaard, nieuweOpzetten, 'afdelingsproza bewaarde toch afleidingen van de vervangen dossierbron');
    assert.equal(prozaAntwoord.status, 403, JSON.stringify(prozaAntwoord));
    assert.match(prozaAntwoord.body.error, /bron gegevens|brongegevens/);


  } finally {
    if (door) door();
    for (const s of servers) stop(s.child || s);
    model.stop(); await pool.end().catch(() => {}); await pg.close().catch(() => {});
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
