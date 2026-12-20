'use strict';
/* Twee opslagtegenproeven met echte SQLite, tx-index en vakwerkagenda.
   De processen delen alleen hun tijdelijke store.db. IPC bepaalt de volgorde;
   er wordt geen merge, index, capaciteitstoets of opslagfunctie nagemaakt.
   De sync-poll en het optionele tx-grootboek starten bewust niet: de eerste
   proef houdt een worker achterlopend, de tweede raakt de bestaande kap zonder
   grootboek. Geen HTTP-, Pay-, PostgreSQL- of stroomuitvalbewijs.
   Draai: node --test test/boeking-opslag.test.js */
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { fork } = require('node:child_process');
const ROOT = path.join(__dirname, '..');
const KIND = '--boeking-opslag-kind';
const ZAAK = 'OPSLAG-VAK', ACTIEF = 'RTG-B-ACTIEF', BASIS = 'RTG-B-BASIS', ANDER = 'RTG-B-ANDER';
const kopie = waarde => JSON.parse(JSON.stringify(waarde));

function zaak() {
  return { code: ZAAK, name: 'Opslagproef', type: 'wellness', timezone: 'Europe/Amsterdam',
    settings: { ordersOpen: true }, services: [{ id: 'uur', name: 'Behandeling', price: 25, duurMin: 60 }],
    vakUren: { dagen: [true, true, true, true, true, true, true], van: '09:00', tot: '10:00', capaciteit: 1 } };
}
function boeking(ref, datum, status = 'bevestigd') {
  return { ref, supplierCode: ZAAK, supplierName: 'Opslagproef',
    customerKey: 'lid:' + ref, customerCodename: ref, customerTier: 'rtg',
    service: { id: 'uur', name: 'Behandeling', soort: 'dienst', duurMin: 60 },
    price: 25, wanneer: datum + ' 09:00', betaalMoment: 'achteraf',
    status, paid: false, at: '2026-12-20T08:00:00.000Z' };
}

async function kind(rol, datum) {
  const opslag = require('../server/db');
  const tx = require('../server/db/tx');
  assert.equal(opslag.STORE, 'sqlite');
  const { db } = opslag;
  const initialiseer = rijen => {
    db.data = {};
    opslag.bewerkCollectie({ suppliers: 'lijst', boekingen: 'lijst' }, waarden => {
      assert.equal(waarden.suppliers.length, 0, 'de fixture begint in een eigen lege database');
      assert.equal(waarden.boekingen.length, 0);
      waarden.suppliers.push(zaak());
      waarden.boekingen.push(...rijen);
    }, { duurzaam: true });
    opslag.load();
  };
  if (rol === 'achterlopend') initialiseer([boeking(BASIS, datum, 'afgerond')]);
  else if (rol === 'kap') initialiseer([]);
  else opslag.load();
  assert.equal(tx.txLedgerActief(), false, 'de proef gebruikt de bestaande opslagvorm zonder tx-grootboek');

  const vak = require('../server/kern/vakwerk').maakVakwerk({ db, save: opslag.save,
    findSupplier: code => db.data.suppliers.find(s => s.code === code),
    boekingenVanZaak: tx.boekingenVanZaak, ordersVanZaak: () => [] }).vakwerk;
  function stand() {
    const vrij = vak.slots(ZAAK, 'uur', datum);
    assert.equal(vrij.error, undefined, 'de echte agenda kan het geldige proefslot beoordelen');
    return kopie({ actief: tx.boekingMetRef(ACTIEF) || null,
      viaZaak: tx.boekingenVanZaak(ZAAK).some(b => b.ref === ACTIEF),
      tijden: vrij.tijden, refs: db.data.boekingen.map(b => b.ref) });
  }

  if (rol === 'achterlopend') {
    process.send({ soort: 'gelezen', stand: stand() });
    await new Promise(resolve => process.once('message', bericht => {
      assert.equal(bericht, 'schrijf-andere-boeking'); resolve();
    }));
    const voor = stand();
    assert.deepEqual(voor.refs, [BASIS], 'de worker heeft de latere commit nog niet ingelezen');
    // De bestaande synchrone toevoeghelper levert lokale pendingdata op.
    // De echte collectiepoort moet die verenigen met de nieuwere DB-stand.
    tx.boekingenVoegToe({ ...boeking(ANDER, datum, 'wacht-op-betaling'), supplierCode: 'ANDERE-ZAAK' });
    const inCallback = opslag.bewerkCollectie({ boekingen: 'lijst' }, waarden => {
      assert.ok(waarden.boekingen.some(b => b.ref === ANDER), 'de eigen nieuwe boeking bereikt de poort');
      return waarden.boekingen.map(b => b.ref);
    }, { duurzaam: true });
    return { voor, inCallback, na: stand() };
  }
  if (rol === 'nieuw') {
    assert.deepEqual(stand().refs, [BASIS]);
    opslag.bewerkCollectie({ boekingen: 'lijst' }, waarden => {
      waarden.boekingen.unshift(boeking(ACTIEF, datum));
    }, { duurzaam: true });
    return { stand: stand() };
  }
  if (rol === 'kap') {
    assert.equal(process.env.TX_BOEKINGEN_CAP, '2');
    tx.boekingenVoegToe(boeking(ACTIEF, datum));
    opslag.save(['boekingen']);
    const voor = stand();
    // Twee nieuwere afgeronde afspraken verdringen anders de nog actieve rij.
    tx.boekingenVoegToe(boeking('RTG-B-KLAAR-1', datum, 'afgerond'));
    tx.boekingenVoegToe(boeking('RTG-B-KLAAR-2', datum, 'afgerond'));
    opslag.save(['boekingen']);
    const bestand = path.join(process.env.RTG_DATA_DIR, 'archief', 'boekingen-afgekapt.jsonl');
    const archief = fs.existsSync(bestand)
      ? fs.readFileSync(bestand, 'utf8').trim().split('\n').filter(Boolean).map(regel => JSON.parse(regel)) : [];
    return { voor, na: stand(), archiefRefs: archief.map(b => b.ref) };
  }
  assert.equal(rol, 'lees');
  return { stand: stand() };
}

if (process.argv[2] === KIND) {
  kind(process.argv[3], process.argv[4]).then(uit => {
    process.send({ soort: 'klaar', uit }, fout => process.exit(fout ? 1 : 0));
  }).catch(fout => { console.error(fout.stack); process.exit(1); });
} else {
  const test = require('node:test');
  const opruimen = new WeakMap();
  function omgeving(map, cap = '100') {
    return { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: map, RTG_ENC_KEY: '',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', NODE_ENV: 'test', NODE_NO_WARNINGS: '1',
      RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '',
      TX_LEDGER_SQLITE: '0', TX_BOEKINGEN_CAP: cap, RTG_SQLITE_VOLLEDIG_MS: '0' };
  }
  function startKind(t, rol, env, datum) {
    const p = fork(__filename, [KIND, rol, datum], { cwd: ROOT, env, execArgv: [],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const berichten = [], wachters = new Map();
    let stdout = '', stderr = '', gesloten = false;
    p.stdout.on('data', x => { stdout += x; });
    p.stderr.on('data', x => { stderr += x; });
    p.on('message', bericht => {
      const wacht = wachters.get(bericht.soort);
      if (wacht) { wachters.delete(bericht.soort); wacht(bericht); }
      else berichten.push(bericht);
    });
    const timer = setTimeout(() => p.kill('SIGKILL'), 10000);
    const einde = new Promise((resolve, reject) => {
      p.once('error', reject);
      p.once('close', (code, signaal) => {
        gesloten = true; clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error('Opslagfixture ' + rol + ' stopte met ' + code + '/' + signaal + '\n' + stderr + stdout));
      });
    });
    // Een vroege procesfout blijft bewaard voor bericht()/klaar(), zonder een
    // onbehandelde rejection terwijl de ouder op een andere worker wacht.
    einde.catch(() => {});
    opruimen.get(t).push(async () => { if (!gesloten) p.kill('SIGKILL'); await einde.catch(() => {}); });
    function bericht(soort) {
      const i = berichten.findIndex(b => b.soort === soort);
      if (i !== -1) return Promise.resolve(berichten.splice(i, 1)[0]);
      return Promise.race([new Promise(resolve => wachters.set(soort, resolve)),
        einde.then(() => { throw new Error('Opslagfixture ' + rol + ' eindigde zonder ' + soort); })]);
    }
    return { bericht, stuur: waarde => p.send(waarde),
      klaar: async () => { const r = await bericht('klaar'); await einde; return r.uit; } };
  }
  function fixture(t, cap) {
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-boeking-opslag-'));
    const kinderen = []; opruimen.set(t, kinderen);
    t.after(async () => {
      await Promise.all(kinderen.map(stop => stop()));
      fs.rmSync(map, { recursive: true, force: true });
    });
    return { env: omgeving(map, cap), datum: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) };
  }
  const capaciteit = s => ({ actief: s.actief, viaZaak: s.viaZaak, tijden: s.tijden });

  test('Boekingopslag: achterlopende SQLite-worker behoudt de nieuwere actieve afspraak bij een andere boeking',
    { timeout: 30000 }, async t => {
      const { env, datum } = fixture(t);
      const oud = startKind(t, 'achterlopend', env, datum);
      const gelezen = await oud.bericht('gelezen');
      assert.deepEqual(gelezen.stand.refs, [BASIS]);
      assert.deepEqual(gelezen.stand.tijden, ['09:00']);
      const nieuw = await startKind(t, 'nieuw', env, datum).klaar();
      assert.equal(nieuw.stand.actief.ref, ACTIEF);
      assert.equal(nieuw.stand.viaZaak, true);
      assert.deepEqual(nieuw.stand.tijden, [], 'de nieuwere worker heeft werkelijk capaciteit bezet');
      oud.stuur('schrijf-andere-boeking');
      const geschreven = await oud.klaar();
      assert.ok(geschreven.na.refs.includes(ANDER), 'de andere boeking is werkelijk toegevoegd');
      const vers = await startKind(t, 'lees', env, datum).klaar();
      assert.ok(vers.stand.refs.includes(ANDER), 'de andere boeking is ook na opnieuw laden aanwezig');
      assert.deepEqual(capaciteit(vers.stand), capaciteit(nieuw.stand),
        'een oude lokale lijst mag de nieuwere actieve afspraak en haar bezette tijdvak niet wissen');
      assert.deepEqual(vers.stand.refs.slice().sort(), [ACTIEF, ANDER, BASIS].sort());
      assert.deepEqual(capaciteit(geschreven.na), capaciteit(nieuw.stand), 'ook de schrijvende worker houdt dezelfde capaciteit');
    });

  test('Boekingopslag: een kleine boekingenkap bewaart de actieve afspraak in index en capaciteit',
    { timeout: 30000 }, async t => {
      const { env, datum } = fixture(t, '2');
      const r = await startKind(t, 'kap', env, datum).klaar();
      assert.equal(r.voor.actief.ref, ACTIEF);
      assert.equal(r.voor.viaZaak, true);
      assert.deepEqual(r.voor.tijden, [], 'de actieve afspraak bezet het tijdvak vóór de kap');
      const vers = await startKind(t, 'lees', env, datum).klaar();
      assert.deepEqual(capaciteit(vers.stand), capaciteit(r.voor),
        'archiefbewaring alleen houdt de afspraak niet operationeel vindbaar of haar uur bezet; archiefrefs: ' + JSON.stringify(r.archiefRefs));
      assert.deepEqual(capaciteit(r.na), capaciteit(r.voor), 'ook vóór de herstart blijft de actieve capaciteit bezet');
    });
}
