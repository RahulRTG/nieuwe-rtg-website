/* EEN MODEBEZORGING EN EEN TAFEL WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL (nalezen van
   31 december 2026). Het lid had betaald, de winkel zag niets, en niemand vroeg het na.

   Draai los: node --test test/lusgeld-modebezorg.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { maakModebezorg } = require('../server/kern/modebezorg');

function wereld(t) {
  const winkel = { code: 'W', name: 'Winkel', type: 'retail', modebezorg: { aan: true, kosten: 5, gratisVanaf: 500, waardegrensId: 500 }, artikelen: [] };
  const data = { modeBezorg: [], retailApart: [{ id: 'a1', key: 'k', supplierCode: 'W', status: 'apart', vsku: 'v1', artikelNaam: 'Jas', price: 40 }] };
  const h = { zaak: winkel, data, bon: null, terug: [], lid: [], winkel: [], pay: true, in: async () => { throw new Error('weg'); } };
  const pay = { betaalZaak: o => h.in(o), ontvangstZaak: () => h.bon, terugZaak: async o => { h.terug.push([o.idem, o.centen]); return { ok: true, terugCenten: o.centen }; } };
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbl-')); t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  h.m = maakModebezorg({ db: { data }, save() {}, crypto, bewerkCollectie: async (n, f) => f(data[n] || (data[n] = {})), dataDir,
    findSupplier: c => (c === 'W' ? winkel : null), accounts: {}, notify: (k, x) => h.lid.push(x.body), notifySupplier: (k, x) => h.winkel.push(x.title),
    sseToCustomer() {}, sseToSupplier() {}, sseToOffice() {}, haversine: () => 1, etaMinutes: () => 1, leesUploadDataUrl() {}, payVan: () => (h.pay ? pay : null), facturatieVan: () => null });
  h.vraag = () => h.m.mbAanvraag('k', 'Codenaam', 'W', [{ apartId: 'a1' }], { adres: 'Straat 1', totaal: 45 });
  h.rij = () => data.modeBezorg[0];
  return h;
}
const JA = { ok: true };

test('de betaling lukte maar het lid komt niet terug: de uurronde maakt de bezorging af', async t => {
  const h = wereld(t); await h.vraag(); await h.m.mbGeld.verloop(); assert.equal(h.rij().status, 'wacht-op-betaling');
  h.bon = JA; h.in = async () => JA; await h.m.mbGeld.verloop(); await h.m.mbGeld.verloop();
  assert.equal(h.rij().status, 'aangevraagd'); assert.equal(h.m.mbWinkelOverzicht('W').open.length, 1);
  assert.deepEqual([h.winkel.length, h.lid.length, h.terug], [1, 1, []]);
});

test('ligt het stuk er niet meer, dan stopt de bezorging en komt het geld een keer terug', async t => {
  const h = wereld(t); await h.vraag(); h.data.retailApart[0].status = 'vervallen'; h.bon = JA;
  await h.m.mbGeld.verloop(); await h.m.mbGeld.verloop();
  assert.deepEqual([h.rij().status, h.terug], ['geannuleerd', [['mode-terug:' + h.rij().ref, 4500]]]);
});

test('het lid wist zijn account: het geld is terug voor zijn rekening weg is', async t => {
  const h = wereld(t); await h.vraag(); assert.equal(h.m.mbGeld.onzeker('k').length, 1); h.bon = JA; assert.deepEqual(h.m.mbGeld.onzeker('k'), []); await h.m.mbGeld.vertrek('k'); h.m.mbVergeet('k');
  assert.deepEqual([h.rij().status, h.terug.length, h.data.retailApart[0].bezorgRef], ['geannuleerd', 1, undefined]);
});

test('RTG Pay valt weg na een onzekere poging: de bezorging blijft staan en niemand leest "niets afgeschreven"', async t => {
  const h = wereld(t); await h.vraag(); h.pay = false; const r = await h.vraag();
  assert.equal(r.status, 503); assert.doesNotMatch(r.error, /niets afgeschreven/); assert.equal(h.data.modeBezorg.length, 1);
});

test('een gast die zijn account wist: een tafel die op betaling wacht stopt, en betaald geld gaat eerst terug', async () => {
  let bon = null; const terug = [], rij = { id: 'A', supplierCode: 'Z', customerKey: 'k', customerCodename: 'VOS', status: 'wacht-op-betaling', datum: '2099-01-01', tijd: '20:00',
    aanbetaling: { centen: 2000, betaalTot: '2099-01-01T00:00:00.000Z' } };
  const pay = { betaalZaak: async () => { throw new Error('weg'); }, ontvangstZaak: () => bon, terugZaak: async a => { terug.push([a.ref, a.centen]); return { ok: true, terugCenten: a.centen }; } };
  const geld = require('../server/kern/ervaring/tafel-aanbetaling')({ reserveringen: () => [rij], save() {}, notify() {}, notifySupplier() {}, sseToCustomer() {}, sseToSupplier() {},
    payVan: () => pay, codenaamVan: () => 'VOS', zaakVan: () => ({ code: 'Z', settings: {} }) }, { antwoordTot: () => null, naBetaling() {} });
  assert.equal((await geld.betaalTafel('k', 'A', 2000)).status, 503);
  assert.equal(geld.onzeker('k').length, 1); bon = JA; assert.deepEqual(geld.onzeker('k'), []);
  await geld.vertrek('k'); await geld.vertrek('k');
  assert.deepEqual([rij.status, terug], ['geannuleerd', [['A', 2000]]]);
});

test('een tafel met een onbevestigde betaling heet niet "nog niet betaald"', () => {
  const { beeld } = require('../server/kern/reservering/aanbetaling'), over = new Date(Date.now() + 600000).toISOString();
  const r = { supplierCode: 'Z', status: 'wacht-op-betaling', datum: '2099-01-01', tijd: '20:00', aanbetaling: { centen: 2000, betaalTot: over, poging: { at: over } } };
  const b = beeld(r, {}); assert.equal(b.onzeker, true); assert.match(b.uitleg, /nog niet bevestigd/); assert.doesNotMatch(b.uitleg, /Nog niet betaald/);
  delete r.aanbetaling.poging; assert.equal(beeld(r, {}).onzeker, false); assert.match(beeld(r, {}).uitleg, /Nog niet betaald/);
});

test('een tafel kort van tevoren: na het ja van de zaak blijft het geld bij haar, en de gast leest dat vooraf', () => {
  const R = require('../server/kern/reservering/aanbetaling'), zaak = { settings: { aanbetalingCenten: 1000 } }, begin = Date.now() + 3 * 3600000, z = require('../server/kern/tijdzone');
  const rij = (status, a) => ({ status, lastMinute: true, datum: z.datumIn(new Date(begin)), tijd: z.hhmmIn(new Date(begin)), aanbetaling: { centen: 2000, betaaldAt: 'x', ...a } });
  assert.match(R.voorwaarden(zaak, 2, true), /voordat de zaak ja zegt, dan krijgt u alles terug\..*later of komt u niet, dan houdt de zaak het bedrag/);
  assert.equal(R.opTijd(rij('aangevraagd', { vastNaJa: true }), zaak), true); assert.equal(R.opTijd(rij('bevestigd', { vastNaJa: true }), zaak), false);
  assert.equal(R.opTijd(rij('bevestigd'), zaak), true, 'wie eerder reserveerde houdt wat er toen stond');
  assert.match(R.beeld(rij('bevestigd', { vastNaJa: true }), zaak).uitleg, /Bij annuleren houdt de zaak dit bedrag/);
});

/* ONLINE KOPEN BIJ EEN WINKEL (besluit van de eigenaar, 31 december 2026). */
const klok = require('../server/lib/klok');
function online(t) {
  const h = wereld(t); h.data.retailApart = []; h.in = async () => JA;
  h.v = [{ vsku: 'j-s', kleur: 'zwart', maat: 'S', voorraad: 3 }, { vsku: 'j-m', kleur: 'zwart', maat: 'M', voorraad: 1 }];
  h.zaak.artikelen.push({ id: 'A1', naam: 'Jas', price: 40, varianten: h.v });
  h.zaak.modebezorg.post = true;
  h.koop = (items, o = {}) => h.m.mbAanvraag('k', 'Codenaam', 'W', items, { adres: 'Straat 1', wijze: 'post', pas: 'lifestyle', ...o });
  h.dag = async (n, f) => { const nu = klok.nu; klok.nu = () => nu() + n * 86400000; try { return await f(); } finally { klok.nu = nu; } };
  return h;
}

test('online: pas na het bevestigde bedrag gaat de voorraad eraf, en een tweede tik is dezelfde bestelling', async t => {
  const h = online(t), twee = [{ vsku: 'j-s', aantal: 2 }, { vsku: 'j-m' }];
  const vraag = await h.koop(twee, { sleutel: 's1' });
  assert.deepEqual([vraag.status, vraag.totaal, h.v[0].voorraad, h.data.modeBezorg.length], [409, 126.95, 3, 0]);
  const r = await h.koop(twee, { sleutel: 's1', totaal: 126.95 }), nog = await h.koop(twee, { sleutel: 's1', totaal: 126.95 });
  assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(nog.herhaald, true);
  assert.equal((await h.koop([{ vsku: 'j-s' }], { sleutel: 's1', totaal: 46.95 })).status, 409);
  assert.deepEqual([h.v.map(v => v.voorraad), h.data.modeBezorg.length], [[1, 0], 1]);
  assert.equal((await h.koop([{ vsku: 'j-m' }], { totaal: 46.95 })).status, 409, 'uitverkocht');
  assert.equal((await h.koop([{ vsku: 'j-s', aantal: -1 }])).status, 400);
  assert.equal((await h.koop([{ vsku: 'bestaat-niet' }])).status, 404);
});

test('online: annuleren geeft geld en voorraad een keer terug, en daarna verstuurt de winkel niets meer', async t => {
  const h = online(t); await h.koop([{ vsku: 'j-s', aantal: 2 }], { totaal: 86.95 }); const ref = h.rij().ref;
  assert.equal((await h.m.mbAnnuleer('ander', ref)).status, 404);
  const [a, b] = await Promise.all([h.m.mbAnnuleer('k', ref), h.m.mbAnnuleer('k', ref)]);
  assert.ok(a.ok && b.error); assert.equal((await h.m.mbAnnuleer('k', ref)).herhaald, true);
  assert.deepEqual([h.terug, h.v[0].voorraad, h.rij().status], [[['mode-terug:' + ref, 8695]], 3, 'geannuleerd']);
  assert.equal(h.m.mbVerstuur('W', ref, { vervoerder: 'Post' }).status, 409);
});

test('online: een onbetaalde bestelling laat de voorraad na een uur los', async t => {
  const h = online(t); h.in = async () => { throw new Error('weg'); };
  await h.koop([{ vsku: 'j-s' }], { totaal: 46.95 }); assert.equal(h.v[0].voorraad, 2);
  await h.m.mbGeld.verloop(); assert.equal(h.rij().status, 'wacht-op-betaling');
  await h.dag(0.1, () => h.m.mbGeld.verloop());
  assert.deepEqual([h.rij().status, h.v[0].voorraad, h.terug.length], ['geannuleerd', 3, 0]);
});

test('online: reageert de winkel niet, dan herinnert RTG haar en gaat na veertien dagen het geld terug', async t => {
  const h = online(t); await h.koop([{ vsku: 'j-s' }], { totaal: 46.95 });
  await h.dag(6, async () => { await h.m.mbGeld.ronde(); await h.m.mbGeld.ronde(); });
  assert.equal(h.winkel.filter(x => x === 'Bestelling wacht op u').length, 1);
  await h.dag(15, async () => { await h.m.mbGeld.ronde(); await h.m.mbGeld.ronde(); });
  assert.deepEqual([h.rij().status, h.terug.length, h.v[0].voorraad], ['geannuleerd', 1, 3]);
});

test('post: na veertien dagen stilte ontvangen, maar niet als het lid zegt dat er niets kwam', async t => {
  const h = online(t); await h.koop([{ vsku: 'j-s' }], { totaal: 46.95 }); const ref = h.rij().ref;
  assert.equal(h.m.mbVerstuur('W', ref, {}).status, 400);
  assert.ok(h.m.mbVerstuur('W', ref, { vervoerder: 'Post', volgcode: '3S1' }).ok);
  assert.equal(h.m.mbVerstuur('W', ref, { vervoerder: 'Anders' }).herhaald, true); assert.equal(h.rij().zending.volgcode, '3S1');
  assert.equal((await h.m.mbAnnuleer('k', ref)).status, 409);
  assert.ok((await h.m.mbOntvangst('k', ref, false)).ok);
  await h.dag(20, () => h.m.mbGeld.ronde()); assert.equal(h.rij().status, 'onderweg', 'de klok staat stil');
  const kwijt = online(t); await kwijt.koop([{ vsku: 'j-s' }], { totaal: 46.95 }); kwijt.m.mbVerstuur('W', kwijt.rij().ref, { vervoerder: 'Post' });
  assert.ok((await kwijt.m.mbRetour('W', kwijt.rij().ref, 'Kwijt bij de post', {})).ok);
  assert.deepEqual([kwijt.terug.length, kwijt.v[0].voorraad], [1, 2], 'geld terug, maar een kwijt pakket is geen voorraad');
  delete h.rij().nietOntvangen; await h.dag(20, () => h.m.mbGeld.ronde());
  assert.deepEqual([h.rij().status, h.data.retailApart[0].status], ['afgeleverd', 'bezorgd']);
});

test('post: boven de identiteitsgrens alleen een koerier, en een koerier neemt geen postpakket mee', async t => {
  const h = online(t); h.zaak.modebezorg.waardegrensId = 60;
  assert.match((await h.koop([{ vsku: 'j-s', aantal: 2 }])).error, /gaat niet per post/);
  await h.koop([{ vsku: 'j-s' }], { totaal: 46.95 });
  assert.equal(h.m.mbNeem('W', h.rij().ref, { name: 'x' }).status, 409);
  h.zaak.modebezorg.post = false; assert.equal((await h.koop([{ vsku: 'j-s' }])).status, 409);
});

test('commissie en omzet: het artikel telt, de bezorgkosten niet voor de commissie, een retour trekt af', async t => {
  const { modeomzet } = require('../server/kern/modebezorg/verkoopvorm');
  const h = online(t); await h.koop([{ vsku: 'j-s', aantal: 2 }], { totaal: 86.95 }); const b = h.rij();
  assert.deepEqual(modeomzet(h.data.modeBezorg, 'W'), [], 'nog niet geleverd is nog geen omzet');
  h.m.mbVerstuur('W', b.ref, { vervoerder: 'Post' }); await h.m.mbOntvangst('k', b.ref, true);
  const [{ v }] = h.m.mbGeld.verkopenVan('W');
  assert.deepEqual([v.total, v.status, v.customerTier, v.refunded], [80, 'bezorgd', 'lifestyle', false]);
  v.verkoopcommissie = { x: 1 }; assert.deepEqual(h.rij().verkoopcommissie, { x: 1 }, 'de uitkomst staat op de bestelling zelf');
  h.m.mbGeld.retourBetaald(b.ref, 4000, 'rt1'); h.m.mbGeld.retourBetaald(b.ref, 4000, 'rt1');
  assert.equal(h.m.mbGeld.verkopenVan('W')[0].v.terugbetaling.bedrag, 40);
  const som = modeomzet(h.data.modeBezorg, 'W').flatMap(s => s.items).reduce((n, i) => n + i.price * i.qty, 0);
  assert.equal(Math.round(som * 100), 4695);
  delete h.rij().koperPas; assert.equal(h.m.mbGeld.verkopenVan('W').length, 0, 'een bestelling van voor deze regel kost geen commissie');
});
