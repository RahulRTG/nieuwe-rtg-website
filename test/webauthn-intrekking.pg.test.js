'use strict';
/* Twee processen, echte authenticator en PostgreSQL. Pauzeren gebeurt na
   verificatie en vóór de collectietransactie; er wordt geen verifier vervangen. */
if (process.env.RTG_PASSKEY_PG_WORKER === '1') {
  const pg = require('../server/pg').maakPg({ url: process.env.DATABASE_URL,
    merge3: require('../server/db/merge').merge3, kluis: require('../server/kluis'), log: { warn() {} } });
  const db = { data: {}, writable: true }, users = { 7: { id: 7, codename: 'Zeven' }, 8: { id: 8, codename: 'Acht' } };
  let pauze = false, verder;
  async function bewerkCollectie(k, fn, opties) {
    if (pauze) {
      pauze = false;
      await new Promise(resolve => { verder = resolve; process.send({ fase: 'voor-commit' }); });
    }
    return pg.bewerkCollectie(k, db.data, fn, null, opties);
  }
  const k = require('../server/kern/webauthn').maakWebauthn({ db, bewerkCollectie, schoon: String,
    accounts: { getUserById: id => users[id] || null, findByLogin: () => null } });
  process.on('message', async m => {
    try {
      let uit;
      const u = users[m.userId || 7], poort = m.weg === 'pin' ? k.pinBeveiliging : k.zwaarBeveiliging;
      const actie = m.weg === 'pin' ? 'rtg-pin-vernieuw' : 'passkey-weg';
      if (m.op === 'schema') uit = await pg.schema();
      if (m.op === 'ververs') uit = await bewerkCollectie({ webauthn: 'kaart' }, () => true);
      if (m.op === 'regOpties') uit = await k.webauthnRegOpties(u, 'rtg.test', 'ledensessie:proef');
      if (m.op === 'registreer') uit = await k.webauthnRegMaak(u, m.antwoord, 'Proefsleutel', 'https://rtg.test', 'rtg.test', 'ledensessie:proef');
      if (m.op === 'opties') uit = m.weg === 'login' ? await k.webauthnLoginOpties('', 'rtg.test') :
        m.weg === 'stapop' ? await k.webauthnStapOpOpties(u, 'rtg.test', 'concrete-handeling') :
          await poort.opties(u, actie, 'eigen-sessie', 'rtg.test');
      if (m.op === 'verifieer') {
        pauze = !!m.pauze;
        uit = m.weg === 'login' ? await k.webauthnLoginMaak('', m.ceremonie, m.antwoord, 'https://rtg.test', 'rtg.test') :
          m.weg === 'stapop' ? await k.webauthnStapOpMaak(u, m.ceremonie, m.antwoord, 'https://rtg.test', 'rtg.test', 'concrete-handeling') :
            await poort.maak(u, actie, 'eigen-sessie', m.ceremonie, m.antwoord, 'https://rtg.test', 'rtg.test');
      }
      if (m.op === 'hervat') { verder(); verder = null; uit = true; }
      if (m.op === 'weg') uit = await k.webauthnWeg(u, m.id);
      if (m.op === 'stand') uit = await bewerkCollectie({ webauthn: 'kaart' }, s => Object.values(s.webauthn).flat().map(c => ({ id: c.id, counter: c.counter })));
      if (m.op === 'sluit') { await pg.sluit(); process.send({ nummer: m.nummer, uit: true }, () => process.disconnect()); return; }
      process.send({ nummer: m.nummer, uit });
    } catch (e) { process.send({ nummer: m.nummer, fout: e.message }); }
  });
} else {
  const test = require('node:test'), assert = require('node:assert/strict'), { fork } = require('node:child_process');
  const { maakAuthenticator, b64u } = require('./webauthn-authenticator');
  const url = process.env.DATABASE_URL || process.env.PG_URL;
  require('./infra').verplicht('pg', !!url, 'passkey-intrekking vereist PostgreSQL');
  test('passkeyvrijgave herleest na intrekking op een ander proces; registratie blijft wereldwijd uniek', { timeout: 60000 }, async t => {
    const iso = await require('./lib/living-world-pg-database')(url), workers = [];
    function worker() {
      const p = fork(__filename, [], { env: { ...process.env, DATABASE_URL: iso.url, RTG_PASSKEY_PG_WORKER: '1' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      const pending = new Map(); let teller = 0, wachtOpCommit;
      p.stderr.on('data', () => {});
      p.on('message', m => {
        if (m.fase === 'voor-commit') { wachtOpCommit?.(); wachtOpCommit = null; return; }
        const r = pending.get(m.nummer); if (!r) return;
        pending.delete(m.nummer); m.fout ? r.reject(new Error(m.fout)) : r.resolve(m.uit);
      });
      p.on('exit', code => { for (const r of pending.values()) r.reject(new Error('PG-werkproces gesloten: ' + code)); pending.clear(); });
      const call = (op, body = {}) => new Promise((resolve, reject) => {
        const nummer = ++teller; pending.set(nummer, { resolve, reject });
        p.send({ nummer, op, ...body }, e => { if (e) { pending.delete(nummer); reject(e); } });
      });
      const w = { p, call, wacht: () => new Promise((resolve, reject) => {
        const grens = setTimeout(() => reject(Error('Geen credentialcommit bereikt')), 5000);
        wachtOpCommit = () => { clearTimeout(grens); resolve(); };
      }) }; workers.push(w); return w;
    }
    const a = worker(), b = worker();
    try {
      await a.call('schema');
      for (const weg of ['login', 'stapop', 'pin', 'zwaar']) await t.test(weg, async () => {
        const auth = maakAuthenticator('rtg.test'), reg = await a.call('regOpties');
        auth.gebruiker = reg.opties.user.id;
        assert.equal((await a.call('registreer', { antwoord: auth.registratieAntwoord(reg.opties.challenge, 'https://rtg.test') })).ok, true);
        await b.call('ververs');
        const geldig = await b.call('opties', { weg });
        assert.equal((await b.call('verifieer', { weg, ceremonie: geldig.ceremonie,
          antwoord: auth.loginAntwoord(geldig.opties.challenge, 'https://rtg.test', 1, { gebruiker: auth.gebruiker }) })).ok, true,
        'dezelfde ceremonie werkt zolang de credential actueel is');
        const start = await b.call('opties', { weg });
        const antwoord = auth.loginAntwoord(start.opties.challenge, 'https://rtg.test', 2, { gebruiker: auth.gebruiker });
        const wacht = b.wacht();
        const lopend = b.call('verifieer', { weg, ceremonie: start.ceremonie, antwoord, pauze: true });
        await wacht;
        assert.equal((await a.call('weg', { id: b64u(auth.credId) })).ok, true);
        await b.call('hervat');
        const uit = await lopend;
        assert.equal(uit.status, 401); assert.equal(uit.ok, undefined);
        assert.deepEqual(await a.call('stand'), [], 'de intrekking blijft duurzaam staan');
      });
      await t.test('een opnieuw geregistreerde sleutel herstelt geen lopende oude ceremonie', async () => {
        const auth = maakAuthenticator('rtg.test');
        async function registreer() {
          const r = await a.call('regOpties'); auth.gebruiker = r.opties.user.id;
          assert.equal((await a.call('registreer', { antwoord: auth.registratieAntwoord(r.opties.challenge, 'https://rtg.test') })).ok, true);
        }
        await registreer(); await b.call('ververs');
        const start = await b.call('opties', { weg: 'login' }), wacht = b.wacht();
        const lopend = b.call('verifieer', { weg: 'login', ceremonie: start.ceremonie, pauze: true,
          antwoord: auth.loginAntwoord(start.opties.challenge, 'https://rtg.test', 1, { gebruiker: auth.gebruiker }) });
        await wacht;
        await a.call('weg', { id: b64u(auth.credId) });
        await registreer();
        await b.call('hervat');
        assert.equal((await lopend).status, 401);
        const stand = await a.call('stand');
        assert.equal(stand.length, 1); assert.equal(stand[0].counter, 0);
        await a.call('weg', { id: b64u(auth.credId) });
      });
      await t.test('gelijktijdige registratie van dezelfde credential aan twee accounts', async () => {
        const auth = maakAuthenticator('rtg.test');
        const [x, y] = await Promise.all([a.call('regOpties'), b.call('regOpties', { userId: 8 })]);
        const uit = await Promise.all([a.call('registreer', { antwoord: auth.registratieAntwoord(x.opties.challenge, 'https://rtg.test') }),
          b.call('registreer', { userId: 8, antwoord: auth.registratieAntwoord(y.opties.challenge, 'https://rtg.test') })]);
        assert.deepEqual(uit.map(r => r.status).sort(), [200, 409]);
        assert.equal((await a.call('stand')).length, 1);
      });
    } finally {
      await Promise.allSettled(workers.map(async w => {
        if (w.p.connected) await w.call('sluit');
        if (w.p.exitCode === null) await new Promise(resolve => w.p.once('exit', resolve));
      }));
      await iso.close();
    }
  });
}
