/* BEWIJS: echte tijdelijke PostgreSQL-database en fysieke factuurpoort.
   De betaalontvangst is hier een expliciet ingevoerde fixture met een door
   de echte eigenaar voorbereide opdracht; geen Pay-/provider-/HTTP-bewijs.
   De na-commithaak wordt afzonderlijk via de echte requestcontext bediend. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const url = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!url, 'factuurteller vereist de echte PostgreSQL-harness');
const kopie = x => JSON.parse(JSON.stringify(x));
const { maakFacturatie } = require('../server/kern/facturatie');
const maakHerstel = require('../server/kern/lidacties/factuur').maakBoekingFactuur;
const REF = 'RTG-PG-FACTUUR', KLANT = 'k:ALFA', ZAAK = 'PG-FACTUUR';
const sleutel = 'zaakbetaling:ALFA:boeking:' + REF;
const session = { key: KLANT, tier: 'business' };

test('Factuurteller PG: fysieke reeks, ontvangstbinding en rollback', { skip, timeout: 60000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), instanties = [];
  const kluis = require('../server/kluis'), { merge3 } = require('../server/db/merge');
  function nieuw() {
    const pg = require('../server/pg').maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } });
    instanties.push(pg); const db = { data: {} };
    const poort = (vorm, werk, opties) => pg.bewerkCollectie(vorm, db.data, werk, null, opties);
    const f = maakFacturatie({ db, save() { assert.fail('geen gewone save binnen fysieke factuurpoort'); },
      crypto, findSupplier: code => db.data.suppliers?.find(s => s.code === code), bewerkCollectie: poort });
    const pay = require('../server/kern/pay/zaakbetaling')({ d: () => db.data, schoon: x => String(x || ''),
      rekLid: c => 'lid:' + c, rekPartner: c => 'partner:' + c });
    const herstel = maakHerstel(f, { crypto, pay, liveCodename: () => 'ALFA' });
    return { pg, db, poort, f, herstel };
  }
  const a = nieuw(), b = nieuw();
  const blokken = require('../server/pg/blokken')({ pool: a.pg.pool, versleutel: kluis.versleutel, ontsleutel: kluis.ontsleutel });
  async function lees(k) {
    const r = await blokken.openLos(k, (await a.pg.pool.query('SELECT val,weg FROM kv WHERE key=$1', [k])).rows[0]);
    return r && !r.weg ? JSON.parse(r.val.json || kluis.ontsleutel(r.val)) : null;
  }
  const vormen = { suppliers: 'lijst', facturen: 'lijst', factuurTeller: 'teller', boekingen: 'lijst', payIdem: 'kaart', payIdemAfdruk: 'kaart' };
  let boeking;
  async function seedBetaald() {
    return a.poort(vormen, w => {
      boeking = { ref: REF, customerKey: KLANT, customerTier: 'business', customerCodename: 'ALFA',
        supplierCode: ZAAK, supplierName: 'PG zaak', service: { name: 'Dienst' }, price: 12.10,
        paid: true, payBetaaldCenten: 1210, payBijgelegdCenten: 0, betaalClaim: { poging: 'PG-poging' } };
      const opdracht = a.herstel.opdracht({ session, codenaam: 'ALFA', idem: 'boeking:' + REF, onderwerpen: [boeking] });
      assert.equal(opdracht.error, undefined);
      const plan = { versie: 1, klant: KLANT, codenaam: 'ALFA', supplierCode: ZAAK, soort: 'boeking', collectie: 'boekingen',
        idem: 'boeking:' + REF, regels: [{ ref: REF, gewicht: 1210, na: { betaalClaim: { poging: 'PG-poging' } } }], factuurOpdracht: opdracht };
      w.boekingen.push(kopie(boeking));
      w.payIdem[sleutel] = { ok: true, betaaldCenten: 1210, bijgelegdCenten: 0, lidBevestigd: true, zaakRef: REF, afhandeling: JSON.stringify(plan) };
      w.payIdemAfdruk[sleutel] = 'zaakbetaling|ALFA|' + ZAAK + '|1210|0';
    }, { duurzaam: true });
  }
  try {
    await a.pg.schema();
    await a.poort(vormen, w => { w.suppliers.push({ code: ZAAK, name: 'PG zaak', land: 'NL' }); }, { duurzaam: true });
    await t.test('twee verbindingen gebruiken de bestaande scalarreeks, ook voor een creditnota', async () => {
      const invoer = ref => ({ verkoperCode: ZAAK, ref, totaal: 12.10, btw: 21, betaald: false });
      const r = await Promise.all([a.f.boek(invoer('A')), b.f.boek(invoer('B'))]);
      r.forEach(x => assert.equal(x.ok, true)); assert.notEqual(r[0].factuur.nummer, r[1].factuur.nummer);
      const credit = await b.f.metCollecties({}, {}, (w, m) => {
        const body = { factuurId: r[0].factuur.id, verkoperCode: ZAAK, actor: 'PG-manager', reden: 'Afgesproken correctie',
          creditregels: [{ bronRegel: 0, bedragMinor: 100 }] };
        const p = m.creditnotaVoorbeeld(body); assert.equal(p.ok, true);
        return m.crediteerInBundel({ ...body, akkoord: true, bronVersie: p.bronVersie });
      });
      assert.equal(credit.ok, true); assert.equal(await lees('factuurTeller'), 3);
      assert.equal(new Set((await lees('facturen')).map(f => f.nummer)).size, 3);
    });
    await seedBetaald();
    await t.test('een fout op de receiptwrite rolt factuur, nummer en RAM samen terug', async () => {
      const voor = { data: kopie(a.db.data), facturen: await lees('facturen'), teller: await lees('factuurTeller'), receipt: await lees('payIdem') };
      await a.pg.pool.query("CREATE FUNCTION factuur_weiger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.key='payIdem' THEN RAISE EXCEPTION 'factuur-receipt-proef'; END IF; RETURN NEW; END $$");
      await a.pg.pool.query('CREATE TRIGGER factuur_weiger BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION factuur_weiger()');
      try { await assert.rejects(a.herstel.herstel(session, boeking, { actueel: () => true }), /factuur-receipt-proef/); }
      finally { await a.pg.pool.query('DROP TRIGGER factuur_weiger ON kv'); }
      assert.deepEqual(a.db.data, voor.data); assert.deepEqual(await lees('facturen'), voor.facturen);
      assert.equal(await lees('factuurTeller'), voor.teller); assert.deepEqual(await lees('payIdem'), voor.receipt);
    });
    await t.test('twee herstelworkers bevestigen dezelfde opdracht eenmaal', async () => {
      const r = await Promise.all([a.herstel.herstel(session, boeking, { actueel: () => true }), b.herstel.herstel(session, boeking, { actueel: () => true })]);
      r.forEach(x => assert.equal(x.ok, true)); assert.equal(r[0].factuur.id, r[1].factuur.id);
      const facturen = await lees('facturen'), ontvangst = (await lees('payIdem'))[sleutel];
      assert.equal(facturen.filter(f => f.ref === REF).length, 1);
      assert.equal(ontvangst.factuur.id, r[0].factuur.id); assert.equal(await lees('factuurTeller'), 4);
    });
    await t.test('onzekere bevestiging na COMMIT kan dezelfde receipt zonder extra nummer herlezen', async () => {
      const connect = a.pg.pool.connect.bind(a.pg.pool); let geraakt = false;
      a.pg.pool.connect = async () => {
        const c = await connect(), query = c.query.bind(c), release = c.release.bind(c);
        c.query = async (...args) => { const r = await query(...args); if (!geraakt && args[0] === 'COMMIT') { geraakt = true; throw Error('na-COMMIT-proef'); } return r; };
        c.release = (...args) => { c.query = query; c.release = release; return release(...args); }; return c;
      };
      try { await assert.rejects(a.herstel.herstel(session, boeking, { actueel: () => true }), /na-COMMIT-proef/); }
      finally { a.pg.pool.connect = connect; }
      assert.equal(geraakt, true);
      const r = await nieuw().herstel.herstel(session, boeking, { actueel: () => true });
      assert.equal(r.herhaald, true); assert.equal(await lees('factuurTeller'), 4);
    });
    await t.test('requestantwoord blijft factuur-open; bestaande na-commithaak start pas bij expliciete commitgrens', async () => {
      const verzoek = require('../server/db/verzoekcontext'), context = verzoek.nieuw();
      const voor = await lees('factuurTeller');
      const r = await verzoek.voer(context, () => a.herstel.afronden(session, boeking, { actueel: () => true }, true));
      assert.equal(r.factuurOpen, true); assert.equal(context.naCommit.length, 1);
      assert.equal(await lees('factuurTeller'), voor);
      // Alleen de haak wordt hier uitgevoerd, na de al bevestigde fixture-
      // ontvangst. Geen claim over de echte HTTP-middleware of Pay-COW.
      const haak = context.naCommit.shift(); context.open = false;
      const na = await haak(); assert.equal(na.ok, true); assert.equal(na.herhaald, true);
      assert.equal(await lees('factuurTeller'), voor);
    });
    await t.test('een laat COMMIT-antwoord zet de nieuwere levende teller niet terug', async () => {
      const connect = a.pg.pool.connect.bind(a.pg.pool), voor = await lees('factuurTeller');
      let meldCommit, hervat, gepauzeerd = false;
      const gecommit = new Promise(resolve => { meldCommit = resolve; });
      const doorgaan = new Promise(resolve => { hervat = resolve; });
      a.pg.pool.connect = async () => {
        const c = await connect(), query = c.query.bind(c), release = c.release.bind(c);
        c.query = async (...args) => {
          const r = await query(...args);
          if (!gepauzeerd && args[0] === 'COMMIT') { gepauzeerd = true; meldCommit(); await doorgaan; }
          return r;
        };
        c.release = (...args) => { c.query = query; c.release = release; return release(...args); }; return c;
      };
      const eerste = a.f.boek({ verkoperCode: ZAAK, ref: 'LATERE-PUBLICATIE', totaal: 12.10 });
      let eersteUit;
      try {
        // De echte eerste SQL-commit is klaar; alleen zijn terugmelding wacht.
        await Promise.race([gecommit, eerste.then(() => { throw Error('De COMMIT-grens werd niet bereikt.'); })]);
        const tweede = await a.f.boek({ verkoperCode: ZAAK, ref: 'EERDERE-PUBLICATIE', totaal: 12.10 });
        assert.equal(tweede.ok, true); assert.equal(a.db.data.factuurTeller, voor + 2);
      } finally { hervat(); a.pg.pool.connect = connect; eersteUit = await eerste; }
      assert.equal(eersteUit.ok, true);
      assert.equal(await lees('factuurTeller'), voor + 2);
      assert.equal(a.db.data.factuurTeller, voor + 2);
    });
  } finally { await Promise.allSettled(instanties.map(x => x.sluit())); await iso.close(); }
});


// Expliciete ontvangstfixture met echte PG-opslag. Dit meet de kosteloze
// herlezing en rollback; geen echte Pay-HTTP- of request-COW-eindketen.
test('Kosteloze boeking PG: geen factuurbron en geen commit bij geweigerd herstel', { skip, timeout: 60000 }, async t => {
  const iso = await require('./lib/living-world-pg-database')(url), instanties = [];
  const kluis = require('../server/kluis'), { merge3 } = require('../server/db/merge');
  const ref = 'PG-KOSTELOOS', idem = 'boeking:' + ref, key = 'zaakbetaling:ALFA:' + idem;
  const vorm = { boekingen: 'lijst', payIdem: 'kaart', payIdemAfdruk: 'kaart' };
  function nieuw() {
    const pg = require('../server/pg').maakPg({ url: iso.url, merge3, kluis, log: { warn() {} } });
    instanties.push(pg); const db = { data: {} };
    const poort = (typen, werk, opties) => pg.bewerkCollectie(typen, db.data, werk, null, opties);
    const pay = require('../server/kern/pay/zaakbetaling')({ d: () => db.data, schoon: x => String(x || '') });
    const f = maakFacturatie({ db, save() { assert.fail('geen gewone save'); }, crypto, bewerkCollectie: poort });
    return { pg, db, poort, herstel: maakHerstel(f, { crypto, pay, liveCodename: () => 'ALFA', bewerkCollectie: poort }) };
  }
  const a = nieuw();
  async function fysiek() { return (await a.pg.pool.query('SELECT key,val,ver,weg FROM kv ORDER BY key')).rows; }
  const at = '2026-12-20T12:00:00.000Z';
  const claim = { versie: 1, fase: 'betaling', poging: 'PG-nulpoging', ref, klant: KLANT, tier: session.tier,
    zaak: ZAAK, codenaam: 'ALFA', idem, wanneer: null, duurMin: 60, bron: 'PG-nulbron' };
  const oorspronkelijk = { ref, customerKey: KLANT, customerTier: session.tier, customerCodename: 'ALFA',
    supplierCode: ZAAK, supplierName: 'PG zaak', service: { name: 'Dienst', price: 0 }, price: 0,
    paid: false, status: 'wacht-op-betaling', betaalClaim: claim };
  const bron = JSON.stringify([ref, KLANT, ZAAK, 0, false, 'wacht-op-betaling', false, null, null, null,
    0, 0, 0, oorspronkelijk.wanneer, oorspronkelijk.service, claim]);
  const na = { paid: true, paidAt: at, puntenKorting: 0, regieKorting: 0, betaaldMet: 'app',
    status: 'aangevraagd', betaalClaim: { ...claim, fase: 'betaald' } };
  const boeking = { ...oorspronkelijk, ...na, payBetaaldCenten: 0, payBijgelegdCenten: 0 };
  const opdracht = a.herstel.opdracht({ session, codenaam: 'ALFA', idem, onderwerpen: [oorspronkelijk] });
  assert.equal(opdracht.error, undefined);
  const plan = { versie: 1, klant: KLANT, codenaam: 'ALFA', supplierCode: ZAAK, soort: 'boeking',
    collectie: 'boekingen', idem, at, fooi: 0, korting: 0, voordeel: 0,
    regels: [{ ref, bron, na, sparen: 0, reden: 'PG zaak', gewicht: 0 }], factuurOpdracht: opdracht };
  async function seed() {
    await a.poort(vorm, w => {
      w.boekingen = [kopie(boeking)];
      w.payIdem[key] = { ok: true, betaaldCenten: 0, bijgelegdCenten: 0, bijgeladen: 0, boeking: null, lidBevestigd: true, zaakRef: ref,
        afhandeling: JSON.stringify(plan) };
      w.payIdemAfdruk[key] = 'zaakbetaling|ALFA|' + ZAAK + '|0|0';
    }, { duurzaam: true });
  }
  try {
    await a.pg.schema(); await seed();
    await t.test('twee nieuwe workers bevestigen nul zonder factuurcollectie of nummer', async () => {
      for (let i = 0; i < 2; i++) {
        const r = await nieuw().herstel.herstel(session, kopie(boeking), { actueel: () => true });
        assert.equal(r.ok, true); assert.equal(r.factuurVereist, false);
        assert.equal(r.factuurOpen, false); assert.equal(r.factuur, null);
      }
      const rows = await fysiek(); assert.deepEqual(rows.map(r => r.key).sort(), Object.keys(vorm).sort());
      assert.deepEqual(JSON.parse(kluis.ontsleutel(rows.find(r => r.key === 'boekingen').val)), [boeking]);
    });
    for (const gebrek of ['gezag', 'binding']) await t.test('weigering ' + gebrek + ' rolt fysieke rijversies en lokale delta terug', async () => {
      await seed(); const b = nieuw();
      const goed = await b.herstel.herstel(session, kopie(boeking), { actueel: () => true });
      assert.equal(goed.ok, true, 'dezelfde bron was vóór de weigering bruikbaar');
      if (gebrek === 'binding') {
        await a.poort(vorm, w => {
          const p = JSON.parse(w.payIdem[key].afhandeling); p.factuurOpdracht.klant = 'k:ANDER';
          w.payIdem[key].afhandeling = JSON.stringify(p);
        }, { duurzaam: true });
      }
      b.db.data.payIdem['lokale-onbevestigde-delta'] = { proef: true };
      const ram = kopie(b.db.data), rows = await fysiek(); let controles = 0;
      const r = await b.herstel.herstel(session, kopie(boeking), { actueel: () => { controles++; return gebrek !== 'gezag'; } });
      assert.equal(r.status, gebrek === 'gezag' ? 403 : 409); assert.ok(r.error);
      assert.ok(controles > 0, 'gezag is binnen de fysieke callback gecontroleerd');
      assert.deepEqual(await fysiek(), rows, 'geen rijversie, ciphertext, grafsteen of lokale delta vastgelegd');
      assert.deepEqual(b.db.data, ram, 'geen publicatie na geweigerde controle');
    });
  } finally { await Promise.allSettled(instanties.map(pg => pg.sluit())); await iso.close(); }
});
