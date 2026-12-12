'use strict';
// Echte HTTP-routes en twee serverprocessen op één eigen PostgreSQL-database.
// Bewijst de contractverwijzing, niet de volledige werving- of loonketen.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto');
const { startServer, stopHard, wachtOpBestand, wachtOpWaarde } = require('./helper');
const source = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!source, 'Contract en dienstverband vereisen echte PostgreSQL');

test('arbeidscontract leest Concern over HTTP en PostgreSQL, ook na wijziging op een andere worker',
  { skip, timeout: 180000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(source);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-contract-concern-'));
    const { Pool } = require('../server/pgwire');
    const pool = new Pool({ connectionString: iso.url, max: 1 }), workers = [];
    const env = { DATABASE_URL: iso.url, PG_URL: '', RTG_STORE: 'postgres', REDIS_URL: '',
      RTG_ENC_KEY: '', SMTP_URL: '', RTG_OWNER_EMAIL: 'contract-owner@fixture.test',
      DEMO_PASS: 'ContractFixtureOnly123!', RTG_KLOK: '',
      RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'),
      RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex') };
    async function start(naam) {
      const w = await startServer({
        ...(naam === 'b' ? { script: path.join(__dirname, 'fixtures/contract-commit-barriere.cjs') } : {}),
        env: { ...env, RTG_DATA_DIR: path.join(tmp, naam), RTG_CONTRACT_COMMIT_BARRIER: tmp } });
      workers.push(w); return w;
    }
    async function api(w, p, body = {}, token) {
      const r = await fetch(w.base + '/api/' + p, { method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      return { status: r.status, body: await r.json() };
    }
    function ok(r) { assert.equal(r.status, 200, JSON.stringify(r)); return r.body; }
    async function raw() {
      const { rows } = await pool.query("SELECT val FROM kv WHERE key='werkruimtes' AND NOT weg");
      return rows.length ? JSON.parse(rows[0].val) : {};
    }
    const datum = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    try {
      const a = await start('a'), b = await start('b');
      // Twee demo-workers kunnen tijdens bootstrap dezelfde eigenaarsrij bijwerken.
      // Alleen die expliciete login-race mag opnieuw; normale accountfouten blijven fouten.
      const owner = ok(await require('./lib/login-na-demoherstart')(() =>
        api(a, 'auth/login', { login: env.RTG_OWNER_EMAIL, password: env.DEMO_PASS }))).token;
      const email = 'contract-lid@fixture.test', password = 'ContractLidFixture123!';
      const nieuw = ok(await api(a, 'auth/register', { name: 'Contractlid', email,
        phone: '0612345678', password, geboortedatum: '1985-05-05' }));
      const me = ok(await api(a, 'auth/me', {}, nieuw.token));
      // Expliciete bestaande betaalpasfixture, uitsluitend in de vers aangemaakte
      // testdatabase. Registratie zelf blijft guest; dit is geen betaalbewijs.
      assert.equal(me.user.tier, 'guest');
      await pool.query("UPDATE users SET tier='rtg' WHERE id=$1", [me.user.id]);
      const member = ok(await api(a, 'auth/login', { login: email, password })).token;
      const persoon = ok(await api(a, 'auth/me', {}, member)).user.codename;
      const workspace = ok(await api(a, 'bedrijf/werkruimte/maak', { naam: 'Contractproef BV' }));
      const beheer = { werkruimte: workspace.werkruimte, beheerToken: workspace.beheerToken };
      async function lid(naam, rollen, token) {
        const l = ok(await api(a, 'bedrijf/lid/aanmeld', { werkruimte: beheer.werkruimte, naam }));
        ok(await api(a, 'bedrijf/lid/besluit', { ...beheer, lidId: l.lidId, akkoord: true }));
        ok(await api(a, 'bedrijf/lid/rollen', { ...beheer, lidId: l.lidId, rollen }));
        const auth = { werkruimte: beheer.werkruimte, lidToken: l.lidToken };
        ok(await api(a, 'bedrijf/lid/koppel', auth, token));
        return { auth, id: l.lidId };
      }
      const directie = await lid('Directie', ['directie'], owner);
      const medewerker = await lid('Contractlid', [], member);
      const ent = ok(await api(a, 'concern/entiteit/nieuw', { naam: 'Contractproef BV', land: 'NL', rechtsvorm: 'bv' }, owner)).entiteit.id;
      const ander = ok(await api(a, 'concern/entiteit/nieuw', { naam: 'Andere BV', land: 'NL', rechtsvorm: 'bv' }, owner)).entiteit.id;
      ok(await api(a, 'bedrijf/werkruimte/entiteit', { ...directie.auth, entiteitId: ent }));
      async function employment(entiteit, wie, rol) {
        return ok(await api(a, 'concern/mens/nieuw', { entiteit, persoon: wie, rol, van: datum(-10) }, owner)).employment.id;
      }
      const eigen = await employment(ent, persoon, 'Medewerker');
      const vreemd = await employment(ander, persoon, 'Medewerker');
      const foutPersoon = await employment(ent, 'Andere codenaam', 'Collega');
      const voorstel = { ...directie.auth, titel: 'Arbeidsafspraak', wederpartij: 'Contractlid',
        soort: 'arbeid', medewerkerId: medewerker.id, employmentId: eigen, begint: datum(-10) };
      const opgeslagen = ok(await api(a, 'bedrijf/contract/zet', voorstel)).contract;
      const lijst = () => api(b, 'bedrijf/contracten', directie.auth);
      const gelezen = ok(await lijst()).contracten.find(c => c.id === opgeslagen.id);
      assert.ok(gelezen, 'de andere worker leest het zojuist bevestigde contract zonder pollvertraging');
      assert.equal(gelezen.voorwaarden.medewerkerId, medewerker.id);
      assert.equal(gelezen.voorwaarden.employmentId, eigen);
      assert.ok(gelezen.voorwaardenVersie);
      const teken = (id, versie, partij = 'wij') => api(b, 'bedrijf/contract/teken', {
        ...directie.auth, contractId: id, naam: 'Bevestiger', partij, voorwaardenVersie: versie });
      await t.test('verkeerde persoon, entiteit en onbevoegd lid schrijven niets', async () => {
        const voor = await raw();
        for (const employmentId of [vreemd, foutPersoon, 'onbekend'])
          assert.equal((await api(b, 'bedrijf/contract/zet', { ...voorstel, employmentId })).status, 404);
        assert.equal((await api(b, 'bedrijf/contract/zet', { ...voorstel, ...medewerker.auth })).status, 403);
        assert.deepEqual(await raw(), voor);
      });
      await t.test('gelezen voorwaarden worden duurzaam ondertekend zonder roltoekenning', async () => {
        const voor = await raw(), rollen = voor[beheer.werkruimte].leden[medewerker.id].rollen;
        assert.equal((await teken(opgeslagen.id, 'oude-versie')).status, 409);
        assert.deepEqual(await raw(), voor);
        const ja = ok(await teken(opgeslagen.id, gelezen.voorwaardenVersie));
        assert.equal(ja.contract.handtekeningen.length, 1);
        const na = await raw();
        assert.equal(na[beheer.werkruimte].contracten[opgeslagen.id].handtekeningen[0].voorwaardenVersie,
          gelezen.voorwaardenVersie);
        assert.deepEqual(na[beheer.werkruimte].leden[medewerker.id].rollen, rollen);
      });
      await t.test('beëindiging tussen routecontrole en commit weigert de hele handtekening', async () => {
        const employmentId = await employment(ent, persoon, 'Gelijktijdige afspraak');
        const concept = ok(await api(a, 'bedrijf/contract/zet', {
          ...voorstel, employmentId, titel: 'Gelijktijdige afspraak' })).contract;
        const gezien = ok(await lijst()).contracten.find(c => c.id === concept.id);
        const voor = await raw();
        fs.writeFileSync(path.join(tmp, 'arm'), '');
        const antwoord = teken(concept.id, gezien.voorwaardenVersie);
        try {
          await wachtOpBestand(tmp, naam => naam === 'gelezen', {
            ms: 10000, wat: 'worker B aan de echte commitgrens' });
          ok(await api(a, 'concern/mens/uitdienst', { employment: employmentId, per: datum(-1) }, owner));
        } finally { fs.writeFileSync(path.join(tmp, 'vrij'), ''); }
        const nee = await antwoord;
        assert.equal(nee.status, 409, 'een eerder geldige lezing mag na beëindiging geen handtekening committen');
        assert.deepEqual(await raw(), voor, 'ook status, rollen en contractjournaal blijven ongewijzigd');
        const retry = await teken(concept.id, gezien.voorwaardenVersie);
        assert.equal(retry.status, 409); assert.match(retry.body.error, /beëindigd/);
      });
      await t.test('echte SQL-schrijffout rolt alles terug; retry op de andere worker tekent precies eenmaal', async () => {
        const concept = ok(await api(a, 'bedrijf/contract/zet', { ...voorstel, titel: 'Opslagfout afspraak' })).contract;
        const gezien = ok(await lijst()).contracten.find(c => c.id === concept.id), voor = await raw();
        await pool.query(`CREATE FUNCTION weiger_contract() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN RAISE EXCEPTION 'opzettelijke contractopslagfout'; END $$`);
        await pool.query(`CREATE TRIGGER contract_schrijffout BEFORE INSERT OR UPDATE ON kv
          FOR EACH ROW WHEN (NEW.key = 'werkruimtes') EXECUTE FUNCTION weiger_contract()`);
        try {
          const nee = await teken(concept.id, gezien.voorwaardenVersie);
          assert.equal(nee.status, 503, JSON.stringify(nee));
          assert.deepEqual(await raw(), voor, 'mislukte commit laat geen handtekening, status of journaal achter');
        } finally {
          await pool.query('DROP TRIGGER contract_schrijffout ON kv');
          await pool.query('DROP FUNCTION weiger_contract()');
        }
        const body = { ...directie.auth, contractId: concept.id, naam: 'Bevestiger',
          partij: 'wij', voorwaardenVersie: gezien.voorwaardenVersie };
        const ja = ok(await api(a, 'bedrijf/contract/teken', body));
        assert.equal(ja.contract.handtekeningen.length, 1);
        assert.equal((await api(a, 'bedrijf/contract/teken', body)).status, 409);
        const na = await raw();
        assert.equal(na[beheer.werkruimte].contracten[concept.id].handtekeningen.length, 1);
        assert.deepEqual(na[beheer.werkruimte].leden[medewerker.id].rollen,
          voor[beheer.werkruimte].leden[medewerker.id].rollen);
        await wachtOpWaarde(async () => (await fetch(b.base + '/api/ready')).status === 200, {
          ms: 10000, stap: 50, wat: 'worker B hersteld na het opheffen van de opslagfout' });
      });
      await t.test('beëindiging op worker A blokkeert de eerder gelezen keuze op worker B en na herstart', async () => {
        const concept = ok(await api(a, 'bedrijf/contract/zet', { ...voorstel, titel: 'Tweede afspraak' })).contract;
        const gezien = ok(await lijst()).contracten.find(c => c.id === concept.id);
        ok(await api(a, 'concern/mens/uitdienst', { employment: eigen, per: datum(-1) }, owner));
        const voor = await raw();
        const nee = await teken(concept.id, gezien.voorwaardenVersie);
        assert.equal(nee.status, 409, JSON.stringify(nee)); assert.match(nee.body.error, /beëindigd/);
        assert.deepEqual(await raw(), voor, 'geen handtekening, status, rol of journaal na afwijzing');
        await stopHard(b.child);
        const c = await start('herstart');
        const na = await api(c, 'bedrijf/contract/teken', { ...directie.auth, contractId: concept.id,
          naam: 'Bevestiger', partij: 'wij', voorwaardenVersie: gezien.voorwaardenVersie });
        assert.equal(na.status, 409, JSON.stringify(na)); assert.match(na.body.error, /beëindigd/);
        assert.deepEqual(await raw(), voor);
      });
    } finally {
      for (const w of workers) await stopHard(w.child);
      await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
