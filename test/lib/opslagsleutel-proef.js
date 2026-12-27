/* Gereedschap voor test/opslagsleutel.test.js en test/opslagsleutel.pg.test.js: de
   kluis onder een gekozen sleutel, het kindproces dat de opslag vult en leest, het
   commando met zijn tabel, en de wedloop met een app die niet stilstaat. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');

const WORTEL = path.join(__dirname, '..', '..'), KLUIS = require.resolve('../../server/kluis');

/* kluis.js leest zijn sleutels bij het laden. De laatste die hier gemaakt wordt blijft
   geladen, en dat is dus de kluis waarmee de onderdelen van het commando werken. */
function kluisMet(sleutel, ring) {
  Object.assign(process.env, { RTG_ENC_KEY: sleutel, RTG_ENC_RING: ring || '' });
  delete require.cache[KLUIS];
  return require(KLUIS);
}

function kind(env, args) {
  const p = spawn(process.execPath, args, { cwd: WORTEL, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let uit = '', fout = '';
  p.stdout.on('data', d => { uit += d; }); p.stderr.on('data', d => { fout += d; });
  p.klaar = new Promise(r => p.on('close', (status, signaal) => r({ status, signaal, uit, fout })));
  return p;
}
// `wat` is vul of lees; `inhoud` is alles wat de eigen lezers teruggeven
async function rit(env, wat) {
  const r = await kind(env, ['test/lib/opslagsleutel-rit.js', wat]).klaar;
  return { ...r, inhoud: r.status === 0 ? JSON.parse(r.uit.trim().split('\n').pop()) : null };
}
// Het commando, met zijn laatste tabel als { plek: [huidig, oud, onversleuteld, onleesbaar] }.
async function opdracht(env, ...args) {
  const r = await kind(env, ['scripts/opslagsleutel.js', ...args]).klaar, plek = {};
  for (const regel of r.uit.slice(r.uit.lastIndexOf('  plek ')).split('\n').slice(1)) {
    const m = /^ {2}(\S.*?) +(\d+) +(\d+) +(\d+) +(\d+)$/.exec(regel);
    if (!m) break;
    plek[m[1]] = m.slice(2).map(Number);
  }
  return { ...r, plek, tekst: r.uit + r.fout };
}
const som = (r, i) => Object.values(r.plek).reduce((n, p) => n + p[i], 0);
async function wachtOp(wat, ms = 20000) {
  for (const tot = Date.now() + ms; !await wat();) {
    if (Date.now() > tot) throw new Error('duurt te lang');
    await new Promise(r => setTimeout(r, 10));
  }
}

/* DE WEDLOOP TUSSEN HET HERSLEUTELEN EN EEN APP DIE NIET STILSTAAT.

   `kant` is de verbinding van het commando zelf (scripts/lib/opslagsleutel-rijen.js),
   `app` een tweede verbinding met dezelfde database: (sql, waarden) => rijen. Direct
   nadat het commando een rij las, en dus voor zijn eigen UPDATE, schrijft de app daar
   iets anders in. Dat is echt een tweede verbinding met een eigen commit; alleen het
   moment ligt hier vast. De tabellen kv en tx_ledger zijn er en zijn leeg. */
async function wedloop({ kant, app, onderA, onderB }) {
  const rijen = require('../../scripts/lib/opslagsleutel-rijen');
  const kv = async key => (await app('SELECT val, ver FROM kv WHERE key=$1', [key]))[0];
  for (const key of ['a', 'b', 'c']) await app('INSERT INTO kv (key,val,ver) VALUES ($1,$2,0)', [key, onderA.versleutel('oud ' + key)]);
  await app('INSERT INTO kv (key,val,ver) VALUES ($1,$2,0)', ['rtfos', onderA.versleutel(JSON.stringify({ casussen: [{ id: 1, contact: onderA.versleutel('tel') }] }))]);
  for (let i = 100; i < 700; i++) await app('INSERT INTO tx_ledger (soort,ref,data) VALUES ($1,$2,$3)', ['orders', 'O' + i, onderA.versleutel('order ' + i)]);

  const nieuw = { b: onderB.versleutel('van de app'), O150: onderB.versleutel('order van de app'), O650: onderB.versleutel('ook van de app') };
  const lees = kant.lees;
  let schreef = 0;
  kant.lees = async (sql, p) => {
    const gelezen = await lees(sql, p);
    for (const r of gelezen) {
      if (r.key === 'b') { schreef++; await app('UPDATE kv SET val=$1 WHERE key=$2', [nieuw.b, 'b']); }
      if (nieuw[r.ref]) { schreef++; await app('UPDATE tx_ledger SET data=$1 WHERE ref=$2', [nieuw[r.ref], r.ref]); }
    }
    return gelezen;
  };
  const { tellingen } = await rijen.database(kant, 'x', { hersleutel: true, meld() {} });
  assert.equal(schreef, 3);

  assert.equal((await kv('b')).val, nieuw.b, 'de schrijfactie van de app is overschreven');
  for (const key of ['a', 'c']) {
    const r = await kv(key);
    assert.deepEqual([onderB.zegelstand(r.val), onderB.ontsleutel(r.val), Number(r.ver)], ['huidig', 'oud ' + key, 0]);
  }
  const rtfos = await kv('rtfos');
  assert.equal(onderB.zegelstand(JSON.parse(onderB.ontsleutel(rtfos.val)).casussen[0].contact), 'huidig');
  assert.ok(Number(rtfos.ver) > 0, 'een collectie met andere inhoud krijgt een nieuw versienummer, anders houdt een tweede server de oude');

  const boek = Object.fromEntries((await app('SELECT ref, data FROM tx_ledger')).map(r => [r.ref, r.data]));
  for (const ref of ['O150', 'O650']) assert.equal(boek[ref], nieuw[ref], ref + ' van de app is overschreven');
  assert.ok(Object.values(boek).every(v => onderB.zegelstand(v) === 'huidig'), 'niet elk brok van het grootboek is langs geweest');
  assert.equal(onderB.ontsleutel(boek.O699), 'order 699');

  const uit = Object.fromEntries(tellingen.map(t => [t.plek, [t.herzegeld, t.gemist]]));
  assert.deepEqual([uit['x kv'], uit['x kv: contact in hulpvragen'], uit['x tx_ledger']], [[3, 1], [1, 0], [598, 2]]);
}

module.exports = { kluisMet, kind, rit, opdracht, som, wachtOp, wedloop };
