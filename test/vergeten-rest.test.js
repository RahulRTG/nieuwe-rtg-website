/* WAT NA EEN WISSING NOG WEG MOET, GAAT OOK WEG (server/kern/vergeten/rest.js).

   Een paspoortscan, een kluisbestand en een foto gaan pas van de schijf als de wissing vaststaat.
   Viel de server precies daartussen uit, of wilde een bestand niet weg, dan bleef het voorgoed
   staan: het lid was er niet meer, en niets keek er nog naar.

   Proef 1 tot 4 draaien op de regel zelf. Proef 5 gaat langs de gewone route, met een server die
   een bestand niet weg krijgt en daarna opnieuw start. Wat er gebeurt als de lijn wegvalt terwijl
   de wissing wordt vastgelegd staat in vergeten-samenloop.pg.test.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const maakRest = require('../server/kern/vergeten/rest');
const context = require('../server/db/verzoekcontext');
const { startServer, stop, stopNet, wachtOpWaarde, maakBetaaldRtgTestaccount } = require('./helper');

function opzet(weg = {}) {
  const db = { data: {} }, gedaan = [], fouten = [];
  const wegen = {};
  for (const soort of ['scans', 'account', 'media', 'kluis', 'gids', 'transacties']) {
    wegen[soort] = async (wat) => { if (weg[soort]) await weg[soort](wat); gedaan.push(soort + ' ' + wat); };
  }
  const inSlot = async (werk) => { const w = { vergeetRest: db.data.vergeetRest || [] }; werk(w); db.data.vergeetRest = w.vergeetRest; };
  const rest = maakRest({ db, inSlot, weg: wegen });
  const stil = async (doe) => { const oud = console.error; console.error = (...a) => fouten.push(a.join(' ')); try { return await doe(); } finally { console.error = oud; } };
  return { db, gedaan, fouten, rest, stil };
}
const STUKKEN = () => new Set([{ soort: 'scans', wat: 7 }, 'foto.jpg', { soort: 'kluis', wat: 'brief.bin' }, { soort: 'gids', wat: 'user-7' }]);

test('1. alles weg: de opdracht stond er vóór het werk en is daarna ook weg', async () => {
  const o = opzet();
  const opdracht = o.rest.leg(STUKKEN());
  assert.deepEqual(o.db.data.vergeetRest.map((r) => r.stukken), [[{ soort: 'scans', wat: 7 }, { soort: 'gids', wat: 'user-7' }, { soort: 'media', wat: 'foto.jpg' },
    { soort: 'kluis', wat: 'brief.bin' }]], 'hij gaat mee in het vastleggen');
  assert.deepEqual(o.gedaan, [], 'en er is nog niets weg');
  await o.rest.maakAf(opdracht);
  assert.deepEqual(o.gedaan, ['scans 7', 'gids user-7', 'media foto.jpg', 'kluis brief.bin']);
  assert.deepEqual(o.db.data.vergeetRest, []);
  assert.equal(o.rest.leg(new Set()), null, 'is er niets te wissen, dan komt er ook geen opdracht');
  assert.deepEqual(o.db.data.vergeetRest, []);
  await o.rest.maakAf(null);
});

test('wie hij is gaat eerst: zijn account wacht niet op het grootboek, hoe laat het er ook bij kwam', async () => {
  let door; const traag = new Promise((r) => { door = r; }), o = opzet({ transacties: () => traag });
  const werk = o.rest.maakAf(o.rest.leg(new Set([{ soort: 'transacties', wat: 'user-7' }, 'foto.jpg', { soort: 'account', wat: 7 }, { soort: 'scans', wat: 7 }])));
  await wachtOpWaarde(() => o.gedaan.length === 2, { ms: 2000, stap: 5, wat: 'het account en de scans' });
  assert.deepEqual(o.gedaan, ['scans 7', 'account 7'], 'het grootboek hangt nog, en hij is al weg');
  door(); await werk;
  assert.deepEqual(o.gedaan, ['scans 7', 'account 7', 'transacties user-7', 'media foto.jpg']);
});

test('2. wil één stuk niet weg, dan gaat de rest wel en blijft de opdracht staan tot het lukt', async () => {
  let dicht = true;
  const o = opzet({ media: () => { if (dicht) throw Object.assign(new Error('opslag van wilma onbereikbaar'), { code: 'ECONNREFUSED' }); } });
  await o.stil(() => o.rest.maakAf(o.rest.leg(STUKKEN())));
  assert.deepEqual(o.gedaan, ['scans 7', 'gids user-7', 'kluis brief.bin']);
  assert.equal(o.db.data.vergeetRest.length, 1, 'de opdracht staat er nog');
  assert.equal(o.fouten.length, 1);
  assert.match(o.fouten[0], /nog niet helemaal af en wordt opnieuw geprobeerd: ECONNREFUSED/);
  assert.equal(await o.stil(() => o.rest.hervat()), 0, 'nog steeds dicht: niet als gelukt geteld');
  dicht = false;
  assert.equal(await o.rest.hervat(), 1);
  assert.deepEqual(o.db.data.vergeetRest, []);
  assert.ok(o.gedaan.includes('media foto.jpg'));
  assert.equal(await o.rest.hervat(), 0, 'daarna is er niets meer te doen');
});

test('3. een soort die deze server niet kent, telt niet als weg', async () => {
  const o = opzet();
  o.db.data.vergeetRest = [{ id: 'later', stukken: [{ soort: 'hologram', wat: 'x' }, { soort: 'kluis', wat: 'y.bin' }] }, null];
  assert.equal(await o.stil(() => o.rest.hervat()), 0);
  assert.deepEqual(o.gedaan, ['kluis y.bin']);
  assert.equal(o.db.data.vergeetRest.length, 2);
  assert.match(o.fouten[0], /onbekende soort "hologram"/);
});

test('4. in een verzoek met een commit gebeurt er niets tot die er is, en bij een botsing helemaal niets', async () => {
  const o = opzet(), ctx = context.nieuw();
  await context.voer(ctx, () => o.rest.maakAf({ id: 'a', stukken: [{ soort: 'kluis', wat: 'een.bin' }] }));
  assert.deepEqual(o.gedaan, [], 'vóór de commit is er niets weg');
  context.voer(ctx, () => context.draaiNaCommit(ctx));
  await wachtOpWaarde(() => o.gedaan.length === 1, { ms: 2000, stap: 5, wat: 'het werk na de commit' });

  const mis = context.nieuw();
  await context.voer(mis, () => o.rest.maakAf({ id: 'b', stukken: [{ soort: 'kluis', wat: 'twee.bin' }] }));
  context.sluit(mis); context.voer(mis, () => context.draaiNaCommit(mis));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(o.gedaan, ['kluis een.bin'], 'een wissing die niet landde, wist ook geen bestand');
});

test('4b. wat nog niet weg mag wacht zonder storing: de rest is klaar en alleen dat stuk blijft staan', async () => {
  let mag = false, geschreven = 0;
  const o = opzet({ gids: () => (mag ? undefined : maakRest.WACHT) });
  const zien = [], rest = maakRest({ db: o.db, inSlot: async (werk) => { geschreven++; werk(o.db.data); }, weg: {
    kluis: async () => {}, gids: async (wat, at) => { zien.push([wat, at]); return mag ? undefined : maakRest.WACHT; } } });
  const opdracht = rest.leg(new Set([{ soort: 'kluis', wat: 'a.bin' }, { soort: 'gids', wat: 'user-7' }]));
  await o.stil(() => rest.maakAf(opdracht));
  assert.deepEqual(o.db.data.vergeetRest.map((r) => [r.id, r.at, r.stukken]), [[opdracht.id, opdracht.at, [{ soort: 'gids', wat: 'user-7' }]]]);
  assert.deepEqual(zien, [['user-7', opdracht.at]], 'hij krijgt het moment van de wissing');
  assert.equal(await o.stil(() => rest.hervat()), 0);
  assert.deepEqual([o.fouten, geschreven], [[], 1], 'geen melding, en elk uur wachten schrijft niets');
  mag = true;
  assert.equal(await rest.hervat(), 1);
  assert.deepEqual(o.db.data.vergeetRest, []);
});

/* ---------- na de termijn: bestellingen los van het lid (server/opzet/vergeetlos.js) ---------- */
const DAG = 864e5, sinds = (n) => new Date(Date.now() - n * DAG).toISOString();
function zaak() {
  const rij = (ref, key, naam, extra) => ({ ref, customerKey: key, customerCodename: naam, customerTier: 'rtg', supplierCode: 'A', status: 'geserveerd', total: 12, at: sinds(90), ...extra });
  const W = ['user-7', 'Stille Havik 47C9'], B = ['user-70', 'Stille Havik 47C8'];
  const data = { orders: [rij('O1', ...W, { idem: 'user-7:x', log: [{ door: W[1], tekst: 'Voor ' + W[1] }] }), rij('O2', ...B)], boekingen: [rij('B1', ...W)], rides: [rij('R1', ...W), rij('R2', ...B)],
    careBoekingen: [{ ref: 'C1', key: W[0], codenaam: W[1], status: 'afgerond', at: sinds(90) }] };
  const boek = { orders: [rij('O0', ...W), rij('O1', ...W)], boekingen: [] }, archief = { orders: [rij('OA', ...W)], boekingen: [] }, geschreven = [];
  const db = { data };
  const opslag = { txZonderVeeg: async (w) => w(), ordersVanKlant: () => [], boekingenVanKlant: () => [],
    txLedgerAlles: async (naam, key) => JSON.parse(JSON.stringify(boek[naam].filter((r) => r.customerKey === key))),
    txLedgerSchrijf: async (naam, rijen) => { geschreven.push(...rijen.map((r) => r.ref)); for (const r of rijen) { const i = boek[naam].findIndex((x) => x.ref === r.ref); if (i < 0) boek[naam].push(r); else boek[naam][i] = r; } } };
  const slot = async (soorten, werk) => { for (const t of Object.keys(soorten)) data[t] = data[t] || (soorten[t] === 'lijst' ? [] : {}); return werk(data); };
  const kern = { db, archief: { herschrijf: (naam, key, pas) => archief[naam].filter((r) => r.customerKey === key && pas(r)).length } };
  return { data, boek, archief, geschreven, W, B, los: (dagen, at) => require('../server/opzet/vergeetlos')(kern, slot, { opslag, dagen }).los('user-7', at) };
}

test('4c. bestellingen, boekingen, ritten en zorg gaan na de termijn los van het lid, en van een ander niet', async () => {
  const z = zaak(), voor = JSON.stringify([z.data, z.boek, z.archief]);
  assert.equal(await z.los(null, sinds(9999)), maakRest.WACHT, 'zonder vastgestelde termijn gebeurt er niets');
  assert.equal(require('../server/bewaarveger').STANDAARD.loskoppelDagen, null, 'een jurist of accountant stelt hem vast, niet de code');
  assert.equal(await z.los(30, sinds(29)), maakRest.WACHT);
  assert.equal(await z.los(30, 'onzin'), maakRest.WACHT);
  assert.equal(JSON.stringify([z.data, z.boek, z.archief]), voor);

  z.data.boekingen[0].status = 'bevestigd'; z.data.boekingen[0].datum = new Date(Date.now() + 5 * DAG).toISOString().slice(0, 10);
  assert.equal(await z.los(30, sinds(31)), maakRest.WACHT, 'er loopt nog een boeking');
  z.data.boekingen[0].status = 'voltooid';
  const lijst = z.data.orders;
  assert.equal(await z.los(30, sinds(31)), undefined);
  const alles = JSON.stringify([z.data, z.boek, z.archief]);
  assert.doesNotMatch(alles, /user-7(?!0)|47C9/);
  assert.notEqual(z.data.orders, lijst, 'een nieuwe lijst, zodat de index op de klant opnieuw wordt opgebouwd');
  const o = z.data.orders[0];
  assert.deepEqual([o.ref, o.total, o.customerKey, o.customerCodename, o.customerTier, o.log[0].tekst], ['O1', 12, '(verwijderd)', '(verwijderd)', 'rtg', 'Voor (verwijderd)']);
  assert.deepEqual([z.data.orders[1].customerKey, z.data.rides[1].customerCodename], z.B);
  assert.deepEqual(z.geschreven.sort(), ['B1', 'O0', 'O1'], 'ook wat alleen nog in het grootboek stond');
  assert.equal(z.archief.orders[0].customerKey, '(verwijderd)');
});

test('5. de server kreeg een kluisbestand niet weg: het lid is gewist, en na een herstart is het bestand dat ook', { timeout: 120000 }, async (t) => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-rest-')), kluis = path.join(map, 'bestanden');
  const env = { RTG_DEMO: '1', RTG_STORE: 'json', SMTP_URL: '', RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '' };
  let srv = await startServer({ env });
  t.after(async () => { await stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); });
  const api = async (pad, body, token) => {
    const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    assert.equal(r.status, 200, pad + ': ' + (await r.clone().text()).slice(0, 200));
    return r.json();
  };
  const { token } = await api('/api/auth/register', { name: 'Wilma Restproef', email: 'wilma-rest@voorbeeld.test', password: 'Geheim123!', phone: '0612345678', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  maakBetaaldRtgTestaccount(map, 'wilma-rest@voorbeeld.test');
  const upload = (naam) => api('/api/bestanden/upload', { naam, dataUrl: 'data:text/plain;base64,' + Buffer.from('van Wilma: ' + naam).toString('base64') }, token);
  await upload('brief.txt');
  const [eerste] = fs.readdirSync(kluis), hier = path.join(kluis, eerste), opzij = path.join(map, 'opzij.bin');
  await upload('foto.txt');
  // op de plek van het bestand staat nu iets wat niet als bestand weg te halen is
  fs.renameSync(hier, opzij); fs.mkdirSync(hier);

  await api('/api/privacy/delete', {}, token);
  assert.deepEqual(fs.readdirSync(kluis), [eerste], 'het andere bestand is wel weg');
  await stopNet(srv.child);
  const stand = JSON.parse(fs.readFileSync(path.join(map, 'db.json'), 'utf8'));
  assert.equal(stand.vergeetRest.length, 1, 'er staat een opdracht voor wat bleef liggen');
  assert.ok(stand.vergeetRest[0].stukken.some((s) => s.soort === 'kluis' && s.wat === eerste));
  assert.doesNotMatch(JSON.stringify(stand.vergeetRest), /wilma|restproef|voorbeeld/i, 'zonder naam of adres');

  fs.rmdirSync(hier); fs.renameSync(opzij, hier); // de opslag doet het weer
  srv = await startServer({ env });
  await wachtOpWaarde(() => !fs.existsSync(hier), { ms: 15000, wat: 'dat het bestand alsnog weg is' });
  await stopNet(srv.child);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(map, 'db.json'), 'utf8')).vergeetRest, [], 'en de opdracht ook');
});
