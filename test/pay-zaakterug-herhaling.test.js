/* De echte Pay-eigenaar en grootboekregels, met gecontroleerde geheugenopslag
   en waardepoort voor fout/inflight-proeven. Alleen de laatste proef gebruikt
   echte SQLite en twee verse processen. Geen HTTP-eigenaarsbewijs, kill/crash,
   PG, provider of reconstructie van verdwenen oude ontvangsten. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { proefVrijgave } = require('../scripts/lib/proefvrijgave');
const KIND = '--pay-zaakterug-kind';
const ROOT = path.join(__dirname, '..');
const VRAAG = { codenaam: 'Lid-A', supplierCode: 'ZAAK-A', centen: 1370,
  bijlageCenten: 0, ref: 'BON-A', idem: 'terug:BON-A' };
const SLEUTEL = 'zaakterug:Lid-A:terug:BON-A';

// De JS-geldrail is hier expliciet; geen onbedoelde echte motor of provider.
process.env.RTG_MOTOR_GELD = 'schaduw';
process.env.RTG_RUST_ALLES_UIT = '1';
process.env.RTG_BETALEN_UIT = '0';

function payVoor({ db, save, bijeen, historie, vrijgave, waarde }) {
  // Alleen de verplichte montage van ongebruikte payout-callbacks is een fixture.
  const teruggangen = new Map();
  const betaalOpdrachten = { registreerTeruggang: (soort, fn) => teruggangen.set(soort, fn),
    maak: () => assert.fail('refund mag geen payout maken'),
    dienIn: () => assert.fail('refund mag geen payout verzenden') };
  return require('../server/kern/pay')({ db, save, bijeen, crypto, vrijgave, waarde,
    payBoekingenVoegToe: historie, betaal: { AANBIEDER: 'simulatie' }, betaalOpdrachten,
    keyVanCodenaam: c => ({ key: 'proef:' + c }), sseToCustomer() {},
    schoon: (x, n) => String(x ?? '').slice(0, n), betaaldienstKosten: () => 0 }).pay;
}
function geheugen(t) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-refund-geheugen-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const db = { data: {} }, stand = { saves: 0, commits: 0, commit: null, poort: null };
  const vrijgave = proefVrijgave({ map });
  const pay = payVoor({ db, vrijgave, save: () => { stand.saves++; },
    bijeen: async werk => { const r = await werk(); if (stand.commit) await stand.commit(); stand.commits++; return r; },
    historie: require('../server/kern/pay/loshistorie')(db),
    waarde: { positie: () => null, poort: a => stand.poort ? stand.poort(a) : null } });
  return { db, stand, pay, vrijgave };
}
async function betaald(pay, vraag = VRAAG) {
  if (vraag.centen) assert.equal(pay.boek({ van: 'extern:fixture', naar: pay.rekLid(vraag.codenaam),
    centen: vraag.centen, soort: 'fixture', ref: vraag.ref }).ok, true);
  const r = await pay.betaalZaak({ ...vraag, idem: 'betaal:' + vraag.ref });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r;
}
function geld(h) {
  return structuredClone({ saldi: h.db.data.paySaldi, regels: h.db.data.payBoekingen,
    idem: h.db.data.payIdem, afdruk: h.db.data.payIdemAfdruk });
}
function poort() {
  let open, bereikt;
  const wacht = new Promise(r => { open = r; });
  const binnen = new Promise(r => { bereikt = r; });
  return { open, binnen, wacht: async () => { bereikt(); await wacht; } };
}

if (process.argv.includes(KIND)) {
  kindWerk(process.argv.at(-1)).then(r => { console.log(JSON.stringify(r)); process.exit(0); },
    e => { console.error(e); process.exit(1); });
} else {
  test('Pay refund: leeg zaaksaldo leest de eigen ontvangst zonder nieuwe boeking', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    const eerste = await h.pay.terugZaak(VRAAG);
    assert.equal(eerste.ok, true);
    assert.equal(h.pay.saldoVan(h.pay.rekPartner(VRAAG.supplierCode)), 0);
    assert.equal(h.pay.saldoVan(h.pay.rekLid(VRAAG.codenaam)), VRAAG.centen);
    const voor = geld(h), saves = h.stand.saves;
    const replay = await h.pay.terugZaak({ ...VRAAG, oms: 'Vrije tekst mag wijzigen' });
    assert.deepEqual(replay, { ...eerste, herhaald: true });
    assert.deepEqual(geld(h), voor);
    assert.equal(h.stand.saves, saves);
    assert.equal(h.pay.sluitcontrole().klopt, true);
  });

  test('Pay refund: zaak, beide bedragen, ref en wijziging naar nul conflicteren ook bij leeg saldo', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    await h.pay.terugZaak(VRAAG);
    const voor = geld(h), saves = h.stand.saves;
    for (const anders of [{ supplierCode: 'ZAAK-B' }, { centen: 1371 }, { bijlageCenten: 1 },
      { ref: 'BON-B' }, { ref: null }, { centen: 0 }]) {
      assert.equal((await h.pay.terugZaak({ ...VRAAG, ...anders })).status, 409, JSON.stringify(anders));
      assert.deepEqual(geld(h), voor);
    }
    assert.equal(h.stand.saves, saves);
  });

  test('Pay refund: dezelfde ruwe idem geeft een ander lid geen ontvangst van A', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    await h.pay.terugZaak(VRAAG);
    const ander = { ...VRAAG, codenaam: 'Lid-B', ref: 'BON-B' };
    const voor = geld(h);
    const leeg = await h.pay.terugZaak(ander);
    assert.equal(leeg.status, 402);
    assert.equal(leeg.herhaald, undefined);
    assert.equal(leeg.terugBinding, undefined);
    assert.deepEqual(geld(h), voor);
    // De sleutelruimte is per lid: een eigen echte betaling blijft mogelijk.
    await betaald(h.pay, ander);
    const eigen = await h.pay.terugZaak(ander);
    assert.equal(eigen.ok, true);
    assert.equal(eigen.herhaald, undefined);
    assert.equal(eigen.terugBinding.lid, 'Lid-B');
    assert.equal(h.pay.saldoVan(h.pay.rekLid('Lid-B')), VRAAG.centen);
    assert.equal(h.db.data.payBoekingen.filter(b => b.soort === 'terug').length, 2);
    assert.equal(h.pay.sluitcontrole().klopt, true);
  });

  test('Pay refund: pure ontvangstlezer gebruikt uitsluitend de aangeboden bron en verandert niets', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    const eerste = await h.pay.terugZaak(VRAAG);
    const bron = structuredClone(h.db.data);
    Object.freeze(bron.payIdem[SLEUTEL].terugBinding);
    Object.freeze(bron.payIdem[SLEUTEL]); Object.freeze(bron.payIdem);
    Object.freeze(bron.payIdemAfdruk); Object.freeze(bron);
    // De actuele RAM-bron is expres anders dan de aangeboden bron uit de poort.
    h.db.data = {};
    const saves = h.stand.saves;
    const r = h.pay.ontvangstTerugZaak(VRAAG, bron);
    assert.deepEqual(r, { ...eerste, herhaald: true });
    r.terugBinding.ref = 'kopie, geen opslagmutatie';
    assert.equal(bron.payIdem[SLEUTEL].terugBinding.ref, VRAAG.ref);
    for (const anders of [{ supplierCode: 'ZAAK-B' }, { centen: 0 }, { bijlageCenten: 1 }, { ref: 'BON-B' }])
      assert.equal(h.pay.ontvangstTerugZaak({ ...VRAAG, ...anders }, bron).status, 409);
    assert.equal(h.pay.ontvangstTerugZaak(VRAAG, {}), null, 'beide ontvangstvelden ontbreken');
    assert.equal(h.pay.ontvangstTerugZaak({ ...VRAAG, codenaam: 'Lid-B' }, bron), null,
      'een andere lidruimte bevat geen ontvangst van A');
    assert.equal(h.pay.ontvangstTerugZaak(VRAAG, { payIdem: bron.payIdem }).status, 409);
    assert.equal(h.pay.ontvangstTerugZaak(VRAAG, { payIdemAfdruk: bron.payIdemAfdruk }).status, 409);
    assert.equal(h.pay.ontvangstTerugZaak(VRAAG, { payIdem: null }).status, 409);
    assert.equal(h.pay.ontvangstTerugZaak({ ...VRAAG, idem: null }, bron).status, 409);
    assert.deepEqual(h.db.data, {}, 'geen terugval naar of aanmaak in actuele RAM');
    assert.equal(h.stand.saves, saves);
  });

  test('Pay refund: inflight wacht vóór saldo en vóór een nog onbevestigde ontvangst', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    const g = poort(); h.stand.commit = g.wacht;
    const eerste = h.pay.terugZaak(VRAAG);
    await g.binnen;
    assert.equal(h.pay.saldoVan(h.pay.rekPartner(VRAAG.supplierCode)), 0);
    let klaar = false;
    const tweede = h.pay.terugZaak(VRAAG).then(r => { klaar = true; return r; });
    await new Promise(r => setImmediate(r));
    assert.equal(klaar, false, 'een RAM-ontvangst is nog geen bevestigde commit');
    const anders = await h.pay.terugZaak({ ...VRAAG, ref: 'BON-B' });
    assert.equal(anders.status, 409);
    g.open();
    const [a, b] = await Promise.all([eerste, tweede]);
    assert.equal(a.ok, true);
    assert.deepEqual(b, { ...a, herhaald: true });
    assert.equal(h.db.data.payBoekingen.filter(b => b.soort === 'terug').length, 1);
  });

  test('Pay refund: een gecontroleerd onbevestigde commit geeft beide wachtenden geen succes', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    const g = poort(); h.stand.commit = async () => { await g.wacht(); throw Error('fixture: commit onzeker'); };
    const eerste = h.pay.terugZaak(VRAAG);
    await g.binnen;
    const tweede = h.pay.terugZaak(VRAAG);
    g.open();
    const uit = await Promise.all([eerste, tweede]);
    for (const r of uit) { assert.equal(r.status, 503); assert.notEqual(r.ok, true); }
    assert.equal(Object.hasOwn(h.db.data.payIdem, SLEUTEL), false);
    // Geen uitspraak dat geld niet bewoog, en geen automatische herpoging:
    // deze geheugeninjectie bewijst geen rollback of herstel na een crash.
    assert.equal(h.db.data.payBoekingen.filter(b => b.soort === 'terug').length, 1);
  });

  test('Pay refund: beschermde ontvangst overleeft ringdruk en migreert via de bestaande bundel', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    const eerste = await h.pay.terugZaak(VRAAG);
    assert.equal(h.db.data.payIdem._keys.includes(SLEUTEL), false);
    for (let i = 0; i < 20000; i++) {
      const k = 'gewoon:' + i;
      h.db.data.payIdem._keys.push(k); h.db.data.payIdem[k] = { ok: true }; h.db.data.payIdemAfdruk[k] = 'fixture';
    }
    const idem = require('../server/kern/pay/idemlaag')({ d: () => h.db.data,
      save: () => { h.stand.saves++; }, bijeen: async f => f(), geldModus: 'schaduw', vrijgave: h.vrijgave,
      betaal: { AANBIEDER: 'simulatie' } }).metIdem;
    assert.equal((await idem('gewoon:nieuw', 'nieuw', () => ({ ok: true }))).ok, true);
    assert.equal(Object.hasOwn(h.db.data.payIdem, 'gewoon:0'), false, 'gewone ring werkt nog');
    assert.deepEqual(await h.pay.terugZaak(VRAAG), { ...eerste, herhaald: true });
    h.db.data.payIdem._keys.push(SLEUTEL); // bestaande geldige receipt nog in oude ring
    const geldVoor = structuredClone(h.db.data.paySaldi), regels = h.db.data.payBoekingen.length;
    const commits = h.stand.commits;
    assert.equal((await h.pay.terugZaak(VRAAG)).herhaald, true);
    assert.equal(h.stand.commits, commits + 1, 'behoudmigratie gebruikt de bestaande bundel');
    assert.equal(h.db.data.payIdem._keys.includes(SLEUTEL), false);
    assert.deepEqual(h.db.data.paySaldi, geldVoor);
    assert.equal(h.db.data.payBoekingen.length, regels);
  });

  test('Pay refund: legacy, ongebonden, corrupte en verweesde ontvangsten vragen herstel zonder write', async t => {
    const h = geheugen(t);
    await betaald(h.pay);
    await h.pay.terugZaak(VRAAG);
    const basis = geld(h);
    const fouten = [
      d => { delete d.payIdemAfdruk[SLEUTEL]; },
      d => { delete d.payIdemAfdruk; },
      d => { d.payIdemAfdruk[SLEUTEL] = ''; },
      d => { d.payIdemAfdruk[SLEUTEL] = 'zaakterug|Lid-A|ZAAK-A|1370|0'; delete d.payIdem[SLEUTEL].terugBinding; },
      d => { delete d.payIdem[SLEUTEL].terugBinding; },
      d => { d.payIdem[SLEUTEL].terugBinding.ref = 'ONJUIST'; },
      d => { d.payIdem[SLEUTEL].terugCenten++; },
      d => { d.payIdem[SLEUTEL].error = 'niet bevestigd'; },
      d => { d.payIdem[SLEUTEL].status = 503; },
      d => { d.payIdem[SLEUTEL].saldo = 'onzeker'; },
      d => { d.payIdem[SLEUTEL].bijlageOpen = 7; },
      d => { d.payIdem[SLEUTEL] = null; },
      d => { d.payIdem[SLEUTEL] = 'gelukt'; },
      d => { delete d.payIdem[SLEUTEL]; },
      d => { d.payIdem = []; },
      d => { d.payIdemAfdruk = null; }
    ];
    for (const beschadig of fouten) {
      h.db.data.paySaldi = structuredClone(basis.saldi);
      h.db.data.payBoekingen = structuredClone(basis.regels);
      h.db.data.payIdem = structuredClone(basis.idem);
      h.db.data.payIdemAfdruk = structuredClone(basis.afdruk);
      beschadig(h.db.data);
      const voor = geld(h), saves = h.stand.saves;
      assert.equal(h.pay.ontvangstTerugZaak(VRAAG, h.db.data).status, 409);
      const r = await h.pay.terugZaak(VRAAG);
      assert.ok([409, 503].includes(r.status), JSON.stringify(r));
      assert.notEqual(r.ok, true);
      assert.deepEqual(geld(h), voor);
      assert.equal(h.stand.saves, saves);
    }
  });

  test('Pay refund: tweede-legweigering bewaart bijlageOpen en betaalt het lid niet nogmaals', async t => {
    const h = geheugen(t), vraag = { ...VRAAG, bijlageCenten: 250 };
    await betaald(h.pay, vraag);
    let weigeringen = 0;
    h.stand.poort = a => {
      if (a.van === 'partner:ZAAK-A' && a.naar === 'extern:treasury') {
        weigeringen++; return { status: 409, error: 'fixture: RTG-bijlage nog niet bevestigd' };
      }
      return null;
    };
    const eerste = await h.pay.terugZaak(vraag);
    assert.equal(eerste.ok, true);
    assert.equal(eerste.terugCenten, VRAAG.centen);
    assert.equal(eerste.bijlageOpen, 250);
    assert.equal(h.pay.saldoVan('partner:ZAAK-A'), 250);
    const voor = geld(h);
    assert.deepEqual(h.pay.ontvangstTerugZaak(vraag, h.db.data), { ...eerste, herhaald: true });
    assert.deepEqual(await h.pay.terugZaak(vraag), { ...eerste, herhaald: true });
    assert.deepEqual(geld(h), voor);
    assert.equal(weigeringen, 1);
    assert.equal(h.pay.sluitcontrole().klopt, true);
  });

  test('Pay refund: throw op de tweede leg is geen volledig succes of bevestigde ontvangst', async t => {
    const h = geheugen(t), vraag = { ...VRAAG, bijlageCenten: 250 };
    await betaald(h.pay, vraag);
    h.stand.poort = a => {
      if (a.van === 'partner:ZAAK-A' && a.naar === 'extern:treasury') throw Error('fixture: tweede leg onzeker');
      return null;
    };
    await assert.rejects(h.pay.terugZaak(vraag), /tweede leg onzeker/);
    assert.equal(Object.hasOwn(h.db.data.payIdem, SLEUTEL), false);
    assert.equal(h.pay.saldoVan('lid:Lid-A'), VRAAG.centen, 'het eerste deel kan al bewogen hebben');
    assert.equal(h.pay.saldoVan('partner:ZAAK-A'), 250);
    // Volledige afwikkeling zonder receipt is bewust een afzonderlijk herstelcontract.
  });

  test('Pay refund: volledige bijlage, nulbedrag en noodstop behouden hun eigen afwikkeling', async t => {
    const h = geheugen(t), vraag = { ...VRAAG, bijlageCenten: 250 };
    await betaald(h.pay, vraag);
    assert.equal(h.vrijgave.zet('geld.intern_saldo', 'emergency_disabled',
      { wie: 'user-2', reden: 'noodstop in refundproef' }).ok, true);
    const r = await h.pay.terugZaak(vraag);
    assert.equal(r.terugCenten, VRAAG.centen + 250);
    assert.equal(r.bijlageOpen, undefined);
    assert.equal(h.pay.saldoVan('extern:treasury'), 0);
    assert.equal((await h.pay.terugZaak(vraag)).herhaald, true);
    const nul = { ...VRAAG, centen: 0, ref: 'BON-NUL', idem: 'terug:BON-NUL' };
    const n = await h.pay.terugZaak(nul);
    assert.equal(n.terugCenten, 0);
    assert.deepEqual(await h.pay.terugZaak(nul), { ...n, herhaald: true });
    assert.equal((await h.pay.terugZaak({ ...nul, centen: 1 })).status, 409);
    const nieuw = await h.pay.betaalZaak({ ...VRAAG, idem: 'nieuw-tijdens-noodstop' });
    assert.equal(nieuw.code, 'tijdelijk-uit');
    assert.equal(h.pay.sluitcontrole().klopt, true);
  });

  test('Pay refund: echte SQLite-herstart leest dezelfde ontvangst bij nul zaaksaldo zonder fysieke wijziging', t => {
    const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-refund-sqlite-'));
    t.after(() => fs.rmSync(map, { recursive: true, force: true }));
    const eerste = kind(map, 'maak');
    assert.equal(eerste.antwoord.ok, true);
    assert.equal(eerste.saldi['partner:ZAAK-A'], 0);
    const herstart = kind(map, 'herhaal');
    assert.deepEqual(herstart.antwoord, { ...eerste.antwoord, herhaald: true });
    assert.deepEqual(herstart.ontvangst, herstart.antwoord, 'de pure lezer herkent dezelfde herladen receipt');
    assert.deepEqual(herstart.voor, eerste.fysiek, 'de verse worker leest de werkelijk bewaarde ontvangsten');
    assert.deepEqual(herstart.fysiek, herstart.voor, 'replay herschrijft geen saldo, grootboek of receipt');
    assert.deepEqual(herstart.saldi, eerste.saldi);
    assert.deepEqual(herstart.regels, eerste.regels);
    assert.equal(herstart.regels.filter(b => b.soort === 'terug').length, 1);
  });
}

function kind(map, rol) {
  const r = spawnSync(process.execPath, [__filename, KIND, rol], { cwd: ROOT,
    env: { ...process.env, RTG_DATA_DIR: map, RTG_STORE: 'sqlite', NODE_ENV: 'test',
      DATABASE_URL: '', PG_URL: '', REDIS_URL: '', RTG_ENC_KEY: '', RTG_DEMO: '0', RTG_MAGNAAT_TEST: '0',
      RTG_ROL: '', RTG_VERRAAD: '', RTG_VERRAAD_DOEL: '', NODE_NO_WARNINGS: '1',
      RTG_SQLITE_VOLLEDIG_MS: '0', RTG_POLL_MS: '60000', TX_LEDGER_SQLITE: '1', TX_VEEG_MS: '3600000' },
    encoding: 'utf8', timeout: 20000, maxBuffer: 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
}
async function kindWerk(rol) {
  const p = require('../server/db');
  p.load();
  await p.startSqliteSync();
  const pay = payVoor({ db: p.db, save: p.save, bijeen: p.bijeen, historie: p.payBoekingenVoegToe,
    vrijgave: proefVrijgave({ map: path.join(process.env.RTG_DATA_DIR, 'refund-proefvrijgave') }) });
  function fysiek() {
    const { DatabaseSync } = require('node:sqlite');
    const sql = new DatabaseSync(path.join(process.env.RTG_DATA_DIR, 'store.db'), { readOnly: true });
    try { return sql.prepare("SELECT key,val,ver,deleted FROM kv WHERE key IN ('paySaldi','payBoekingen','payIdem','payIdemAfdruk') ORDER BY key").all(); }
    finally { sql.close(); }
  }
  if (rol === 'maak') await betaald(pay);
  const voor = fysiek();
  const antwoord = await pay.terugZaak(VRAAG);
  const ontvangst = pay.ontvangstTerugZaak(VRAAG, p.db.data);
  // Gewone afsluiting en verse processstart, geen kill- of providerclaim.
  await p.flushBijAfsluiten();
  return { antwoord, ontvangst, voor, fysiek: fysiek(), saldi: p.db.data.paySaldi, regels: p.db.data.payBoekingen };
}
