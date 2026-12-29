/* Echte, bron/binarygebonden Rust-motor met wegwerpgeld. Geen providerclaim.
   Bewijst twee huidige regels in één gereed bevonden logische bron. Een clone
   met dezelfde genesis/revisie blijft ononderscheidbaar; geen restorecontinuïteit,
   exclusieve leider, historische ontvangstbinding of finalisatiebewijs.
   Vereist root-buildbewijs via RTG_TOETS_MOTOR_{BRON,BIN}_SHA256; bouwt niets. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { startEchteMotor, motorBronAfdruk } = require('./lib/echte-motor');
const maakPay = require('../server/kern/pay/motorklant');
const GENESIS = 'g-' + '16'.repeat(16), ANDER = 'g-' + '27'.repeat(16), TOKEN = 'paar-bron-proeftoken';
const key = k => 'pay-stap:' + k.repeat(64);
const bewegingen = () => [
  { economischeSleutel: key('1'), van: 'partner:zaak', naar: 'lid:A', centen: 250, soort: 'terug', ref: 'ref-paar' },
  { economischeSleutel: key('2'), van: 'partner:zaak', naar: 'rtg:kosten', centen: 25, soort: 'terug', ref: 'ref-paar' }
];
const opties = extra => ({ bronProef: true, genesisId: GENESIS, token: TOKEN, ...extra });
function client(m) {
  const waarden = { RTG_RUST_ALLES_UIT: '0', RTG_MOTOR_GELD: 'motor', RTG_MOTOR_GELD_URL: m.url,
    RTG_MOTOR_TOKEN: TOKEN, RTG_MOTOR_GELD_TIMEOUT: '2000' };
  const oud = Object.fromEntries(Object.keys(waarden).map(k => [k, process.env[k]]));
  try { Object.assign(process.env, waarden); return maakPay(); }
  finally { for (const [k, v] of Object.entries(oud)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
}
async function boek(m, b) {
  const { economischeSleutel, ...rest } = b;
  const r = await m.boekguard({ ...rest, idem: economischeSleutel, oms: 'echte paarbronproef' });
  assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.body.ok, true);
  return { ...b, boekingId: r.body.boeking.id };
}
async function seed(m, centen = 275) {
  await boek(m, { economischeSleutel: key('3'), van: 'extern:oplaad', naar: 'partner:zaak',
    centen, soort: 'oplaad', ref: 'start-paar' });
}
async function beide(m) {
  await seed(m); const regels = [];
  for (const b of bewegingen()) regels.push(await boek(m, b));
  return { genesisId: m.genesisId, boekingen: regels };
}
function onbevestigd(r, status) {
  assert.equal(r.onbekend, true, JSON.stringify(r)); assert.notEqual(r.ok, true);
  assert.equal(r.boekingen, undefined); if (status !== undefined) assert.equal(r.status, status);
}
// Afzonderlijke Node-processen lezen alleen via de pure client: geen JS-db,
// savefunctie, geldwriter of saldo/spiegel-API is aan deze lezers gemonteerd.
function kindLezer(m, verwachting) {
  const bron = `const c=require(process.argv[1])();
    c.boekPaarBekend(JSON.parse(process.argv[2])).then(r=>process.stdout.write(JSON.stringify(r)))
      .catch(e=>{console.error(e);process.exitCode=1;});`;
  return new Promise((ok, fout) => {
    const kind = spawn(process.execPath, ['-e', bron, path.resolve(__dirname, '../server/kern/pay/motorklant.js'), JSON.stringify(verwachting)], {
      env: { ...process.env, RTG_RUST_ALLES_UIT: '0', RTG_MOTOR_GELD: 'motor', RTG_MOTOR_GELD_URL: m.url,
        RTG_MOTOR_TOKEN: TOKEN, RTG_MOTOR_GELD_TIMEOUT: '2000' }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let uit = '', err = ''; const timer = setTimeout(() => kind.kill('SIGKILL'), 10000);
    kind.stdout.on('data', b => { uit += b; }); kind.stderr.on('data', b => { err += b; });
    kind.once('error', e => { clearTimeout(timer); fout(e); });
    kind.once('close', code => {
      clearTimeout(timer);
      if (code !== 0) return fout(Error('Node-paarlezer stopte: ' + code + ' ' + err));
      try { ok(JSON.parse(uit)); } catch (e) { fout(e); }
    });
  });
}

test('Motorbron: expliciet buildbewijs verplicht en bron/binary-afwijking weigert vóór processtart', async () => {
  const bron = process.env.RTG_TOETS_MOTOR_BRON_SHA256, bin = process.env.RTG_TOETS_MOTOR_BIN_SHA256;
  assert.match(bron || '', /^[a-f0-9]{64}$/, 'integrator moet de geslaagde build binden');
  assert.match(bin || '', /^[a-f0-9]{64}$/);
  assert.equal(motorBronAfdruk(), bron);
  try {
    delete process.env.RTG_TOETS_MOTOR_BRON_SHA256;
    await assert.rejects(startEchteMotor(opties()), /Bronproef vereist/);
    process.env.RTG_TOETS_MOTOR_BRON_SHA256 = '0'.repeat(64);
    await assert.rejects(startEchteMotor(opties()), /wijkt af/);
    process.env.RTG_TOETS_MOTOR_BRON_SHA256 = bron;
    process.env.RTG_TOETS_MOTOR_BIN_SHA256 = '0'.repeat(64);
    await assert.rejects(startEchteMotor(opties()), /wijkt af/);
  } finally {
    process.env.RTG_TOETS_MOTOR_BRON_SHA256 = bron;
    process.env.RTG_TOETS_MOTOR_BIN_SHA256 = bin;
  }
});

test('Motorbron: twee echte regels bij nulsaldo blijven puur en identiek na twee Node-lezers en procesherstart', async () => {
  const m = await startEchteMotor(opties());
  try {
    const verwachting = await beide(m), c = client(m);
    assert.equal(await m.saldo('partner:zaak'), 0);
    const snapshot = m.financieleSnapshot(), saldi = await m.saldi();
    const eerste = await c.boekPaarBekend(verwachting);
    assert.equal(eerste.ok, true); assert.equal(eerste.bron.genesisId, GENESIS);
    verwachting.minRevisie = eerste.bron.revisie;
    assert.deepEqual(eerste.boekingen.map(b => b.boeking.id), verwachting.boekingen.map(b => b.boekingId));
    for (const uit of await Promise.all([kindLezer(m, verwachting), kindLezer(m, verwachting)])) assert.deepEqual(uit, eerste);
    assert.deepEqual(m.financieleSnapshot(), snapshot, 'geen financiële snapshotwrite of nieuwe boekregel');
    assert.deepEqual(await m.saldi(), saldi);
    await m.herstart();
    assert.equal(m.processen().length, 2);
    assert.equal(m.processen()[0].verlaten, true, 'oude proces is echt weg vóór dezelfde poort opnieuw luistert');
    assert.deepEqual(await c.boekPaarBekend(verwachting), eerste);
    assert.deepEqual(m.financieleSnapshot(), snapshot);
    assert.deepEqual(await m.saldi(), saldi);
    onbevestigd(await c.boekPaarBekend({ ...verwachting, minRevisie: '18446744073709551615' }), 409);
    const anderId = structuredClone(verwachting); anderId.boekingen[1].boekingId = 'PB-onjuist';
    onbevestigd(await c.boekPaarBekend(anderId), 409);
    assert.deepEqual(m.financieleSnapshot(), snapshot);
  } finally { await m.stop(); }
});

test('Motorbron: dezelfde URL en token met ander volume/genesis geeft geen bewijs voor oorspronkelijke regels', async () => {
  const m = await startEchteMotor(opties()); let ander;
  try {
    const verwachting = await beide(m), c = client(m), origineel = await c.boekPaarBekend(verwachting);
    const snapshot = m.financieleSnapshot(); assert.equal(origineel.ok, true);
    await m.pauzeer(); assert.equal(m.processen().at(-1).verlaten, true);
    ander = await startEchteMotor(opties({ genesisId: ANDER, poort: m.poort }));
    assert.equal(ander.url, m.url);
    const nieuw = await beide(ander);
    onbevestigd(await c.boekPaarBekend(verwachting), 409);
    // Zelfs na expliciete keuze voor de andere bron mogen oude IDs niet meekomen.
    onbevestigd(await c.boekPaarBekend({ ...verwachting, genesisId: ANDER }), 409);
    assert.equal((await c.boekPaarBekend(nieuw)).ok, true, 'andere bron is zelf wel gereed');
    await ander.stop(); ander = null;
    await m.hervat();
    assert.deepEqual(await c.boekPaarBekend(verwachting), origineel);
    assert.deepEqual(m.financieleSnapshot(), snapshot);
  } finally { if (ander) await ander.stop(); await m.stop(); }
});

test('Motorbron: eerdere snapshot en afzonderlijke echte A/B-bronnen worden nooit tot een paar samengevoegd', async () => {
  const m = await startEchteMotor(opties()); let ander;
  try {
    await seed(m); const regels = bewegingen(); regels[0] = await boek(m, regels[0]);
    const alleenA = m.financieleSnapshot(), c = client(m);
    const verwachting = { genesisId: GENESIS, boekingen: regels };
    onbevestigd(await c.boekPaarBekend(verwachting), 404);
    regels[1] = await boek(m, regels[1]);
    const compleet = m.financieleSnapshot(), goed = await c.boekPaarBekend(verwachting);
    assert.equal(goed.ok, true);
    await m.pauzeer(); m.herstelSnapshot(alleenA); await m.hervat();
    onbevestigd(await c.boekPaarBekend(verwachting), 404);
    assert.deepEqual(m.financieleSnapshot(), alleenA, 'onbekend geeft geen dispatch of top-up');
    await m.pauzeer();
    // Zelfde logische genesis in een aparte teststore: alleen B is er echt.
    // Dit is een bewuste clone-/restorefixture, geen nieuwe productieautoriteit.
    ander = await startEchteMotor(opties({ poort: m.poort }));
    await seed(ander, 25); await boek(ander, bewegingen()[1]);
    const alleenB = ander.financieleSnapshot();
    onbevestigd(await c.boekPaarBekend(verwachting), 404);
    assert.deepEqual(ander.financieleSnapshot(), alleenB);
    await ander.stop(); ander = null;
    m.herstelSnapshot(compleet); await m.hervat();
    assert.deepEqual(await c.boekPaarBekend(verwachting), goed);
    assert.deepEqual(m.financieleSnapshot(), compleet);
    // Positief bewijst hier huidige aanwezigheid, niet dat er nooit is teruggezet.
  } finally { if (ander) await ander.stop(); await m.stop(); }
});

test('Motorbron: gelijktijdige echte tweede boeking geeft alleen geheel onbevestigd of twee volledige regels', async () => {
  const m = await startEchteMotor(opties());
  try {
    await seed(m); const regels = bewegingen(); regels[0] = await boek(m, regels[0]);
    const verwachting = { genesisId: GENESIS, boekingen: regels }, c = client(m);
    onbevestigd(await c.boekPaarBekend(verwachting), 404);
    const lezingen = Array.from({ length: 16 }, () => c.boekPaarBekend(verwachting));
    const tweede = await boek(m, regels[1]); regels[1] = tweede;
    const na = await c.boekPaarBekend(verwachting); assert.equal(na.ok, true);
    for (const r of await Promise.all(lezingen)) {
      if (r.ok) assert.deepEqual(r, na, 'beide originele IDs en dezelfde duurzame revisie, geen halve positieve envelop');
      else onbevestigd(r, 404);
    }
    assert.equal(await m.saldo('partner:zaak'), 0);
  } finally { await m.stop(); }
});

test('Motorbron: Rust weigert malforme paarbinding ook bij rechtstreekse HTTP, met behoud van enkelvoudig lezen', async () => {
  const m = await startEchteMotor(opties());
  try {
    const verwachting = await beide(m), snapshot = m.financieleSnapshot();
    const fouten = [];
    for (const [veld, waarde] of [['genesisId', null], ['minRevisie', 2], ['minRevisie', '01'],
      ['minRevisie', '18446744073709551616'], ['boekingen', []], ['boekingen', [verwachting.boekingen[0]]]])
      fouten.push({ ...verwachting, [veld]: waarde });
    for (const veld of ['van', 'naar', 'centen', 'soort', 'ref', 'economischeSleutel']) {
      const p = structuredClone(verwachting); delete p.boekingen[1][veld]; fouten.push(p);
    }
    for (const waarde of ['25', 25.5, 0, 500001]) {
      const p = structuredClone(verwachting); p.boekingen[1].centen = waarde; fouten.push(p);
    }
    const dubbel = structuredClone(verwachting); dubbel.boekingen[1] = dubbel.boekingen[0]; fouten.push(dubbel);
    for (const paar of [null, {}, ...fouten]) {
      const r = await m.vraag('/api/pay/boekbekend', { paar });
      assert.equal(r.status, 400, JSON.stringify(r)); assert.notEqual(r.body?.ok, true);
    }
    const extra = await m.vraag('/api/pay/boekbekend', { paar: verwachting, idem: key('1') });
    assert.equal(extra.status, 400);
    const { economischeSleutel, boekingId, ...beweging } = verwachting.boekingen[0];
    const enkel = await m.vraag('/api/pay/boekbekend', { ...beweging, idem: economischeSleutel });
    assert.equal(enkel.status, 200); assert.equal(enkel.body.boeking.id, boekingId);
    const dicht = await fetch(m.url + '/api/pay/boekbekend', { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-rtg-motor-token': 'verkeerd' }, body: JSON.stringify({ paar: verwachting }) });
    assert.equal(dicht.status, 403);
    assert.deepEqual(m.financieleSnapshot(), snapshot);
  } finally { await m.stop(); }
});
