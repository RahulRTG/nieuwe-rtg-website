/* EEN VERBLIJF WAARVAN HET ANTWOORD OP DE BETALING WEGVIEL, en een verhuurder die afzegt als
   het verblijf al begon (nalezen van 31 december 2026). Met de echte modules van RTG Thuis
   en een nagemaakte RTG Pay.

   Draai los: node --test test/lusgeld-thuis.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const dag = n => plusDagen(datumIn(), n);
const ONZEKER = /geen bevestiging van je betaling.*vanzelf terug/;

function proef() {
  const data = {}, h = { post: [], terug: [], host: [], bon: null, dicht: null, uit: null, in: async () => { throw new Error('weg'); } };
  const pay = { vrijgavePoort: { verblijfVasthouden: () => h.dicht }, rekLid: c => 'lid:' + c, rekPartner: c => 'partner:' + c,
    ontvangstZaak: () => h.bon, betaalZaak: o => h.in(o), terugZaak: async o => { if (h.uit) return h.uit; h.terug.push([o.idem, o.centen]); return { ok: true }; },
    boekAsync: async o => { h.host.push(o.centen); return { ok: true }; } };
  const { thuis } = require('../server/kern/thuis')({ db: { data }, save() {}, crypto, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200),
    reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {}, payVan: () => pay, facturatieVan: () => null, klachtVan: () => false,
    seinen: { notify: (k, x) => h.post.push(k + ': ' + x.body), notifySupplier() {}, keyVan: async c => ({ key: c }) } });
  h.thuis = thuis;
  h.boek = async () => { const id = thuis.thuisHuisZet('Host', { titel: 'Huis', plaats: 'Ibiza', prijs: 100, maxGasten: 2, instant: true }, null).huis.id;
    const x = await thuis.thuisBoek('Gast', { id, van: dag(5), tot: dag(7), gasten: 1 }); return data.thuisBoekingen.find(b => b.ref === x.boeking.ref); };
  h.betaal = b => thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 200 });
  h.weg = async () => { const b = await h.boek(); assert.equal((await h.betaal(b)).status, 503); return b; };
  h.gast = () => h.post.filter(x => x.startsWith('Gast')).join(' | ');
  return h;
}
const JA = { ok: true };

test('het antwoord viel weg en de gast annuleert: 200 euro terug bij het annuleren, precies een keer', async () => {
  const h = proef(), b = await h.weg(); h.bon = JA;
  const r = await h.thuis.thuisAnnuleer('Gast', b.ref);
  assert.deepEqual([r.ok, r.terug, b.status], [true, 200, 'geannuleerd']);
  await h.thuis.thuisVerloop(); await h.thuis.thuisVerloop();
  assert.deepEqual([h.terug, h.host], [[['thuis-terug:' + b.ref + ':laat', 20000]], []]);
});

test('de verhuurder annuleert: de gast leest niet "niets betaald" en krijgt alles terug', async () => {
  const h = proef(), b = await h.weg(); h.bon = JA;
  assert.equal((await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Lekkage in huis')).terug, 200);
  assert.deepEqual(h.terug.map(x => x[1]), [20000]); assert.match(h.gast(), /Je krijgt alles terug/); assert.doesNotMatch(h.gast(), /niets betaald/);
});

test('de betaling blijkt pas na het annuleren: tot dan is het onzeker, daarna gaat zij helemaal terug', async () => {
  for (const wie of ['gast', 'host']) {
    const h = proef(), b = await h.weg();
    if (wie === 'gast') assert.match((await h.thuis.thuisAnnuleer('Gast', b.ref)).let, ONZEKER); else await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Lekkage in huis');
    assert.match(h.gast(), ONZEKER, wie); assert.doesNotMatch(h.gast(), /niets (betaald|afgeschreven)/);
    assert.match(h.thuis.thuisGastZicht(b).geld.onzeker, ONZEKER);
    await h.thuis.thuisVerloop(); assert.equal(h.terug.length, 0);
    h.bon = JA; await h.thuis.thuisVerloop(); await h.thuis.thuisVerloop();
    assert.deepEqual([h.terug.map(x => x[1]), h.host], [[20000], []], wie); assert.match(h.gast(), /200,00 terug naar je RTG Pay/);
    assert.equal(h.thuis.thuisGastZicht(b).geld.onzeker, null);
  }
});

test('niet op tijd bevestigd: vervallen zonder "niets afgeschreven", en later geld gaat terug', async () => {
  const h = proef(), b = await h.weg(); b.betaalVoor = new Date(Date.now() - 1000).toISOString();
  await h.thuis.thuisVerloop(); assert.equal(b.status, 'geannuleerd'); assert.match(h.gast(), ONZEKER); assert.doesNotMatch(h.gast(), /niets afgeschreven/);
  h.bon = JA; await h.thuis.thuisVerloop(); assert.deepEqual(h.terug.map(x => x[1]), [20000]);
});

test('de poort ging dicht en zij spreken het zelf af: een betaling die toch lukte gaat terug, het verblijf blijft', async () => {
  const h = proef(), b = await h.weg(); h.dicht = { error: 'dicht' };
  assert.match((await h.betaal(b)).melding, ONZEKER); assert.equal(b.status, 'bevestigd');
  h.bon = JA; await h.thuis.thuisVerloop(); await h.thuis.thuisVerloop();
  assert.deepEqual([h.terug.map(x => x[1]), h.host, b.status], [[20000], [], 'bevestigd']);
});

test('terugboeken lukt nu niet: de boeking stopt toch, en de uurronde maakt het af', async () => {
  const h = proef(), b = await h.weg(); h.bon = JA; h.uit = { status: 503, error: 'weg' };
  const r = await h.thuis.thuisAnnuleer('Gast', b.ref); assert.match(r.let, /komt vanzelf terug/); assert.equal(b.status, 'geannuleerd');
  h.uit = null; await h.thuis.thuisVerloop(); assert.deepEqual(h.terug.map(x => x[1]), [20000]);
});

test('RTG Pay zegt nee: dan staat er niets open en mag het scherm dat zeggen', async () => {
  const h = proef(), b = await h.boek(); h.in = async () => ({ status: 402, error: 'Te weinig saldo.' });
  await h.betaal(b); const r = await h.thuis.thuisAnnuleer('Gast', b.ref); assert.equal(r.let, undefined); assert.equal(b.poging, undefined);
});

test('de gast wist zijn account: hij hoort dat er iets openstaat, en wat betaald is gaat eerst terug', async () => {
  const h = proef(), b = await h.weg();
  assert.match(h.thuis.thuisGeldBijWissen('Gast'), /niet bevestigd/);
  h.bon = JA; assert.equal(h.thuis.thuisGeldBijWissen('Gast'), null);
  await h.thuis.thuisVertrek('Gast', h.thuis.thuisAnnuleer); assert.deepEqual([b.status, h.terug.map(x => x[1])], ['geannuleerd', [20000]]);
});

/* ---- de verhuurder zegt af als het te laat is ---- */
test('vanaf de dag van aankomst, of als het geld al bij de verhuurder is, kan de verhuurder niet meer annuleren', async () => {
  const h = proef(), b = await h.boek(); h.in = async () => JA; assert.ok((await h.betaal(b)).ok);
  Object.assign(b, { van: dag(0), tot: dag(2) });
  assert.equal((await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Toch niet')).status, 409, 'op de dag van aankomst');
  Object.assign(b, { van: dag(-4), tot: dag(-2) }); await h.thuis.thuisVerloop();
  assert.deepEqual(h.host, [20000], 'de verhuurder is betaald, de gast checkte nooit in');
  const r = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Toch niet');
  assert.deepEqual([r.status, b.status, h.terug], [409, 'bevestigd', []]); assert.doesNotMatch(h.gast(), /niets betaald/);
  b.van = dag(3); assert.equal((await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Toch niet')).status, 409, 'uitbetaald is uitbetaald');
});
