/* DE KASSA EN DE FACTUUR VAN EEN ZAAK BEVESTIGEN NIET WAT DE OPSLAG NOG NIET HEEFT.

   De schrijfproef mat onder `schrijf-verloren` twee geldroutes van de zaak als
   VALS_SUCCES: /api/supplier/pos/checkout (200, lasten gesloten -- en na de
   herstart weer open, terwijl een gast met RTG Pay al was afgeschreven) en
   /api/supplier/facturen/maak (200 met een factuurnummer dat nergens stond).
   Sinds 18 oktober 2026 lopen ze door een duurzame bundel: eenmaligVast() in
   kern/kassa/herhaling.js en boekVast() in kern/facturatie/motor.js.

   De vorm is die van de schrijfproef zelf: de wereld wordt EERLIJK opgezet (een
   open kamerrekening), daarna start dezelfde datamap opnieuw met het verraad.
   Een server die vanaf het begin liegt, kan geen rekening openen om af te
   rekenen -- dan meet de toets zijn opstelling in plaats van de route.

   Draai los: node --test test/zaakgeldduurzaam.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stopHard, stopNet } = require('./helper');
const { DatabaseSync } = require('node:sqlite');

const MAP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zgd-'));
const api = (base, pad, body, token) => fetch(base + '/api/' + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const zaak = async (base) => {
  const s = await api(base, 'supplier/login', { username: 'rahul', password: 'Imran' });
  assert.ok(s.body.token, 'de demozaak hoort in te loggen: ' + JSON.stringify(s.body).slice(0, 160));
  return s.body.token;
};

// Lees de echte factuurbron, inclusief rijversies. Alleen een HTTP-weigering
// bewijst niet dat een factuur of nummering ongewenst is weggeschreven.
function factuurStand() {
  const kv = new DatabaseSync(path.join(MAP, 'store.db'), { readOnly: true });
  try {
    const rijen = kv.prepare("SELECT key,val,ver,deleted FROM kv WHERE key IN ('facturen','factuurTeller') ORDER BY key").all();
    assert.equal(rijen.length, 2, 'de eerlijke ronde heeft beide factuurcollecties vastgelegd');
    assert.ok(rijen.every(r => r.deleted === 0));
    return rijen;
  } finally { kv.close(); }
}

let srv = null, eerlijkeSessie;
test.after(async () => { await stopHard(srv && srv.child); fs.rmSync(MAP, { recursive: true, force: true }); });

test('1. eerlijk: een kamerrekening openen, uitchecken en een factuur maken werkt', async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: MAP } });
  const tok = await zaak(srv.base);
  eerlijkeSessie = tok;
  const bon = await api(srv.base, 'supplier/pos/sale', { total: 12.5, method: 'kamer', room: 'Kamer-eerlijk',
    items: [{ name: 'Ontbijt', qty: 1, price: 12.5 }], idem: 'zgd-bon-1' }, tok);
  assert.equal(bon.status, 200, JSON.stringify(bon.body).slice(0, 200));
  const uit = await api(srv.base, 'supplier/pos/checkout', { room: 'Kamer-eerlijk', method: 'contant', idem: 'zgd-uit-1' }, tok);
  assert.equal(uit.status, 200, JSON.stringify(uit.body).slice(0, 200));
  /* De await-controle: een niet-afgewachte belofte serialiseert naar `{}`. */
  assert.equal(uit.body.ok, true);
  const f = await api(srv.base, 'supplier/facturen/maak', { soort: 'dienst', koperNaam: 'Proef Koper',
    regels: [{ omschrijving: 'Consult', aantal: 1, stuk: 80 }] }, tok);
  assert.equal(f.status, 200, JSON.stringify(f.body).slice(0, 200));
  assert.match(String(f.body.factuur && f.body.factuur.nummer), /\d/);

  /* De wereld voor ronde 2: een OPEN kamerrekening, eerlijk vastgelegd. */
  const open = await api(srv.base, 'supplier/pos/sale', { total: 20, method: 'kamer', room: 'Kamer-verraad',
    items: [{ name: 'Diner', qty: 1, price: 20 }], idem: 'zgd-bon-2' }, tok);
  assert.equal(open.status, 200);
  await stopNet(srv.child);
  assert.equal(srv.child.exitCode, 0, 'de eerlijke opbouw is netjes afgesloten en gespoeld');
  srv = null;
});

for (const verraad of ['schrijf-verloren', 'schrijf-faalt']) {
test('2. onder ' + verraad + ' geven uitchecken en factureren geen 2xx', async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: MAP, RTG_VERRAAD: verraad } });
  const voor = factuurStand();
  // De echte sessie is in ronde 1 uitgegeven en duurzaam bewaard. Een nieuwe
  // inlog schrijft zelf audit en zou onder schrijf-faalt de geldroute niet bereiken.
  const tok = eerlijkeSessie;
  assert.ok(tok, 'de eerlijke ronde heeft een echte zaakssessie uitgegeven');
  const uit = await api(srv.base, 'supplier/pos/checkout', { room: 'Kamer-verraad', method: 'contant', idem: 'zgd-uit-2' }, tok);
  assert.equal(uit.status, 503, 'uitchecken over een opslag die niets bewaart is een vals succes: ' + uit.status);
  const f = await api(srv.base, 'supplier/facturen/maak', { soort: 'dienst', koperNaam: 'Proef Koper',
    regels: [{ omschrijving: 'Consult', aantal: 1, stuk: 80 }] }, tok);
  assert.equal(f.status, 503, 'een factuurnummer dat nergens staat is een vals succes: ' + f.status);
  /* En een weigering van het werk zelf blijft zijn eigen antwoord. */
  const geen = await api(srv.base, 'supplier/pos/checkout', { room: 'Bestaat-niet', method: 'contant', idem: 'zgd-uit-3' }, tok);
  assert.equal(geen.status, 404);
  assert.deepEqual(factuurStand(), voor, 'weigering laat fysieke facturen, teller en rijversies ongewijzigd');
  await stopHard(srv.child);
  assert.equal(srv.child.signalCode, 'SIGKILL', 'de foutinjectieronde krijgt geen afsluitende save');
  srv = null;
});
}

/* 3. HET BERICHT KOMT NA DE COMMIT, en niet erin (18 oktober 2026).

   boekVast() zette boek() in de duurzame bundel, en boek() meldt de koper en
   mailt beide kanten voordat hij terugkeert -- dus VOOR de commit. De crashproef
   stierf op het meldmoment en vond geen factuur: het bericht ging aan de commit
   vooraf. Faalt die commit, dan heeft de koper een melding en een mail over een
   factuur die niet bestaat. Zonder opslag of server: de motor met een gecontroleerde collectiepoort
   die we zelf laten slagen of falen, en een logboek van de volgorde. */
function factuurMotor(commitSlaagt) {
  const log = [];
  const save = () => {};
  save.sleutels = () => {};
  const db = { data: { facturen: [], factuurTeller: 0, suppliers: [] } };
  const bewerkCollectie = (vorm, werk, opties) => {
    assert.deepEqual(require('./lib/vaste-poort').gewoon(vorm), { facturen: 'lijst', factuurTeller: 'teller', suppliers: 'lijst' });
    assert.deepEqual(opties, { duurzaam: true });
    const waarden = JSON.parse(JSON.stringify(db.data));
    const uit = werk(waarden, { bestaat: { facturen: true, factuurTeller: true, suppliers: true } });
    assert.equal(typeof uit?.then, 'undefined');
    assert.equal(db.data.facturen.length, 0, 'geen publicatie vóór de gecontroleerde commit');
    assert.equal(db.data.factuurTeller, 0, 'nummering blijft in de transactie');
    log.push('commit');
    if (!commitSlaagt) throw new Error('de opslag bevestigde niet');
    db.data = waarden;
    return uit;
  };
  const f = require('../server/kern/facturatie').maakFacturatie({ db, save, crypto: require('crypto'),
    findSupplier: () => null, keyVanCodenaam: async () => ({ key: 'user-proef', codename: 'Proef Koper' }),
    notify: () => log.push('melding'), sseToCustomer: () => log.push('sse'), sseToSupplier: () => log.push('sse'),
    automatisering: { factuurGeboekt: () => log.push('mail') }, bewerkCollectie });
  return { f, log, db };
}
const handFactuur = { soort: 'dienst', verkoperCode: 'proefzaak', verkoperNaam: 'Proefzaak',
  koper: { naam: 'Proef Koper' }, regels: [{ omschrijving: 'Consult', aantal: 1, stuk: 80 }], methode: 'factuur' };

test('3. boekVast meldt de koper pas NA de bevestigde commit', async () => {
  const { f, log } = factuurMotor(true);
  const r = await f.boekVast(JSON.parse(JSON.stringify(handFactuur)), 'Proef Koper');
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.equal(log[0], 'commit', 'niets mag de deur uit voor de commit: ' + log.join(','));
  assert.ok(log.includes('melding') && log.includes('mail'), 'na de commit hoort de koper het wel: ' + log.join(','));
});

test('4. faalt de commit, dan krijgt niemand een melding of mail over een factuur die niet bestaat', async () => {
  const { f, log, db } = factuurMotor(false);
  const r = await f.boekVast(JSON.parse(JSON.stringify(handFactuur)), 'Proef Koper');
  assert.equal(r.status, 503, JSON.stringify(r).slice(0, 200));
  assert.deepEqual(log, ['commit'], 'geen sein na een mislukte commit: ' + log.join(','));
  assert.deepEqual(db.data, { facturen: [], factuurTeller: 0, suppliers: [] }, 'factuur en teller blijven ongepubliceerd');
});
