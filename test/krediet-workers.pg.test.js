/* Twee ECHTE serverprocessen op een verse PostgreSQL, en een lid dat op beide tegelijk
   aflost. Het slot in kern/bank/krediet.js geldt binnen een proces; hier telt of de
   opslag de rest doet: rente een keer innen, en de lening loopt gelijk met het grootboek. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
const { vereist } = require('./infra');
const URL = process.env.DATABASE_URL || process.env.PG_URL;
const skip = vereist('pg', !!URL, 'vereist echte PostgreSQL voor twee bankservers');
const DAG = 86400000, HOOFDSOM = 1000000, DAGEN = 100, RONDES = 8;
const RENTE = Math.floor(HOOFDSOM * 700 * DAGEN / 3650000);

test('twee servers lossen tegelijk af: de rente gaat een keer van de rekening', { skip, timeout: 120000 }, async () => {
  const iso = await require('./lib/living-world-pg-database')(URL);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-krediet-'));
  const kluis = require('../server/kluis');
  const { Pool } = require('../server/pgwire');
  const pool = new Pool({ connectionString: iso.url, max: 1 });
  const workers = [];
  const env = { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', SMTP_URL: '', RTG_ENC_KEY: '',
    RTG_SIMULATIEBANK: '1', OFFICE_CODE: 'KANTOOR-KREDIET-1', STRIPE_SECRET_KEY: '', MOLLIE_API_KEY: '', ADYEN_API_KEY: '' };
  const start = async naam => { const w = await startServer({ env: { ...env, RTG_DATA_DIR: path.join(tmp, naam) } }); workers.push(w); return w; };
  const api = async (w, pad, body, token) => {
    const r = await fetch(w.base + '/api/' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000) });
    return { status: r.status, body: await r.json() };
  };
  const lees = async () => Object.fromEntries((await pool.query(
    "SELECT key,val FROM kv WHERE key IN ('bankregie','bankRekeningen','bankKredieten','bankSaldi','bankBoekingen') AND NOT weg")).rows
    .map(r => [r.key, JSON.parse(kluis.ontsleutel(r.val))]));
  try {
    /* Opzet: een lid met een rekening langs de gewone weg. Daarna, met de server dicht, komen er
       een proefvergunning en leningen van honderd dagen oud: daar kan een toets niet op wachten. */
    const op = await start('op');
    let token = (await api(op, 'login', { tier: 'business' })).body.token;
    const kantoor = (await api(op, 'office/login', { code: env.OFFICE_CODE })).body.token;
    await api(op, 'office/bank/leden', { aan: true, naam: 'RTG' }, kantoor);
    await api(op, 'bank/akkoord', {}, token);
    const rek = await api(op, 'bank/rekening/open', { soort: 'betaal', naam: 'Proef' }, token);
    const iban = (rek.body.rekening || rek.body).iban;
    assert.ok(iban, JSON.stringify(rek));
    await stop(op); workers.length = 0;
    const d = await lees();
    const toen = Date.now() - DAGEN * DAG - 3600000;
    const { codenaam } = Object.values(d.bankRekeningen).find(r => r.iban === iban);
    const kredieten = Array.from({ length: RONDES }, (_, i) => ({ id: 'KRPROEF' + i, iban, codenaam, bedragCenten: HOOFDSOM,
      restCenten: HOOFDSOM, looptijdMnd: 12, renteBp: 700, status: 'goedgekeurd', aangevraagd: toen, besluitAt: toen, renteAt: toen, renteStukjes: 0 }));
    d.bankregie.vergunning = { soort: 'bank', nummer: 'NL-TOETS-1', entiteit: 'RTG Bank N.V.', landen: ['NL'] };
    const saldi = d.bankSaldi || {}, som = HOOFDSOM * RONDES * 2;
    saldi[iban] = (saldi[iban] || 0) + som; saldi['extern:krediet'] = (saldi['extern:krediet'] || 0) - som;
    for (const [key, w] of [['bankregie', d.bankregie], ['bankKredieten', kredieten], ['bankSaldi', saldi]])
      await pool.query('INSERT INTO kv(key,val) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET val=excluded.val, weg=false', [key, JSON.stringify(w)]);

    const [a, b] = await Promise.all([start('a'), start('b')]);
    token = (await api(a, 'login', { tier: 'business' })).body.token;
    const tokenB = (await api(b, 'login', { tier: 'business' })).body.token;
    const ids = kredieten.map(k => k.id);
    const los = (w, tok, id) => api(w, 'bank/krediet/aflossing', { id, centen: 10000, idem: require('crypto').randomUUID() }, tok);
    const uitslag = ids.map(() => []);
    /* Eerst met honderd dagen rente open, daarna zonder: dan verandert alleen het saldo. */
    for (let ronde = 0; ronde < 2; ronde++) for (let i = 0; i < ids.length; i++)
      uitslag[i].push(...await Promise.all([los(a, token, ids[i]), los(b, tokenB, ids[i])]));
    const na = await lees();
    assert.ok(uitslag.flat().every(r => [200, 409].includes(r.status)), JSON.stringify(uitslag));
    /* Wie botst, doet de server zelf nog eens (server/db/herkans.js): het bewijs dat er iets te botsen viel, staat in zijn telling. */
    const over = await Promise.all([a, b].map(async w => (await (await fetch(w.base + '/api/ready')).json()).tweedeKans.gegeven));
    assert.ok(over[0] + over[1] > 0 || uitslag.flat().some(r => r.status === 409), 'de aflossingen liepen niet door elkaar; deze ronde bewijst niets');
    ids.forEach((id, i) => {
      const k = na.bankKredieten.find(x => x.id === id);
      const geboekt = soort => na.bankBoekingen.filter(r => r.soort === soort && r.oms.endsWith(id)).reduce((n, r) => n + r.centen, 0);
      const gelukt = uitslag[i].filter(r => r.status === 200).length;
      assert.ok(gelukt >= 1, 'minstens een aflossing hoort te lukken: ' + JSON.stringify(uitslag[i]));
      assert.equal(geboekt('kredietrente'), RENTE, 'de rente hoort precies een keer geboekt te zijn: ' + id);
      assert.equal(geboekt('aflossing'), 10000 * gelukt, 'elke gemelde aflossing staat in het grootboek, en geen andere: ' + id);
      assert.equal(k.restCenten, HOOFDSOM - 10000 * gelukt, 'de lening loopt gelijk met het grootboek: ' + id);
    });
    assert.equal(Object.values(na.bankSaldi).reduce((n, c) => n + c, 0), 0, 'alle saldi samen zijn nul');
  } finally {
    for (const w of workers) await stop(w);
    await pool.end(); await iso.close(); fs.rmSync(tmp, { recursive: true, force: true });
  }
});
