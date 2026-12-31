/* DE EIGEN POORT VOOR GELD DAT VASTSTAAT BIJ RTG THUIS (`geld.verblijf_vasthouden`, GELD.md
   par. 7d). RTG houdt geen geld van derden vast; in productie mag dit alleen met een
   betaalpartner die later uitbetaalt. Hier beide standen: open op een lokale installatie, en
   dicht zodra er iets ontbreekt. Dicht betekent zelf afspreken, nooit vervallen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const h = require('./helper');
/* Wacht tot fn() een waarde geeft die klopt. h.wachtOpWaarde wacht op waar, dus de waarde gaat
   in een lijst: een saldo van nul of een lege lijst is ook een antwoord. */
const tot = async (fn, klopt, opties) => (await h.wachtOpWaarde(async () => { const x = await fn(); return klopt(x) ? [x] : null; }, opties))[0];
const { maakVrijgave } = require('../server/kern/vrijgave');
const { maakStand } = require('../server/kern/vrijgave/stand');
const { maakPayVrijgave } = require('../server/kern/pay/vrijgavepoort');
const { datumIn, plusDagen } = require('../server/kern/tijdzone');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuispoort-'));
const dag = n => plusDagen(datumIn(), n), ID = 'geld.verblijf_vasthouden';
const ZET = { wie: 'user-1', reden: 'proef van de verblijfpoort', stapOmhoog: true };
const BESLUIT = { wie: 'user-1', bron: 'proefdossier-1', sha256: 'a'.repeat(64), reden: 'proef van een besluit', stapOmhoog: true };
const KETEN = ['geld.provider.stripe', 'geld.provider.stripe_connect', 'geld.partnerafrekening', 'geld.intern_saldo', ID];
const BESLUITEN = ['provider.stripe', 'provider.stripe_connect', 'verblijf.uitgesteld'];
let n = 0, srv;
test.after(async () => { if (srv) await h.stop(srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

/* Een echte (niet-lokale) installatie waarin alles is geregeld, op een onderdeel na. */
function productie(zonder = {}) {
  const v = maakVrijgave({ stand: maakStand({ bestand: path.join(TMP, 'stand' + (++n) + '.json') }), openbaar: () => false, lokaal: () => false,
    bewijs: { oordeel: () => ({ geverifieerd: zonder.bewijs !== true, reden: 'proef' }) }, bevoegd: { mag: () => ({ mag: true, via: 'proef' }) },
    providerGezond: p => ({ gezond: zonder.provider !== p }) });
  for (const b of BESLUITEN) if (zonder.besluit !== b) assert.ok(v.besluitVastleggen(b, BESLUIT).ok, b);
  for (const c of KETEN) if (zonder.stand !== c) assert.ok(v.zet(c, 'enabled', ZET).ok, c);
  return maakPayVrijgave({ vrijgave: v }).verblijfVasthouden();
}

test('op een echte installatie gaat de poort alleen open als alles er is', () => {
  assert.equal(productie(), null, 'partner, afspraak, bewijs en stand: open');
  for (const zonder of [...KETEN.map(stand => ({ stand })), ...BESLUITEN.map(besluit => ({ besluit })), { provider: 'stripe_connect' }, { bewijs: true }]) {
    const r = productie(zonder);
    // ZAKT OP: een poort die alleen naar geld.intern_saldo kijkt
    assert.ok(r && r.error && r.capability === ID, JSON.stringify(zonder) + ' hoort dicht te zijn');
  }
});

/* Thuis met een poort die de proef bestuurt. */
function proef() {
  const data = {}, kas = { poort: () => null, in: 0, uit: [], geind: false }, post = [];
  const pay = { vrijgavePoort: { verblijfVasthouden: () => kas.poort() }, rekLid: c => 'lid:' + c, rekPartner: c => 'partner:' + c,
    ontvangstZaak: () => (kas.geind ? { ok: true } : null), betaalZaak: async o => { kas.in += o.centen; return { ok: true }; },
    terugZaak: async o => { kas.uit.push(o.centen); return { ok: true }; }, boekAsync: async o => { kas.uit.push(o.centen); return { ok: true }; } };
  const { thuis } = require('../server/kern/thuis')({ db: { data }, save: () => {}, crypto, schoon: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200),
    reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {}, payVan: () => pay, facturatieVan: () => null, klachtVan: () => false,
    seinen: { notify: (k, x) => post.push(k + ': ' + x.body), notifySupplier: () => {}, keyVan: async c => ({ key: c }) } });
  const huis = instant => thuis.thuisHuisZet('Host', { titel: 'Proefhuis', plaats: 'Ibiza', prijs: 100, maxGasten: 2, instant }, null).huis.id;
  const boek = async id => { const x = await thuis.thuisBoek('Gast', { id, van: dag(5), tot: dag(7), gasten: 1 }); assert.ok(x.ok, x.error); return data.thuisBoekingen.find(b => b.ref === x.boeking.ref); };
  return { thuis, kas, post, huis, boek };
}
const DICHT = { status: 503, error: 'dicht', capability: ID };

test('dicht, of niet te lezen: het scherm zegt het vooraf, en de boeking gaat gewoon door', async () => {
  for (const poort of [() => DICHT, () => undefined, () => { throw new Error('stuk'); }]) {
    const { thuis, kas, huis, boek } = proef(); kas.poort = poort;
    const id = huis(true), d = thuis.thuisDetail(id, dag(5), dag(7)).huis;
    assert.deepEqual([d.viaRtg, d.rtgDicht], [false, true]);
    const b = await boek(id);
    assert.equal(b.status, 'bevestigd'); assert.match(b.betaling, /Spreek de betaling af met de host/);
    await thuis.thuisVerloop(); assert.equal(b.status, 'bevestigd');
    const bord = thuis.thuisHostBord('Host'); assert.equal(bord.viaRtg, false); assert.match(bord.uitbetaling, /Betalen via RTG kan nog niet/);
    assert.equal(kas.in, 0);
  }
  const { thuis, huis } = proef(), d = thuis.thuisDetail(huis(true), dag(5), dag(7)).huis;
  assert.deepEqual([d.viaRtg, d.rtgDicht], [true, false], 'open: dan wel via RTG');
});

test('gaat de poort dicht na het boeken, dan vervalt er niets en horen beide kanten het', async () => {
  const { thuis, kas, post, huis, boek } = proef();
  const opRonde = await boek(huis(true)), opKnop = await boek(huis(true)), aanvraag = await boek(huis(false)), betaald = await boek(huis(true));
  assert.ok((await thuis.thuisBetaal('Gast', { ref: betaald.ref, totaal: 200 })).ok);
  kas.poort = () => DICHT;
  const r = await thuis.thuisBetaal('Gast', { ref: opKnop.ref, totaal: 200 });
  assert.equal(r.zelfAfspreken, true); assert.match(r.melding, /er is niets afgeschreven/); assert.equal(kas.in, 20000);
  await thuis.thuisBeslis('Host', aanvraag.ref, true);
  opRonde.betaalVoor = new Date(Date.now() - 1000).toISOString(); // de tijd is voorbij, maar hij kon niet betalen
  await thuis.thuisVerloop(); await thuis.thuisVerloop();
  // ZAKT OP: een ronde die een boeking laat vervallen terwijl betalen niet kon
  for (const b of [opRonde, opKnop, aanvraag]) assert.deepEqual([b.status, b.viaRtg, b.betaalVoor], ['bevestigd', undefined, undefined]);
  for (const wie of ['Gast', 'Host']) assert.equal(post.filter(x => x.startsWith(wie + ': Betalen via RTG kan nu niet.')).length, 2, wie);
  // geld dat al vaststond wordt gewoon afgewikkeld
  Object.assign(betaald, { van: dag(-4), tot: dag(-2) });
  await thuis.thuisVerloop(); assert.deepEqual(kas.uit, [20000]);
  // en wie wel was afgeschreven verliest zijn betaling niet
  kas.poort = () => null; const c = await boek(huis(true)); kas.poort = () => DICHT; kas.geind = true;
  await thuis.thuisVerloop(); assert.deepEqual([c.status, c.viaRtg, c.geld.centen], ['bevestigd', true, 20000]);
});

test('op de echte server: lokaal open, en dicht zodra iemand de poort dichtzet', async () => {
  const map = path.join(TMP, 'server'); fs.mkdirSync(map);
  srv = await h.startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_EXTERNE_AI_UIT: '1', RTG_DATA_DIR: map } });
  const api = async (pad, body, token) => { const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }), b = await r.json(); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(b).slice(0, 200)); return b; };
  const lid = async (naam, phone) => { const email = naam + '@example.test', { token } = await api('/api/auth/register', { name: 'Proef ' + naam, email, phone, password: 'geheim12345', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' }); h.maakBetaaldRtgTestaccount(map, email); return token; };
  const host = await lid('poorthost', '0612345651'), gast = await lid('poortgast', '0612345652');
  const id = (await api('/api/thuis/huis', { huis: { titel: 'Poorthuis', plaats: 'Haarlem', type: 'appartement', prijs: 100, maxGasten: 2, instant: true } }, host)).huis.id;
  const boek = async (van) => (await api('/api/thuis/boek', { id, van: dag(van), tot: dag(van + 2), gasten: 1 }, gast)).boeking;
  assert.equal((await boek(5)).status, 'wacht-op-betaling');
  const v = maakVrijgave({ stand: maakStand({ bestand: path.join(map, 'vrijgave-stand.json') }) });
  assert.ok(v.zet(ID, 'disabled', ZET).ok);
  await tot(async () => (await api('/api/thuis/detail', { id, van: dag(10), tot: dag(12) }, gast)).huis.rtgDicht, x => x === true, { wat: 'de dichte poort' });
  const b = await boek(10); assert.deepEqual([b.status, b.geld], ['bevestigd', null]);
});
