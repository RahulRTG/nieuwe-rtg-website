/* BEWIJS: echte tijdelijke SQLite, collectiepoort, boekingsindex en Vakwerk.
   IPC stuurt twee lokale processen; Pay wordt alleen op zijn eerste aanroep
   tegengehouden. Geen provider-, HTTP-, PostgreSQL- of productieclusterbewijs.
   Een verse worker leest de claim na SIGKILL; een COMMIT-fout test rollback. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');
const KIND = '--betaalclaim-kind';
async function kind(rol, datum) {
  const opslag = require('../server/db'), { db } = opslag;
  if (rol === 'seed') {
    db.data = {};
    await opslag.bewerkCollectie({ suppliers: 'lijst', boekingen: 'lijst', payIdem: 'kaart', payIdemAfdruk: 'kaart' }, w => {
      w.suppliers.push({ code: 'CLAIM', name: 'Claimzaak', type: 'wellness', settings: { ordersOpen: true },
        services: [{ id: 'uur', name: 'Behandeling', price: 20, duurMin: 60 }],
        vakUren: { dagen: Array(7).fill(true), van: '09:00', tot: '10:00', capaciteit: 1 } });
      for (const ref of ['A', 'B']) w.boekingen.push({ ref, supplierCode: 'CLAIM', supplierName: 'Claimzaak',
        customerKey: 'lid:' + ref, customerTier: 'rtg', customerCodename: ref,
        service: { id: 'uur', name: 'Behandeling', price: 20, duurMin: 60 }, price: 20,
        wanneer: datum + ' 09:00', betaalMoment: 'vooraf', status: 'wacht-op-betaling', paid: false, at: new Date().toISOString() });
    }, { duurzaam: true });
    return { ok: true };
  }
  opslag.load();
  const findSupplier = code => db.data.suppliers.find(s => s.code === code);
  const vak = require('../server/kern/vakwerk').maakVakwerk({ db, save: opslag.save, crypto,
    bewerkCollectie: opslag.bewerkCollectie, findSupplier, boekingenVanZaak: opslag.boekingenVanZaak,
    ordersVanZaak: () => [] }).vakwerk;
  const stand = () => ({ tijden: vak.slots('CLAIM', 'uur', datum).tijden,
    boekingen: JSON.parse(JSON.stringify(db.data.boekingen)) });
  const pay = require('../server/kern/pay/zaakbetaling')({ schoon: x => x, d: () => db.data });
  let payAantal = 0;
  pay.betaalZaak = async () => {
    payAantal++;
    assert.equal(rol, 'A', 'geen nieuwe Pay-aanroep door een achterlopende of herstellende worker');
    process.send({ soort: 'pay-wacht', stand: stand() });
    process.on('message', () => {}); // houd de gecontroleerde IPC-grens open
    await new Promise(() => {}); // uitsluitend deze worker wordt door de parent gedood
  };
  const liveCodename = s => s.key.slice(4);
  const facturatie = require('../server/kern/facturatie').maakFacturatie({ db, save: opslag.save, crypto,
    findSupplier, bewerkCollectie: opslag.bewerkCollectie });
  const boekingFactuur = require('../server/kern/lidacties/factuur').maakBoekingFactuur(facturatie, { crypto, pay,
    liveCodename, bewerkCollectie: opslag.bewerkCollectie });
  const betaal = require('../server/kern/lidacties/boekingen')({
    db, pay, vakwerk: vak, bewerkCollectie: opslag.bewerkCollectie, store: 'sqlite', findSupplier,
    liveCodename, boekingFactuur, pasTegoedToe: () => 0, ledenvoordeelVoor: () => 0,
    herstelTegoed() {}, boekingMetRef: opslag.boekingMetRef
  }).betaalBoekingVoor;
  if (rol === 'herstart') {
    const voor = stand();
    const r = await betaal({ key: 'lid:A', tier: 'rtg' }, { ref: 'A' }, { actueel: () => true });
    return { voor, r, payAantal, na: stand() };
  }
  if (rol === 'rollback') {
    const { DatabaseSync } = require('node:sqlite');
    const lezer = new DatabaseSync(path.join(process.env.RTG_DATA_DIR, 'store.db'), { readOnly: true });
    const lees = () => ({ ...lezer.prepare('SELECT val,ver,deleted FROM kv WHERE key=?').get('boekingen') });
    const sqlVoor = lees(), ramVoor = stand(), exec = DatabaseSync.prototype.exec;
    let geraakt = false;
    DatabaseSync.prototype.exec = function(sql) {
      if (sql === 'COMMIT' && !geraakt) { geraakt = true; throw Error('proef: claimcommit geweigerd'); }
      return exec.call(this, sql);
    };
    try { await assert.rejects(betaal({ key: 'lid:A', tier: 'rtg' }, { ref: 'A' }, { actueel: () => true }), /claimcommit geweigerd/); }
    finally { DatabaseSync.prototype.exec = exec; }
    assert.equal(geraakt, true); assert.equal(payAantal, 0);
    assert.deepEqual(stand(), ramVoor); assert.deepEqual(lees(), sqlVoor);
    lezer.close(); return { geraakt, payAantal, stand: stand() };
  }
  const opdracht = new Promise(resolve => process.once('message', m => { assert.equal(m, 'betaal'); resolve(); }));
  process.send({ soort: 'gelezen', stand: stand() });
  await opdracht;
  const voor = stand();
  const r = await betaal({ key: 'lid:' + rol, tier: 'rtg' }, { ref: rol }, { actueel: () => true });
  return { voor, r, payAantal, na: stand() };
}
if (process.argv[2] === KIND) {
  kind(process.argv[3], process.argv[4]).then(uit => process.send({ soort: 'klaar', uit }, () => process.disconnect()),
    e => { console.error(e.stack); process.exitCode = 1; process.disconnect(); });
} else {
  const test = require('node:test');
  function start(t, rol, env, datum) {
    const child = fork(__filename, [KIND, rol, datum], { env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let tekst = '', einde = false; const rijen = [], wacht = [];
    child.stdout.on('data', x => { tekst += x; }); child.stderr.on('data', x => { tekst += x; });
    child.on('message', r => {
      const i = wacht.findIndex(x => x.soort === r.soort);
      if (i < 0) rijen.push(r); else wacht.splice(i, 1)[0].resolve(r);
    });
    child.on('exit', (code, signal) => { einde = true; for (const w of wacht.splice(0)) w.reject(Error('Worker eindigde: ' + code + '/' + signal + '\n' + tekst)); });
    const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
    t.after(() => { clearTimeout(timer); if (!einde) child.kill('SIGKILL'); });
    const bericht = soort => {
      const i = rijen.findIndex(r => r.soort === soort);
      if (i >= 0) return Promise.resolve(rijen.splice(i, 1)[0]);
      if (einde) return Promise.reject(Error(tekst));
      return new Promise((resolve, reject) => wacht.push({ soort, resolve, reject }));
    };
    return { bericht, klaar: async () => (await bericht('klaar')).uit,
      stuur: m => child.send(m), dood: () => new Promise(resolve => { child.once('exit', resolve); child.kill('SIGKILL'); }) };
  }
  function fixture(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-betaalclaim-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return { env: { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: dir, NODE_ENV: 'test', NODE_NO_WARNINGS: '1' },
      datum: new Date(Date.now() + 100 * 864e5).toISOString().slice(0, 10) };
  }
  test('Agenda: duurzame claim sluit laatste uur voor achterlopende worker en overleeft kill vóór Pay-uitkomst', { timeout: 30000 }, async t => {
    const { env, datum } = fixture(t);
    await start(t, 'seed', env, datum).klaar();
    const a = start(t, 'A', env, datum), b = start(t, 'B', env, datum);
    const gelezen = await Promise.all([a.bericht('gelezen'), b.bericht('gelezen')]);
    for (const r of gelezen) assert.deepEqual(r.stand.tijden, ['09:00']);
    a.stuur('betaal');
    const wacht = await a.bericht('pay-wacht');
    assert.equal(wacht.stand.boekingen.find(x => x.ref === 'A').betaalClaim.fase, 'betaling');
    b.stuur('betaal'); const tweede = await b.klaar();
    assert.deepEqual(tweede.voor.tijden, ['09:00'], 'de tweede RAM-cache is aantoonbaar achterlopend');
    assert.equal(tweede.r.status, 409); assert.equal(tweede.payAantal, 0);
    assert.deepEqual(tweede.na.tijden, [], 'de echte collectiepoort leest de vastgelegde claim');
    await a.dood();
    const vers = await start(t, 'herstart', env, datum).klaar();
    assert.deepEqual(vers.voor.tijden, []); assert.equal(vers.r.status, 503); assert.equal(vers.payAantal, 0);
    assert.deepEqual(vers.na, vers.voor, 'onbekende afloop geeft geen tweede poging of tijdgestuurde vrijgave');
    assert.equal(vers.na.boekingen.find(x => x.ref === 'A').paid, false);
  });
  test('Agenda: geweigerde fysieke claimcommit bereikt Pay niet en laat RAM en KV intact', { timeout: 30000 }, async t => {
    const { env, datum } = fixture(t);
    await start(t, 'seed', env, datum).klaar();
    const r = await start(t, 'rollback', env, datum).klaar();
    assert.equal(r.geraakt, true); assert.equal(r.payAantal, 0); assert.deepEqual(r.stand.tijden, ['09:00']);
  });
}
