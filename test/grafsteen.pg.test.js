/* DE GRAFSTEEN: EEN GEWISTE COLLECTIE BLIJFT GEWIST (TAKEN.md 4.38).

   HET GAT DAT DIT DICHT

   Elke node houdt een lokale snapshot als warme cache. Bij het opstarten wint
   Postgres alleen "voor elke collectie die hij HEEFT". Een rij die met
   `DELETE FROM kv` is verdwenen, heeft hij niet -- dus won de verouderde
   snapshot, en de node schreef die staat daarna zelfs terug. De collectie
   herrees. Dat is gereproduceerd voor er iets aan is veranderd: rij aanmaken,
   wissen, herstarten, en de rij stond er weer.

   Sindsdien laat wissen via `pg.wisCollectie()` (het commando `npm run kvwis`)
   een GRAFSTEEN achter: de rij blijft staan met `weg = true`. Elke node past
   dat verwijderen alsnog toe -- bij het opstarten en, tijdens het draaien, via
   NOTIFY.

   WAT DEZE TOETS NIET KAN BEWIJZEN: dat een handmatige `DELETE FROM kv` niet
   meer herrijst. Dat kan namelijk niet -- zonder rij is er geen spoor. Daarvoor
   is er de luide melding bij het opstarten, en schrijft RUNBOOK.md die weg af.

   Draait alleen met DATABASE_URL. Vraagt de database VOOR ZICHZELF (drop kv),
   dus serieel via `npm run test:pg`. */
const test = require('node:test');
const { vereist } = require('./infra');
const assert = require('node:assert/strict');

const URL = process.env.DATABASE_URL || process.env.PG_URL;

if (!URL) {
  test('grafsteen (overgeslagen: geen DATABASE_URL)', { skip: vereist('pg', false, 'geen DATABASE_URL') }, () => {});
} else {
  const { merge3 } = require('../server/db');
  const { maakPg } = require('../server/pg');
  const kluis = require('../server/kluis');
  const nieuw = () => maakPg({ merge3, kluis, log: { warn() {} }, url: URL });

  async function verseTabel(a) {
    await a.pool.query('DROP TABLE IF EXISTS kv');
    await a.pool.query('DROP SEQUENCE IF EXISTS kv_ver_seq');
    await a.schema();
  }

  test('een gewiste collectie komt niet terug uit de snapshot van een andere node', async () => {
    const schrijver = nieuw();
    await verseTabel(schrijver);

    // node 1 schrijft de collectie
    await schrijver.flush({ lastafworp: [{ id: 'AW-1' }], leden: [{ k: 'a' }] }, true);
    let uit = await schrijver.laadAlles();
    assert.deepEqual(uit.lastafworp, [{ id: 'AW-1' }], 'de collectie staat erin');
    assert.deepEqual(uit.__grafstenen, [], 'en er is nog niets gewist');

    // en wist hem daarna netjes
    assert.equal(await schrijver.wisCollectie('lastafworp'), true, 'wissen lukt');
    assert.equal(await schrijver.wisCollectie('lastafworp'), false, 'een tweede keer wissen doet niets');

    /* NODE 2 is een VERSE adapter: hij heeft de wis niet zien gebeuren en kent
       alleen zijn eigen (verouderde) beeld. Precies de node die het probleem
       veroorzaakte. */
    const laatkomer = nieuw();
    uit = await laatkomer.laadAlles();
    assert.equal(uit.lastafworp, undefined, 'de gewiste collectie komt niet terug in de data');
    assert.deepEqual(uit.__grafstenen, ['lastafworp'], 'hij komt terug als grafsteen, zodat de beller hem kan verwijderen');
    assert.deepEqual(uit.leden, [{ k: 'a' }], 'de rest van de data is ongemoeid');

    await schrijver.sluit(); await laatkomer.sluit();
  });

  test('een draaiende node pikt het wissen op via haalNieuwer, en zet het niet terug', async () => {
    const a = nieuw(), b = nieuw();
    await verseTabel(a);
    await a.flush({ lastafworp: [{ id: 'AW-1' }] }, true);

    // node b draait al en heeft de collectie in zijn werkkopie
    const dataB = await b.laadAlles();
    assert.deepEqual(dataB.lastafworp, [{ id: 'AW-1' }]);

    await a.wisCollectie('lastafworp');
    await b.haalNieuwer(dataB, null);
    assert.equal(dataB.lastafworp, undefined, 'b heeft het wissen toegepast op zijn eigen werkkopie');

    /* En de proef op de som: b flusht daarna. Zonder de behandeling hierboven
       zou b de collectie uit zijn werkkopie terugschrijven en was het wissen
       alleen gelukt op de machine waar het commando liep. */
    await b.flush(dataB, true);
    const na = await nieuw();
    const uit = await na.laadAlles();
    assert.equal(uit.lastafworp, undefined, 'na de flush van b staat hij er nog steeds niet');
    assert.deepEqual(uit.__grafstenen, ['lastafworp'], 'de grafsteen staat er nog');

    await a.sluit(); await b.sluit(); await na.sluit();
  });

  test('het hele opstartpad: na een wis herrijst de collectie niet bij de volgende start', async () => {
    /* De drie toetsen hierboven meten de ADAPTER. Deze meet de SERVER, want daar
       zat het gat: server/db/postgres.js voegt de lokale snapshot en Postgres
       samen, en dat is de plek waar de gewiste collectie terugkwam. Twee echte
       starts op DEZELFDE datamap, met het wissen ertussen -- precies het
       scenario uit TAKEN.md 4.38, dat voor de reparatie reproduceerbaar een
       herrezen rij opleverde. */
    const { startServer, stopHard } = require('./helper');
    const fs = require('fs'), os = require('os'), path = require('path');
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-grafsteen-'));
    const env = { SMTP_URL: '', RTG_DATA_DIR: TMP, DATABASE_URL: URL, RTG_STORE: 'postgres' };
    const opzet = nieuw();
    await verseTabel(opzet);
    await opzet.flush({ lastafworp: [{ id: 'AW-1', reden: 'registratie op 503' }] }, true);
    const leeft = async () => (await opzet.pool.query(
      "SELECT count(*)::int AS n FROM kv WHERE key = 'lastafworp' AND weg = false")).rows[0].n;
    try {
      const een = await startServer({ env });
      await stopHard(een.child);
      assert.equal(await leeft(), 1, 'na de eerste start staat de collectie er gewoon');

      assert.equal(await opzet.wisCollectie('lastafworp'), true, 'de beheerder wist hem');
      assert.equal(await leeft(), 0, 'en hij is weg');

      const twee = await startServer({ env });   // dezelfde datamap, dus dezelfde snapshot
      await stopHard(twee.child);
      assert.equal(await leeft(), 0,
        'na de tweede start staat hij er NOG STEEDS niet -- zonder grafsteen herrees hij hier');
    } finally {
      await opzet.sluit().catch(() => {});
      try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    }
  });

  /* DE TWEE SCHAKELS APART. Er zitten twee sloten op hetzelfde gat: het
     opstartpad verwijdert een grafsteen uit db.data, en de flush weigert over
     een verse grafsteen heen te schrijven. Bij het namuteren bleek dat ze elkaar
     AFDEKKEN -- haal er een weg en de toetsen bleven groen, want de ander ving
     het op. Twee sloten zijn goed, maar een slot dat niemand mist als het
     verdwijnt is geen slot. Daarom deze twee, die elk precies een schakel
     aanwijzen. */
  test('SCHAKEL 1 -- de flush weigert over een verse grafsteen heen te schrijven', async () => {
    const a = nieuw(), b = nieuw();
    await verseTabel(a);
    await a.flush({ lastafworp: [{ id: 'AW-1' }] }, true);
    const dataB = await b.laadAlles();          // b kent de collectie
    await a.wisCollectie('lastafworp');

    /* b moet de collectie ECHT gewijzigd hebben, anders slaat de flush hem
       sowieso over als onveranderd en bewijst deze toets niets -- dat was de
       eerste versie hiervan, en de mutatie kwam er ongestraft doorheen. */
    dataB.lastafworp.push({ id: 'AW-2' });
    await b.flush(dataB, true);                 // ZONDER haalNieuwer: b weet van niets

    const uit = await nieuw().laadAlles();
    assert.equal(uit.lastafworp, undefined, 'de flush van een onwetende node zet hem niet terug');
    assert.deepEqual(uit.__grafstenen, ['lastafworp'], 'de grafsteen staat er nog');
    /* En de eerlijke keerzijde, met zoveel woorden: b's toevoeging is WEG. Het
       wissen is een expliciete beheershandeling en wint van een write-behind
       flush die er nog niets van wist. Dat is de bedoelde ruil, geen bijvangst. */
    assert.equal(dataB.lastafworp, undefined, 'b past het wissen ook op zijn eigen werkkopie toe');
    await a.sluit(); await b.sluit();
  });

  test('SCHAKEL 2 -- het opstartpad haalt de grafsteen uit db.data', async () => {
    /* Hier gaat het om wat de node IN HANDEN heeft, niet om wat er in Postgres
       staat. Past het opstartpad de grafsteen niet toe, dan werkt de server
       gewoon door met gewiste gegevens -- ook als de flush ze nooit wegschrijft.
       Een kindproces, want server/db draagt module-state en kan maar een keer
       per proces opstarten. */
    const cp = require('child_process');
    const fs = require('fs'), os = require('os'), path = require('path');
    const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-grafsteen2-'));
    const a = nieuw();
    await verseTabel(a);
    await a.flush({ lastafworp: [{ id: 'AW-1' }] }, true);
    const start = () => {
      const r = cp.spawnSync(process.execPath, ['--experimental-sqlite', '-e',
        "const d=require('./server/db');(async()=>{d.load();await d.startPostgres();" +
        "console.log('HEEFT:'+(d.db.data.lastafworp!==undefined));process.exit(0);})()" +
        ".catch(e=>{console.log('FOUT:'+e.message);process.exit(1);});"],
        { encoding: 'utf8', cwd: path.join(__dirname, '..'),
          env: { ...process.env, RTG_DATA_DIR: TMP, DATABASE_URL: URL, RTG_STORE: 'postgres', SMTP_URL: '' } });
      return ((r.stdout || '') + (r.stderr || ''));
    };
    try {
      assert.match(start(), /HEEFT:true/, 'eerst heeft de node de collectie gewoon');
      await a.wisCollectie('lastafworp');
      assert.match(start(), /HEEFT:false/,
        'na de wis heeft hij hem niet meer -- ook al staat hij nog in de lokale snapshot');
    } finally {
      await a.sluit().catch(() => {});
      try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
    }
  });

  test('een gewiste naam mag opnieuw gevuld worden: een grafsteen is geen verbod', async () => {
    /* Belangrijk onderscheid. De grafsteen zegt "die staat van toen is weg",
       niet "deze naam mag nooit meer bestaan". Zou hij dat wel zeggen, dan zou
       een collectie die de applicatie later opnieuw aanmaakt stilzwijgend
       verdwijnen -- en dan hadden we het herrijzen geruild voor dataverlies. */
    const a = nieuw();
    await verseTabel(a);
    await a.flush({ lastafworp: [{ id: 'AW-1' }] }, true);
    await a.wisCollectie('lastafworp');

    await a.flush({ lastafworp: [{ id: 'AW-2' }] }, true);
    const uit = await nieuw().laadAlles();
    assert.deepEqual(uit.lastafworp, [{ id: 'AW-2' }], 'opnieuw vullen werkt gewoon');
    assert.deepEqual(uit.__grafstenen, [], 'en de grafsteen is daarmee opgeheven');
    await a.sluit();
  });

  test('ledger-topup maakt een gewiste KV-collectie niet opnieuw aan vóór een gewone flush', async () => {
    // Echte PG-adapter, grootboekrij en topup; geen serverboot- of generatieproef.
    const a = nieuw();
    const achter = require('../server/db/tx/pgachter')(a.pool);
    const maakTopup = require('../server/db/tx/topup');
    const { COLLECTIES, TX_SOORT, sleutelVan } = require('../server/db/tx/collecties');
    const { rijVan, lees } = require('../server/db/tx/rij');
    const ref = 'B-KV-GRAFSTEEN-' + process.pid;
    const rij = { ref, customerKey: ref, supplierCode: 'VAK', status: 'bevestigd',
      paid: false, wanneer: '2030-01-03 09:00', at: '2026-12-20T08:00:00.000Z' };
    const meldingen = [];
    try {
      await verseTabel(a);
      await achter.schema();
      assert.deepEqual(await achter.collectieMeta('boekingen'),
        { aanwezig: false, gewist: false, versie: null }, 'geen KV-rij is een expliciete bronstand');
      await a.flush({ boekingen: [] }, true);
      const leeg = await achter.collectieMeta('boekingen');
      assert.equal(leeg.aanwezig, true, 'een bestaande lege collectie is een andere stand');
      assert.equal(leeg.gewist, false);
      assert.match(leeg.versie, /^\d+$/);
      await a.flush({ boekingen: [rij] }, true);
      await achter.upsert([rijVan('boekingen', rij)]);
      assert.deepEqual(lees(await achter.vanSleutel('boeking', 'klant', ref, 10, 0)), [rij],
        'de gewiste boeking heeft werkelijk een leesbare ledgerkopie');
      assert.equal(await a.wisCollectie('boekingen'), true);
      const grafsteen = await achter.collectieMeta('boekingen');
      assert.equal(grafsteen.gewist, true);
      assert.notEqual(grafsteen.versie, leeg.versie);
      const db = { data: await a.laadAlles() };
      assert.equal(Object.hasOwn(db.data, 'boekingen'), false);
      const vul = maakTopup({ db, achter: () => achter, COLLECTIES,
        NAMEN: ['boekingen'], TX_SOORT, sleutelVan, lees });
      const verslag = await vul({ warn: tekst => meldingen.push(tekst) });
      assert.equal(Object.hasOwn(db.data, 'boekingen'), false, 'de topup zelf schept geen lege of gevulde lijst');
      // op PostgreSQL vult de start niets bij uit het grootboek (server/db/tx/topup.js); de afbraak op SQLite staat in txboekingen-behoud
      assert.deepEqual(verslag.boekingen, { gelezen: 0, teruggezet: 0 });
      assert.deepEqual(meldingen, []);
      assert.deepEqual(await achter.collectieMeta('boekingen'), grafsteen);
      await a.flush(db.data, true);
      assert.deepEqual(await achter.collectieMeta('boekingen'), grafsteen,
        'ook na de gewone flush blijft dezelfde KV-grafsteen staan');
      assert.equal((await achter.vanSleutel('boeking', 'klant', ref, 10, 0)).length, 1,
        'deze grens wist geen grootboekrij en beweert geen generatieherstel');
    } finally {
      await a.pool.query('DELETE FROM tx_ledger WHERE soort=$1 AND ref=$2', ['boeking', ref]).catch(() => {});
      await a.sluit();
    }
  });

  /* EEN GROTE GELDLIJST IN BLOKKEN (server/pg/blokken.js): twee nodes schrijven
     door elkaar en lezen elkaar bij, ook midden in elkaars commits. */
  test('blokken: twee nodes houden een grote lijst heel, en wissen laat geen blok achter', async t => {
    const oud = process.env.RTG_OPSLAG_BLOKKEN;
    process.env.RTG_OPSLAG_BLOKKEN = '1';
    const a = nieuw(), b = nieuw(), lezer = nieuw();
    t.after(async () => {
      if (oud === undefined) delete process.env.RTG_OPSLAG_BLOKKEN; else process.env.RTG_OPSLAG_BLOKKEN = oud;
      for (const x of [a, b, lezer]) await x.sluit().catch(() => {});
    });
    await verseTabel(a);
    const blokken = async () => (await a.pool.query("SELECT count(*)::int AS n FROM kv_blok WHERE key='payIdem'")).rows[0].n;
    const begin = Object.fromEntries(Array.from({ length: 6000 }, (_, i) => ['s' + i, { ref: 'r' + i, naam: 'Café 😀 ' + 'x'.repeat(i % 60) }]));
    const dataA = { payIdem: begin }, dataL = {};
    await a.flushVoorrang(dataA);
    assert.ok(await blokken() > 4, 'de lijst ligt in blokken');
    const dataB = await b.laadAlles();
    assert.deepEqual(dataB.payIdem, begin);
    Object.assign(dataL, await lezer.laadAlles());

    let klaar = false, gelezen = 0;
    const lezen = (async () => { while (!klaar) { await lezer.haalNieuwer(dataL, null); gelezen++; } })();
    const boek = (pg, data, wie) => (async () => {
      for (let i = 0; i < 25; i++) await pg.bewerkCollectie('payIdem', data, s => { s[wie + i] = { ref: wie + i }; });
    })();
    await Promise.all([boek(a, dataA, 'a'), boek(b, dataB, 'b')]);
    klaar = true; await lezen; await lezer.haalNieuwer(dataL, null);
    const vers = (await nieuwGelezen()).payIdem;
    assert.equal(Object.keys(vers).length, 6050, 'geen boeking van een van beide is verloren');
    assert.deepEqual(dataL.payIdem, vers, 'de meelezer heeft dezelfde lijst');
    assert.ok(gelezen > 2);

    // Teruggerold: niets van de schrijf blijft over, ook niet als basis voor de volgende.
    const aantal = await blokken(), los = require('../server/pg/blokken')({ pool: a.pool, versleutel: kluis.versleutel, ontsleutel: kluis.ontsleutel });
    const client = await a.pool.connect();
    await assert.rejects(() => los.leg(client, 'payIdem', '{}'), /zonder eerst te lezen/);
    await client.query('BEGIN');
    const rij = (await client.query("SELECT val, ver, weg FROM kv WHERE key='payIdem' FOR UPDATE")).rows[0];
    const tekst = (await los.open(client, 'payIdem', rij)).val.json;
    await los.leg(client, 'payIdem', tekst.slice(0, -1) + ',"weg":1}');
    await client.query('ROLLBACK'); client.release();
    assert.equal(await blokken(), aantal);
    await a.bewerkCollectie('payIdem', dataA, s => { s.na = 1; });
    assert.equal(Object.keys((await nieuwGelezen()).payIdem).length, 6051);

    // Uitgezet: de volgende schrijf legt weer een geheel neer. Wissen laat niets achter.
    process.env.RTG_OPSLAG_BLOKKEN = '0';
    await a.bewerkCollectie('payIdem', dataA, s => { s.uit = 1; });
    assert.equal(await blokken(), 0);
    assert.equal(Object.keys((await nieuwGelezen()).payIdem).length, 6052);
    process.env.RTG_OPSLAG_BLOKKEN = '1';
    await a.bewerkCollectie('payIdem', dataA, s => { s.aan = 1; });
    assert.ok(await blokken() > 4);
    assert.equal(await a.wisCollectie('payIdem'), true);
    assert.equal(await blokken(), 0, 'geen gewiste gegevens in de blokken');

    async function nieuwGelezen() { const n = nieuw(); try { return await n.laadAlles(); } finally { await n.sluit(); } }
  });

  /* DE TWEE LOGBOEKEN IN BLOKKEN: twee servers zetten er door elkaar regels bij (../server/db/aanhang.js), een derde leest mee. */
  test('blokken: beide logboeken blijven een hele keten als twee servers er regels bij zetten', async (t) => {
    const oud = process.env.RTG_OPSLAG_BLOKKEN;
    process.env.RTG_OPSLAG_BLOKKEN = '1';
    const a = nieuw(), b = nieuw(), lezer = nieuw();
    t.after(async () => {
      if (oud === undefined) delete process.env.RTG_OPSLAG_BLOKKEN; else process.env.RTG_OPSLAG_BLOKKEN = oud;
      for (const x of [a, b, lezer]) await x.sluit().catch(() => {});
    });
    await verseTabel(a);
    const keten = require('../server/lib/keten'), { commandHeel } = require('../server/lib/zegelketen');
    const { maakJournaal } = require('../server/kern/command/journaal');
    const journaal = (vak) => maakJournaal({ save: null, crypto: require('crypto'), vak: () => vak });
    const begin = { handelingLog: [], apiSpoor: {} }, j = journaal(begin.apiSpoor);
    for (let i = 0; i < 2500; i++) {
      begin.handelingLog.unshift(keten.hangAan(begin.handelingLog, { wie: 'user-' + i, pad: '/api/proef' }));
      j.noteer({ actor: 'user-' + i, actie: 'proef' });
    }
    await a.flush(begin, true);
    const dataA = await a.laadAlles(), dataB = await b.laadAlles(), dataL = await lezer.laadAlles();
    const stand = async () => new Map((await a.pool.query('SELECT key, naam FROM kv_blok')).rows.map((r) => [r.naam, r.key]));
    const eerst = await stand();
    assert.deepEqual([...new Set(eerst.values())].sort(), ['apiSpoor', 'handelingLog']);

    const kern = (n) => { const los = {}; journaal(los).noteer({ actor: n, actie: 'erbij' });
      const { vorig, zegel, ...k } = los.commandJournaal[0]; return k; };
    const zet = async (pg, data, wie) => { for (let i = 0; i < 20; i++) await pg.commitVerzoek(data, [
      { sleutel: 'apiSpoor', basisBestaat: true, waardeBestaat: true, basis: data.apiSpoor, aanhang: [kern(wie + i)] },
      { sleutel: 'handelingLog', basisBestaat: true, waardeBestaat: true, basis: data.handelingLog, aanhang: [{ wie: wie + i, pad: '/api/erbij' }] }]); };
    await Promise.all([zet(a, dataA, 'a'), zet(b, dataB, 'b')]);
    await lezer.haalNieuwer(dataL, null);
    const n = nieuw(); const vers = await n.laadAlles(); await n.sluit();
    assert.equal(vers.handelingLog.length, 2540); assert.equal(keten.verifieer(vers.handelingLog).ok, true);
    assert.equal(vers.apiSpoor.commandJournaalTotaal, 2540); assert.equal(commandHeel(vers.apiSpoor.commandJournaal), true);
    assert.deepEqual({ h: dataL.handelingLog, a: dataL.apiSpoor }, { h: vers.handelingLog, a: vers.apiSpoor }, 'de meelezer heeft hetzelfde');
    const nu = await stand(), gebleven = [...eerst.keys()].filter((x) => nu.has(x)).length;
    assert.ok(gebleven > eerst.size / 2, 'de meeste blokken zijn niet aangeraakt: ' + gebleven + ' van ' + eerst.size);
    // De schakelaar uit: de volgende regel legt beide weer als een geheel neer.
    process.env.RTG_OPSLAG_BLOKKEN = '0';
    await zet(a, dataA, 'uit');
    assert.equal((await stand()).size, 0);
  });
}
