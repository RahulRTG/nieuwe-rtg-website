/* De lokale paid/punten-commit wordt nooit door later nevenwerk gered.
   Echte autolaad/Pay/Trust/SQLite, SIGKILL op de savegrens, nieuw proces en
   herhaalde betaling plus tweemaal dezelfde provider-webhook. Dit bewijst
   behoud van geld en lokale toestand. Boekingen hervatten daarnaast expliciet
   de factuur via de echte eigenaar en dezelfde Pay-ontvangst. Keuken en overige
   nevenwerk-doubles leveren geen bewijs voor hun eigen herstel. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');

function begrensdeOpslag(uit, vereisBeide = true) {
  assert.equal(uit.vreemdeScans, 0, 'de betaalroute serialiseert geen vreemde collectie');
  for (const [eigenaar, sleutels] of [
    ['trust', ['trustEvidence']],
    ['waarheid', ['betaalWaarheid', 'betaalWaarheidMeldingen']]
  ]) {
    const rijen = uit.saves.filter(s => s.eigenaar === eigenaar);
    if (vereisBeide) assert.ok(rijen.length, eigenaar + ' heeft echt opgeslagen');
    for (const r of rijen) {
      assert.equal(r.methode, 'bestaande', eigenaar + ' begrenst de bestaande opslag');
      assert.deepEqual(r.sleutels, sleutels);
    }
  }
}

function boekingsFactuur(uit, voor, lokaalBevestigd) {
  const herstel = uit.factuurHerstel;
  assert.equal(uit.lidStatus, 200);
  assert.equal(herstel.facturen.length, 1); assert.equal(herstel.teller, 1);
  assert.equal(herstel.herhaald, true); assert.equal(herstel.lidPayAanroepen, 0);
  assert.equal(herstel.extraNevenwerk, 0);
  const sleutel = 'zaakbetaling:ALFA:boeking:RTG-PROEF-BOEKING';
  const ontvangst = structuredClone(voor.ontvangsten);
  if (!lokaalBevestigd) ontvangst[sleutel].lidBevestigd = true;
  ontvangst[sleutel].factuur = herstel.factuur;
  assert.deepEqual(uit.naHerhaling.ontvangsten, ontvangst,
    'dezelfde geldontvangst krijgt uitsluitend haar bevestiging en factuurverwijzing');
  assert.deepEqual(uit.naHerhaling.afdrukken, voor.afdrukken);
  assert.deepEqual(uit.naHerhaling.ontvangsten[sleutel].factuur, herstel.factuur);
  assert.equal(herstel.facturen[0].id, herstel.factuur.id);
  assert.equal(herstel.facturen[0].nummer, herstel.factuur.nummer);
  if (lokaalBevestigd) assert.deepEqual(uit.naHerhaling, { ...voor, ontvangsten: ontvangst },
    'factuurherstel laat de al bevestigde geld-, punten- en boekingstoestand exact intact');
  return herstel;
}

for (const soort of ['order', 'rit', 'rekening', 'boeking']) for (const tegoed of [0, 500]) {
  test(soort + ': kill direct na lokale betaalcommit, met ' + tegoed + ' cent oud tegoed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lidbetaling-crash-'));
    try {
      const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: dir,
        NODE_ENV: 'test', NODE_NO_WARNINGS: '1' };
      delete env.RTG_MOTOR_GELD; delete env.RTG_MOTOR_GELD_URL;
      const kind = path.join(__dirname, 'lib', 'lidbetaling-crashkind.js');
      const draai = fase => spawnSync(process.execPath, [kind, soort, fase, String(tegoed)],
        { env, encoding: 'utf8', timeout: 20000 });
      const lees = uit => JSON.parse(uit.stdout.trim().split('\n').pop());
      const heen = draai('heen');
      assert.equal(heen.signal, 'SIGKILL', heen.stdout + heen.stderr);
      const crash = lees(heen);
      assert.equal(crash.grens, 'direct-na-lid-save');
      assert.equal(crash.providerAanroepen, 1);
      assert.equal(crash.nevenwerk, 0);
      begrensdeOpslag(crash);
      const bijdragen = crash.saves.filter(s => s.eigenaar === 'lid' && s.sleutels.length === 1 && s.sleutels[0] === 'punten');
      assert.equal(bijdragen.length, tegoed > 0 ? 1 : 0);
      for (const bijdrage of bijdragen) assert.equal(bijdrage.duurzaam, true);
      assert.ok(crash.commits.length > 0, 'echte duurzame betaalcommit waargenomen');
      for (const commit of crash.commits) {
        assert.ok(commit.fullCommits > 0, 'PRAGMA synchronous=FULL bij de COMMIT');
        assert.equal(commit.duurzaam, true);
      }
      const terug = draai('terug');
      assert.equal(terug.status, 0, terug.stdout + terug.stderr);
      const herstart = lees(terug);
      begrensdeOpslag(herstart, false);
      assert.deepEqual(herstart.voor, crash.vast, 'de exacte toestand overleeft kill -9');
      assert.equal(herstart.providerAanroepen, 0);
      assert.equal(herstart.nevenwerk, 0);
      if (soort === 'boeking') boekingsFactuur(herstart, herstart.voor, true);
      else {
      assert.equal(herstart.lidStatus, soort === 'rekening' ? 404 : 409);
      }
      assert.equal(herstart.payHerhaald, true);
      assert.equal(herstart.herhaaldeBijdragen, 0, 'een replay registreert de bijdrage niet opnieuw');
      if (soort !== 'boeking') {
      assert.deepEqual(herstart.naHerhaling, herstart.voor,
        'ook herhalen van de interne financiële opdracht boekt niets opnieuw');
      }
      assert.equal(Object.keys(herstart.inboxVoor).length, 0, 'geen webhook vóór de kill');
      assert.equal(Object.keys(herstart.inboxNa).length, 1, 'dubbele webhook levert één ontvangst');
      for (const key of ['saldi', 'boekingen', 'ontvangsten', 'afdrukken', 'economisch', 'onderwerp', 'puntenstand']) {
        if (soort === 'boeking' && key === 'ontvangsten')
          assert.deepEqual(herstart.naWebhooks[key], herstart.naHerhaling[key], key + ' blijft na de webhooks intact');
        else {
        assert.deepEqual(herstart.naWebhooks[key], herstart.voor[key], key + ' blijft na de webhooks intact');
        }
      }
      if (soort === 'boeking') {
        const nogmaals = draai('terug');
        assert.equal(nogmaals.status, 0, nogmaals.stdout + nogmaals.stderr);
        const volgende = lees(nogmaals);
        boekingsFactuur(volgende, volgende.voor, true);
        assert.deepEqual(volgende.factuurHerstel, herstart.factuurHerstel,
          'een volgende echte processtart bewaart dezelfde ene factuur en teller');
        assert.equal(volgende.providerAanroepen, 0); assert.equal(volgende.nevenwerk, 0);
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}

// De eerdere proef begon pas na lid-save; deze kill raakt het echte venster
// tussen de financiële commit en de lokale betaalbevestiging.
for (const soort of ['order', 'rit', 'rekening', 'boeking']) for (const tegoed of [0, 500]) {
  test(soort + ': herstel na kill direct na Pay-commit, met ' + tegoed + ' cent oud tegoed', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lidbetaling-pay-crash-'));
    try {
      const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: dir,
        NODE_ENV: 'test', NODE_NO_WARNINGS: '1' };
      delete env.RTG_MOTOR_GELD; delete env.RTG_MOTOR_GELD_URL;
      const kind = path.join(__dirname, 'lib', 'lidbetaling-crashkind.js');
      const draai = fase => spawnSync(process.execPath, [kind, soort, fase, String(tegoed), 'geld'],
        { env, encoding: 'utf8', timeout: 20000 });
      const heen = draai('heen');
      assert.equal(heen.signal, 'SIGKILL', heen.stdout + heen.stderr);
      const crash = JSON.parse(heen.stdout.trim().split('\n').pop());
      assert.equal(crash.grens, 'direct-na-pay-commit');
      assert.equal(crash.providerAanroepen, 1);
      assert.equal(crash.vast.onderwerp.paid, false, 'de kill raakt vóór de lokale bevestiging');
      assert.equal(crash.nevenwerk, 0, 'geen factuur of keuken vóór de betaalbevestiging');
      const terug = draai('terug');
      assert.equal(terug.status, 0, terug.stdout + terug.stderr);
      const herstel = JSON.parse(terug.stdout.trim().split('\n').pop());
      assert.equal(herstel.providerAanroepen, 0);
      assert.deepEqual(herstel.naHerhaling.saldi, crash.vast.saldi);
      assert.deepEqual(herstel.naHerhaling.boekingen, crash.vast.boekingen);
      assert.equal(herstel.naHerhaling.onderwerp.paid, true);
      assert.equal(herstel.naHerhaling.puntenstand.saldo, Math.floor((2000 - tegoed) / 1000));
      if (soort === 'boeking') boekingsFactuur(herstel, crash.vast, false);
      for (const key of ['saldi', 'boekingen', 'ontvangsten', 'afdrukken', 'economisch', 'onderwerp', 'puntenstand'])
        assert.deepEqual(herstel.naWebhooks[key], herstel.naHerhaling[key]);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}

for (const afwijzing of ['lid', 'bijlage']) {
  test('geen puntenregistratie wanneer de ' + afwijzing + 'betaling wordt afgewezen', async () => {
    let registraties = 0;
    const geweigerd = { status: 402, error: 'Geen dekking.' };
    const pay = require('../server/kern/pay/zaakbetaling')({
      schoon: String, rekLid: c => 'lid:' + c, rekPartner: c => 'partner:' + c,
      saldoVan: () => 0, MAX_CENTEN: 500000,
      metIdem: (_sleutel, _afdruk, werk) => werk(),
      betaalMetDekking: async () => afwijzing === 'lid'
        ? { z: geweigerd } : { z: {}, b: { boeking: { id: 'eerste' } } },
      boekAsync: async b => b.soort === 'terug' ? { ok: true } : geweigerd,
      seintje: () => assert.fail('Geen succesmelding bij afgewezen betaling.')
    });
    const uit = await pay.betaalZaak({ codenaam: 'ALFA', supplierCode: 'ZAAK',
      centen: 1500, bijlageCenten: 500, idem: 'afwijzing' },
    { registreerBijdrage: () => { registraties++; } });
    assert.equal(uit, geweigerd);
    assert.equal(registraties, 0);
  });
}

function fixture(soort, tegoed, gedrag, werk) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lidbetaling-herstel-'));
  const env = { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: dir, NODE_ENV: 'test', NODE_NO_WARNINGS: '1' };
  delete env.RTG_MOTOR_GELD; delete env.RTG_MOTOR_GELD_URL;
  const args = fase => [path.join(__dirname, 'lib', 'lidbetaling-crashkind.js'), soort, fase, String(tegoed), 'geld', gedrag];
  const lees = uit => JSON.parse(uit.stdout.trim().split('\n').pop());
  const draai = fase => spawnSync(process.execPath, args(fase), { env, encoding: 'utf8', timeout: 20000 });
  const heen = draai('heen');
  assert.equal(heen.signal, 'SIGKILL', heen.stdout + heen.stderr);
  return Promise.resolve().then(() => werk({ draai, lees, heen: lees(heen), env, args }))
    .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}
for (const soort of ['order', 'rit']) for (const tegoed of [0, 500]) {
  test(soort + ': historisch bewijs zonder plan, tegoed ' + tegoed, () => fixture(soort, tegoed, 'historisch', ({ draai, lees }) => {
    const uit = draai('terug'); assert.equal(uit.status, 0, uit.stdout + uit.stderr);
    const r = lees(uit);
    assert.equal(r.lidStatus, tegoed ? 409 : 200);
    assert.equal(r.providerAanroepen, 0);
    if (tegoed) assert.deepEqual(r.na, r.voor);
    else assert.equal(r.naHerhaling.onderwerp.paid, true);
  }));
}
for (const gedrag of ['conflict', 'opslagfout', 'nieuwebon', 'verlopen', 'afdruk', 'partieel', 'puntenfout']) {
  test('herstel bewaakt ' + gedrag, () => fixture(gedrag === 'nieuwebon' ? 'rekening' : 'order', 500, gedrag, ({ draai, lees }) => {
    const uit = draai('terug'); assert.equal(uit.status, 0, uit.stdout + uit.stderr);
    const r = lees(uit);
    assert.equal(r.providerAanroepen, 0);
    if (['conflict', 'afdruk', 'partieel'].includes(gedrag)) { assert.equal(r.lidStatus, 409); assert.deepEqual(r.na, r.voor); }
    else { assert.equal(r.lidStatus, 200); assert.equal(r.naHerhaling.onderwerp.paid, true); }
    if (['opslagfout', 'puntenfout'].includes(gedrag)) assert.deepEqual(r.foutVoor, r.voor);
    if (gedrag === 'nieuwebon') assert.equal(r.extra.paid, false, 'nieuwe bon valt buiten de oude rekening');
  }));
}
test('twee echte processen bevestigen dezelfde ontvangst maar één keer', () => fixture('order', 500, 'dubbel', async ({ env, args }) => {
  const start = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args('terug'), { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Eigen herstelworker overschreed proefdeadline.')); }, 20000);
    child.stdout.on('data', x => { stdout += x; }); child.stderr.on('data', x => { stderr += x; });
    child.on('error', reject);
    child.on('exit', code => { clearTimeout(timer); if (code !== 0) reject(new Error(stdout + stderr));
      else resolve(JSON.parse(stdout.trim().split('\n').pop())); });
  });
  const werkers = await Promise.allSettled([start(), start()]);
  for (const w of werkers) assert.equal(w.status, 'fulfilled', w.reason?.stack);
  const uit = werkers.map(w => w.value);
  assert.deepEqual(uit.map(x => x.lidStatus).sort(), [200, 409]);
  for (const r of uit) { assert.equal(r.providerAanroepen, 0); assert.equal(r.naHerhaling.puntenstand.saldo, 1); }
}));

test('zaakbetaling blijft buiten de gewone ring en weigert afdrukloos oud bewijs', async () => {
  const data = {};
  const { metIdem } = require('../server/kern/pay/idemlaag')({ d: () => data, save() {},
    bijeen: async werk => werk(), geldModus: 'schaduw', betaal: { AANBIEDER: 'simulatie' },
    vrijgave: require('../scripts/lib/proefvrijgave').proefVrijgave() });
  const sleutel = 'zaakbetaling:ALFA:order:oud', afdruk = 'zaakbetaling|ALFA|PROEF|2000|0';
  const ontvangst = { ok: true, betaaldCenten: 2000, bijgelegdCenten: 0, afhandeling: '{"versie":1}' };
  await metIdem(sleutel, afdruk, async () => ontvangst);
  for (let i = 0; i < 20001; i++) await metIdem('gewone-' + i, 'v1', async () => ({ ok: true }));
  assert.deepEqual(data.payIdem[sleutel], ontvangst);
  assert.equal(data.payIdem._keys.includes(sleutel), false);
  assert.equal(data.payIdem._keys.length, 20000);
  const weer = await metIdem(sleutel, afdruk, () => assert.fail('Geen tweede financiële handeling.'));
  assert.equal(weer.herhaald, true);
  delete data.payIdemAfdruk[sleutel];
  const fout = await metIdem(sleutel, afdruk, () => assert.fail('Ontbrekend bewijs staat geen herhaling toe.'));
  assert.equal(fout.code, 'IDEMPOTENTIEBEWIJS_ONGELDIG');
});
