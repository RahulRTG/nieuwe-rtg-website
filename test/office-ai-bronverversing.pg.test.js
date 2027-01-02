'use strict';
/* Werkelijke Office-ingang, twee processen, geen Redis of snelle notificaties.
   De modelaanroep wacht terwijl een andere server de documentbron verandert. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop, wachtOpWaarde } = require('./helper');
const url = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!url, 'Office-brongezag tussen processen vereist PostgreSQL');

test('Office weigert gewijzigde modelbronnen tussen PostgreSQL-processen', { timeout: 90000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-office-bron-'));
  const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
  const pool = new Pool({ connectionString: iso.url, max: 1 });
  let a, b, pauze;
  const crypto = require('node:crypto'), geheim = crypto.randomBytes(32).toString('hex');
  const vault = crypto.randomBytes(32).toString('hex');
  const wrapper = path.join(tmp, 'zonder-notify.cjs');
  fs.writeFileSync(wrapper, [
    'const pg = require(' + JSON.stringify(require.resolve('../server/pg')) + '); const maak = pg.maakPg;',
    'pg.maakPg = (...args) => { const p = maak(...args), luister = p.luister; p.luister = () => luister(() => {}); return p; };',
    'require(' + JSON.stringify(require.resolve('../server/server')) + ');'
  ].join('\n'));
  const model = await require('./lib/modelserver')({ antwoord: () => 'PRIVE-MODELANTWOORD', denkt: () => pauze?.promise });
  // Een echte lokale child-processgrens; de fixture maakt geen menselijke stem.
  const spraak = path.join(tmp, 'spraak.cjs'), spraakBegonnen = path.join(tmp, 'spraak-begonnen');
  const spraakVrij = path.join(tmp, 'spraak-vrij');
  fs.writeFileSync(spraak, '#!' + process.execPath + '\n' + [
    'const fs = require("node:fs"); process.stdin.resume(); process.stdin.on("end", () => {',
    'fs.writeFileSync(' + JSON.stringify(spraakBegonnen) + ', ""); const timer = setInterval(() => {',
    'if (!fs.existsSync(' + JSON.stringify(spraakVrij) + ')) return; clearInterval(timer);',
    'const b = Buffer.alloc(46); b.write("RIFF"); b.writeUInt32LE(38,4); b.write("WAVEfmt ",8);',
    'b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(8000,24);',
    'b.writeUInt32LE(16000,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write("data",36);',
    'b.writeUInt32LE(2,40); process.stdout.end(b); }, 10); });'
  ].join('\n'), { mode: 0o700 });
  const start = naam => startServer({ ...(naam === 'b' ? { script: wrapper } : {}), env: {
    DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_POLL_MS: '3600000',
    RTG_DEMO: '1', RTG_ENC_KEY: '', RTG_SECRET_KEY: geheim, RTG_VAULT_KEY: vault,
    RTG_BEARER_RING: '', SMTP_URL: '', OFFICE_CODE: 'OFFICE-BRON-PROEF',
    RTG_DATA_DIR: path.join(tmp, naam), RTG_ESPEAK_NG_BIN: spraak, ...model.omgeving
  } });
  const post = async (server, pad, body, token) => {
    const r = await fetch(server.base + '/api/' + pad, { method: 'POST', headers: {
      'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
    }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const goed = r => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const opgeslagen = async () => {
    const { rows } = await pool.query("SELECT val FROM kv WHERE key = 'officeDocs' AND NOT weg");
    assert.equal(rows.length, 1);
    return JSON.parse(kluis.ontsleutel(rows[0].val));
  };
  try {
    a = await start('a');
    let ta = goed(await post(a, 'office/login', { code: 'OFFICE-BRON-PROEF' })).token;
    const gevallen = [
      ['classificatie', 'beheer', { classificatie: 'strikt' }],
      ['inhoud', 'bewaar', { inhoud: { tekst: 'NIEUWE-BRON' } }],
      ['verwijdering', 'weg', {}]
    ];
    const voorleesGevallen = gevallen.map(([naam, route, wijzig]) => [naam, route, wijzig]);
    for (const geval of [...gevallen, ...voorleesGevallen]) {
      const [naam] = geval;
      const id = goed(await post(a, 'office/kantoorpakket/maak', { soort: 'tekst', titel: naam }, ta)).id;
      goed(await post(a, 'office/kantoorpakket/bewaar', { id, inhoud: { tekst: 'PRIVE-BRON' } }, ta));
      geval.push(id);
    }
    const gezin = goed(await post(a, 'foundation/gezin/maak', { gezinsnaam: 'Office-proef', naam: 'Ouder', pin: '1234' }));
    const gezinsBody = { code: gezin.code, token: gezin.token };
    const gezinsDoc = goed(await post(a, 'rtf/kantoorpakket/maak', { ...gezinsBody, soort: 'tekst', titel: 'Gezinsbron' })).id;
    goed(await post(a, 'rtf/kantoorpakket/bewaar', { ...gezinsBody, id: gezinsDoc, inhoud: { tekst: 'PRIVE-GEZINSBRON' } }));
    let eigenaar = goed(await post(a, 'auth/login', { login: 'roellie.i@gmail.com', password: 'Imran' })).token;
    const medewerker = goed(await post(a, 'auth/register', { name: 'Werkplek Proef', email: 'werkplek-bron@rtg.test',
      phone: '+31612340000', password: 'Wachtwoord123', geboortedatum: '1990-05-20' }));
    const medewerkerKey = 'user-' + medewerker.state.user.id;
    goed(await post(a, 'werkplek/toegang-geef', { bedrijf: 'rtf', key: medewerkerKey }, eigenaar));
    const werkplekDoc = goed(await post(a, 'werkplek/kantoorpakket/maak', { bedrijf: 'rtf', soort: 'tekst', titel: 'Werkplekbron' }, medewerker.token)).id;
    goed(await post(a, 'werkplek/kantoorpakket/bewaar', { bedrijf: 'rtf', id: werkplekDoc, inhoud: { tekst: 'PRIVE-WERKPLEKBRON' } }, medewerker.token));
    // B krijgt eerst een geldige bron. De latere wijziging mag niet via
    // notificaties of de uurpoll in die oude verzoekkopie terechtkomen.
    b = await start('b');
    assert.notEqual(a.child.pid, b.child.pid);
    // De demo-seed van B roteert het eigenaarswachtwoord; neem daar de verse sessie.
    eigenaar = goed(await post(b, 'auth/login', { login: 'roellie.i@gmail.com', password: 'Imran' })).token;
    ta = goed(await post(a, 'office/login', { code: 'OFFICE-BRON-PROEF' })).token;
    const tb = goed(await post(b, 'office/login', { code: 'OFFICE-BRON-PROEF' })).token;
    assert.ok(ta && tb);
    for (const [naam, route, wijzig, id] of gevallen) await t.test(naam, async () => {
      const vraag = { id, opdracht: 'herschrijven', vraag: '' };
      const positief = goed(await post(b, 'office/kantoorpakket/ai', vraag, tb));
      assert.equal(positief.voorstel, 'PRIVE-MODELANTWOORD');
      const aantal = model.verzoeken.length;
      pauze = Promise.withResolvers();
      const bezig = post(b, 'office/kantoorpakket/ai', vraag, tb); bezig.catch(() => {});
      await wachtOpWaarde(() => model.verzoeken.length > aantal, { ms: 15000, wat: 'Office-model op server B' });
      goed(await post(a, 'office/kantoorpakket/' + route, { id, ...wijzig }, ta));
      const voor = await opgeslagen();
      pauze.resolve(); pauze = null;
      const uit = await bezig;
      assert.equal(uit.status, 403, JSON.stringify(uit));
      assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE|voorstel|werkkaart/);
      assert.deepEqual(await opgeslagen(), voor, 'oude modelaanvraag overschreef de actuele documentbron');
    });
    for (const opnieuw of [true, false]) await t.test('Werkplektoegang tijdens Office-modelantwoord: ' +
      (opnieuw ? 'intrekken en opnieuw toekennen' : 'intrekken'), async () => {
      const vraag = { bedrijf: 'rtf', id: werkplekDoc, opdracht: 'herschrijven' };
      assert.equal(goed(await post(b, 'werkplek/kantoorpakket/ai', vraag, medewerker.token)).voorstel, 'PRIVE-MODELANTWOORD');
      const aantal = model.verzoeken.length;
      pauze = Promise.withResolvers();
      const bezig = post(b, 'werkplek/kantoorpakket/ai', vraag, medewerker.token); bezig.catch(() => {});
      await wachtOpWaarde(() => model.verzoeken.length > aantal, { ms: 15000, wat: 'Werkplek Office-model op server B' });
      try {
        goed(await post(a, 'werkplek/toegang-weg', { bedrijf: 'rtf', key: medewerkerKey }, eigenaar));
        if (opnieuw) goed(await post(a, 'werkplek/toegang-geef', { bedrijf: 'rtf', key: medewerkerKey }, eigenaar));
        const voor = await opgeslagen();
        pauze.resolve(); pauze = null;
        const uit = await bezig;
        assert.equal(uit.status, 403, JSON.stringify(uit));
        assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE|voorstel|werkkaart/);
        assert.deepEqual(await opgeslagen(), voor, 'oude werkplekaanvraag veranderde de documenten');
      } finally { pauze?.resolve(); pauze = null; }
    });
    await t.test('Foundation-profielintrekking tijdens Office-modelantwoord', async () => {
      const vraag = { ...gezinsBody, id: gezinsDoc, opdracht: 'herschrijven' };
      assert.equal(goed(await post(b, 'rtf/kantoorpakket/ai', vraag)).voorstel, 'PRIVE-MODELANTWOORD');
      const aantal = model.verzoeken.length;
      pauze = Promise.withResolvers();
      const bezig = post(b, 'rtf/kantoorpakket/ai', vraag); bezig.catch(() => {});
      await wachtOpWaarde(() => model.verzoeken.length > aantal, { ms: 15000, wat: 'Foundation Office-model op server B' });
      assert.equal(goed(await post(a, 'foundation/gezin/sessie/intrek', gezinsBody)).gesloten, 1);
      const voor = await opgeslagen();
      pauze.resolve(); pauze = null;
      const uit = await bezig;
      assert.equal(uit.status, 403, JSON.stringify(uit));
      assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE|voorstel|werkkaart/);
      assert.deepEqual(await opgeslagen(), voor, 'ingetrokken gezinsaanvraag veranderde documentopslag');
    });
    for (const [naam, route, wijzig, id] of voorleesGevallen) await t.test('Voorlezen: ' + naam, async () => {
      const vraag = { id, opdracht: 'voorlezen', vraag: {} };
      fs.writeFileSync(spraakVrij, '');
      const positief = goed(await post(b, 'office/kantoorpakket/ai', vraag, tb));
      assert.match(positief.transcript, /PRIVE-BRON/); assert.ok(positief.audio.length > 40);
      fs.rmSync(spraakVrij); fs.rmSync(spraakBegonnen);
      const bezig = post(b, 'office/kantoorpakket/ai', vraag, tb); bezig.catch(() => {});
      try {
        await wachtOpWaarde(() => fs.existsSync(spraakBegonnen), { ms: 10000, wat: 'lokale voorlezer op server B' });
        goed(await post(a, 'office/kantoorpakket/' + route, { id, ...wijzig }, ta));
        const voor = await opgeslagen(); fs.writeFileSync(spraakVrij, '');
        const uit = await bezig; assert.equal(uit.status, 403, JSON.stringify(uit));
        assert.doesNotMatch(JSON.stringify(uit.body), /PRIVE|audio|transcript/);
        assert.deepEqual(await opgeslagen(), voor, 'oude voorleesaanvraag overschreef de actuele documentbron');
      } finally { fs.writeFileSync(spraakVrij, ''); await bezig; }
    });
  } finally {
    pauze?.resolve(); fs.writeFileSync(spraakVrij, '');
    await stop(a?.child); await stop(b?.child); model.stop();
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
