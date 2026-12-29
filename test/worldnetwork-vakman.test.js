'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fixture = require('./lib/worldnetwork-fixture');
async function aanvraag(f) {
  let r = await f.mall.plaats('lid:A', 'ALFA', { sleutel: 'woning', wat: 'Woning isoleren', plek: 'Haarlem', verdieping: 'diensten', genre: 'bouw', budget: 3000 }, f.opties);
  assert.equal(r.ok, true, JSON.stringify(r)); let a = r.aanvraag;
  a = (await f.mall.reageer(f.zaak, a.id, { versie: a.versie, tekst: 'Ik kan deze klus opnemen', prijs: 4200 }, null, f.opties)).aanvraag;
  a = (await f.mall.kies('lid:A', a.id, 'BOUW', { versie: a.versie }, null, f.opties)).aanvraag;
  return a;
}
test('gekozen aanvraag wordt precies één offerte, ook na herladen en dubbele aanvaarding', async () => {
  const f = fixture(), a = await aanvraag(f), data = { versie: a.versie };
  const r = await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', data, null, f.opties);
  assert.equal(r.ok, true); assert.ok(r.aanvraag.offerte?.id);
  assert.equal(f.db.data.vakOffertes.length, 1);
  assert.equal(f.db.data.vakOffertes[0].omschrijving, 'Woning isoleren');
  f.herstart();
  const opnieuw = await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', data, null, f.opties);
  assert.equal(opnieuw.aanvraag.offerte.id, r.aanvraag.offerte.id);
  assert.equal(f.db.data.vakOffertes.length, 1);
});
test('overdracht weigert ingetrokken gezag vóór herhaling en schrijft niets bij opslagfout', async () => {
  const f = fixture(), a = await aanvraag(f), voor = structuredClone(f.db.data);
  f.fout(true);
  assert.equal((await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', { versie: a.versie }, null, f.opties)).status, 503);
  assert.deepEqual(f.db.data, voor); f.fout(false);
  const r = await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', { versie: a.versie }, null, f.opties);
  assert.equal(r.ok, true); f.recht(false);
  assert.equal((await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', { versie: a.versie }, null, f.opties)).status, 403);
});
test('vakfilter sluit de goudsmid uit; een reactie boven budget is zichtbaar', async () => {
  const f = fixture(), a = await aanvraag(f);
  assert.equal(f.mall.voorZaak({ ...f.zaak, code: 'GOUD', type: 'juwelier' }).aanvragen.length, 0);
  assert.equal(f.mall.mijn('lid:A').aanvragen[0].reacties[0].bovenBudget, true);
  assert.equal(f.mall.mijn('lid:B').aanvragen.length, 0);
  assert.equal(a.status, 'gegund');
});
test('offerte reserveert pas bij akkoord; uurcapaciteit, versie en herhaling blijven brongebonden', async () => {
  const f = fixture(), a = await aanvraag(f);
  const r = await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', { versie: a.versie }, null, f.opties);
  const id = r.aanvraag.offerte.id, datum = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const body = { id, versie: 1, prijs: 4200, datum, tijd: '10:00', duurMin: 120, geldigTot: new Date(Date.now() + 86400000).toISOString() };
  f.fout(true);
  assert.equal((await f.vak.offerteBewerk('offerteAntwoord', 'BOUW', body, f.opties)).status, 503);
  assert.equal(f.db.data.vakOffertes[0].status, 'aangevraagd'); f.fout(false);
  const o = await f.vak.offerteBewerk('offerteAntwoord', 'BOUW', body, f.opties);
  assert.equal(o.ok, true, JSON.stringify(o)); assert.equal(f.db.data.boekingen.length, 0);
  assert.equal((await f.vak.offerteAkkoord('lid:A', { id, versie: 1 }, f.opties)).status, 409);
  const akkoord = { id, versie: o.offerte.versie };
  const b = await f.vak.offerteAkkoord('lid:A', akkoord, f.opties);
  assert.equal(b.ok, true, JSON.stringify(b)); assert.equal(b.boeking.wanneer, datum + 'T10:00');
  f.herstart();
  assert.equal((await f.vak.offerteAkkoord('lid:A', akkoord, f.opties)).boeking.ref, b.boeking.ref);
  assert.equal(f.db.data.boekingen.length, 1);
  f.recht(false); assert.equal((await f.vak.offerteAkkoord('lid:A', akkoord, f.opties)).status, 403);
});
test('verlopen aanbod en inmiddels bezet tijdvak leveren geen tweede boeking op', async () => {
  const f = fixture(), a = await aanvraag(f);
  const r = await f.mall.zaakActie(f.zaak, a.id, 'aanvaard', { versie: a.versie }, null, f.opties);
  const id = r.aanvraag.offerte.id, datum = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const antwoord = await f.vak.offerteBewerk('offerteAntwoord', 'BOUW', { id, versie: 1, prijs: 4200, datum, tijd: '10:00', duurMin: 120, geldigTot: new Date(Date.now() + 86400000).toISOString() }, f.opties);
  assert.equal(antwoord.ok, true);
  const origineel = f.db.data.vakOffertes[0];
  f.db.data.vakOffertes.push({ ...origineel, id: 'OF-TWEE', customerKey: 'lid:B' });
  const b = await f.vak.offerteAkkoord('lid:A', { id, versie: 2 }, f.opties); assert.equal(b.ok, true);
  assert.equal((await f.vak.offerteAkkoord('lid:B', { id: 'OF-TWEE', versie: 2 }, f.opties)).status, 409);
  f.db.data.vakOffertes.find(o => o.id === 'OF-TWEE').geldigTot = '2000-01-01T00:00:00Z';
  assert.equal((await f.vak.offerteAkkoord('lid:B', { id: 'OF-TWEE', versie: 2 }, f.opties)).status, 409);
  assert.equal(f.db.data.boekingen.length, 1);
});
