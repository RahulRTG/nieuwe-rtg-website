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
  const data = {}, h = { post: [], terug: [], host: [], voor: [], in_: [], bon: null, dicht: null, uit: null, in: async () => { throw new Error('weg'); } };
  const pay = { vrijgavePoort: { verblijfVasthouden: () => h.dicht }, rekLid: c => 'lid:' + c, rekPartner: c => 'partner:' + c,
    ontvangstZaak: () => h.bon, betaalZaak: o => h.in(o), terugZaak: async o => { if (h.uit) return h.uit; h.terug.push([o.idem, o.centen]); return { ok: true }; },
    boekAsync: async o => { if (h.rtgUit && o.van === 'extern:treasury') return h.rtgUit; (o.van === 'extern:treasury' ? h.voor : o.naar === 'extern:treasury' ? h.in_ : h.host).push(o.centen); return { ok: true }; } };
  const { thuis } = require('../server/kern/thuis')({ db: { data }, save() {}, crypto, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200),
    reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {}, payVan: () => pay, facturatieVan: () => null, klachtVan: () => false,
    seinen: { notify: (k, x) => h.post.push(k + ': ' + x.body), notifySupplier() {}, keyVan: async c => ({ key: c }) } });
  Object.assign(h, { thuis, pay, data });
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
const betaaldVerblijf = async h => { const b = await h.boek(); h.in = async () => JA; assert.ok((await h.betaal(b)).ok); return b; };
const uitbetaald = async h => { const b = await betaaldVerblijf(h); Object.assign(b, { van: dag(-4), tot: dag(-2) }); await h.thuis.thuisVerloop(); return b; };

test('op de dag van aankomst kan de verhuurder laten weten dat het niet doorgaat; wie is ingecheckt dient een klacht in', async () => {
  const h = proef(), b = await betaaldVerblijf(h); Object.assign(b, { van: dag(0), tot: dag(2), status: 'ingecheckt' });
  assert.equal((await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Toch niet')).status, 409); b.status = 'bevestigd';
  const r = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt');
  assert.deepEqual([r.terug, b.status, h.terug.map(x => x[1]), h.voor], [200, 'geannuleerd', [20000], []], 'het geld stond nog vast, dus RTG schiet niets voor');
});

test('het geld is al bij de verhuurder: RTG betaalt de gast meteen en houdt het in op de volgende uitbetalingen', async () => {
  const h = proef(), b = await uitbetaald(h); assert.deepEqual(h.host, [20000]);
  const vraag = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt');
  assert.deepEqual([vraag.status, vraag.code, vraag.terug, h.voor, b.status], [409, 'BEVESTIG_VOORSCHOT', 200, [], 'bevestigd']);
  const r = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt', 200);
  assert.deepEqual([r.terug, r.ingehouden, h.voor, h.terug.map(x => x[1]), b.status], [200, 200, [20000], [20000], 'geannuleerd']); assert.match(h.gast(), /200,00 staat op je RTG Pay/);
  assert.equal((await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt', 200)).herhaald, true); await h.thuis.thuisVerloop();
  assert.deepEqual([h.voor, h.terug.length, h.host], [[20000], 1, [20000]], 'precies een keer');
  assert.equal(h.thuis.thuisMijnReizen('Gast').reizen[0].geld.voorschot, undefined, 'de gast ziet niet wat er tussen RTG en de verhuurder speelt');
  assert.equal(h.thuis.thuisGeldTaken()[0].kant, 'voorschot'); assert.match(h.thuis.thuisGeldBijWissen('Host'), /200,00 daarvan/);
  // het volgende verblijf: RTG houdt in, en daarna krijgt hij weer alles
  await uitbetaald(h); assert.deepEqual([h.in_, h.host], [[20000], [20000]]); assert.deepEqual(h.thuis.thuisGeldTaken(), []);
  await uitbetaald(h); await h.thuis.thuisVerloop(); assert.deepEqual([h.in_, h.host], [[20000], [20000, 20000]]);
});

test('een tweede voorschot tegelijk gaat langs een medewerker, en die kan het geven', async () => {
  const h = proef(), a = await uitbetaald(h), b = await uitbetaald(h);
  assert.ok((await h.thuis.thuisHostAnnuleer('Host', a.ref, 'Het dak lekt', 200)).ok);
  const r = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt', 200); assert.equal(r.status, 409); assert.match(r.error, /klacht/);
  assert.equal(h.thuis.thuisGeldStand(b.ref).hooguit, 200); assert.equal((await h.thuis.thuisGeldBesluit(b.ref, 201, 'K1')).status, 409);
  const k = await h.thuis.thuisGeldBesluit(b.ref, 50, 'K1'); assert.deepEqual([k.terugCenten, k.voorschotCenten, h.voor], [5000, 5000, [20000, 5000]]);
  await h.thuis.thuisGeldBesluit(b.ref, 50, 'K1'); assert.deepEqual(h.voor, [20000, 5000], 'hetzelfde besluit betaalt niet twee keer');
  await uitbetaald(h); await uitbetaald(h); assert.deepEqual([h.in_.reduce((s, x) => s + x, 0), h.host.slice(2)], [25000, [15000]]);
});

test('valt RTG Pay weg tijdens het voorschot, dan maakt de uurronde het af', async () => {
  const h = proef(), b = await uitbetaald(h); h.rtgUit = { status: 503, error: 'weg' };
  const r = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt', 200);
  assert.deepEqual([r.terug, b.status, h.terug], [0, 'geannuleerd', []]); assert.match(h.gast(), /komt vanzelf terug/);
  h.rtgUit = null; await h.thuis.thuisVerloop(); await h.thuis.thuisVerloop(); assert.deepEqual([h.voor, h.terug.map(x => x[1])], [[20000], [20000]]);
});

/* ---- een verblijf boven 5.000 euro gaat in delen ---- */
function duur() {
  const h = proef(), in_ = [], kas = { nee: null, uit: null }, bon = new Set(), boek = []; h.kas = kas; h.in2 = in_; h.boekingen = boek;
  h.pay.ontvangstZaak = o => (bon.has(o.idem) ? JA : null);
  h.pay.betaalZaak = async o => { if (kas.nee && !bon.has(o.idem)) return kas.nee; assert.ok(o.centen <= 500000, 'RTG Pay weigert meer'); if (!bon.has(o.idem)) { bon.add(o.idem); in_.push(o.centen); } return JA; };
  h.pay.terugZaak = async o => { assert.ok(o.centen <= 500000); if (kas.uit && kas.uit-- <= 1) return { status: 503, error: 'weg' }; h.terug.push([o.idem, o.centen]); return { ok: true }; };
  h.pay.boekAsync = async o => { assert.ok(o.centen <= 500000); if (kas.boek && kas.boek-- <= 1) return { status: 503, error: 'weg' }; boek.push([o.van === 'extern:treasury' ? 'voor' : o.naar === 'extern:treasury' ? 'in' : 'host', o.centen, o.economischeSleutel]); return { ok: true }; };
  h.boekDuur = async () => { const id = h.thuis.thuisHuisZet('Host', { titel: 'Villa', plaats: 'Ibiza', prijs: 1500, maxGasten: 2, instant: true }, null).huis.id;
    const x = await h.thuis.thuisBoek('Gast', { id, van: dag(10), tot: dag(18), gasten: 1 }); return h.data.thuisBoekingen.find(b => b.ref === x.boeking.ref); };
  h.deel = (b, deel) => h.thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 12000, deel });
  h.zicht = ref => h.thuis.thuisMijnReizen('Gast').reizen.find(r => r.ref === ref);
  h.alles = async b => { for (const n of [1, 2, 3]) assert.ok((await h.deel(b, n)).ok); assert.equal(b.status, 'bevestigd'); return b; };
  return h;
}
const som = rij => rij.reduce((s, x) => s + (Array.isArray(x) ? x[1] : x), 0);

test('12.000 euro in drie delen: het verblijf gaat door als alles binnen is, en een dubbele tik betaalt geen volgend deel', async () => {
  const h = duur(), b = await h.boekDuur(); assert.deepEqual([b.viaRtg, b.status], [true, 'wacht-op-betaling']);
  assert.deepEqual(h.zicht(b.ref).geld.delen, { van: 3, nu: 1, bedrag: 5000, betaald: 0 });
  assert.equal((await h.thuis.thuisBetaal('Gast', { ref: b.ref, totaal: 12000 })).code, 'BEVESTIG_BEDRAG'); assert.equal((await h.deel(b, 2)).code, 'BEVESTIG_BEDRAG');
  await Promise.all([h.deel(b, 1), h.deel(b, 1)]); await h.deel(b, 1);
  assert.deepEqual([h.in2, b.status, h.zicht(b.ref).geld.delen], [[500000], 'wacht-op-betaling', { van: 3, nu: 2, bedrag: 5000, betaald: 5000 }]);
  assert.doesNotMatch(h.gast(), /is betaald en gaat door/);
  await h.deel(b, 2); await h.deel(b, 3); assert.deepEqual([h.in2, b.status, h.zicht(b.ref).geld.vast], [[500000, 500000, 200000], 'bevestigd', 12000]);
  assert.match(h.gast(), /is betaald en gaat door/);
});

test('niet op tijd verder betaald, of eerder gestopt: wat er al betaald was gaat terug', async () => {
  for (const hoe of ['termijn', 'gast', 'host']) {
    const h = duur(), b = await h.boekDuur(); await h.deel(b, 1); await h.deel(b, 2);
    if (hoe === 'termijn') { b.betaalVoor = new Date(Date.now() - 1000).toISOString(); await h.thuis.thuisVerloop(); }
    else if (hoe === 'gast') assert.equal((await h.thuis.thuisAnnuleer('Gast', b.ref)).terug, 10000);
    else assert.equal((await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt')).terug, 10000);
    await h.thuis.thuisVerloop(); assert.deepEqual([b.status, h.terug.map(x => x[1]), h.boekingen], ['geannuleerd', [500000, 500000], []], hoe); assert.doesNotMatch(h.gast(), /niets (betaald|afgeschreven)/);
  }
});

test('terug en uitbetalen gaan ook in stukken, en na een storing halverwege komt er precies genoeg', async () => {
  const h = duur(), b = await h.alles(await h.boekDuur()); h.kas.uit = 2; // het tweede stuk mislukt
  const r = await h.thuis.thuisHostAnnuleer('Host', b.ref, 'Het dak lekt'); assert.deepEqual([r.terug, b.status], [12000, 'geannuleerd'], 'de tweede poging volgt meteen'); assert.match(h.gast(), /12000,00 staat op je RTG Pay/);
  h.kas.uit = null; await h.thuis.thuisVerloop(); await h.thuis.thuisVerloop(); assert.deepEqual([som(h.terug), h.terug.length, h.boekingen], [1200000, 3, []]);
  const c = await h.alles(await h.boekDuur()); Object.assign(c, { van: dag(-9), tot: dag(-2) }); h.kas.boek = 2;
  await h.thuis.thuisVerloop(); assert.equal(h.zicht(c.ref).geld.vast, 7000); h.kas.boek = null;
  await h.thuis.thuisVerloop(); await h.thuis.thuisVerloop();
  assert.deepEqual([som(h.boekingen), h.boekingen.length, new Set(h.boekingen.map(x => x[2])).size, h.zicht(c.ref).geld.naarHost], [1200000, 3, 3, 12000]);
  const v = await h.thuis.thuisHostAnnuleer('Host', c.ref, 'Dubbel geboekt', 12000); assert.deepEqual([v.ingehouden, som(h.boekingen.filter(x => x[0] === 'voor')), som(h.terug)], [12000, 1200000, 2400000]);
});
