/* DE TERUGGAVE NA EEN CORRECTIE UITVOEREN (kern/horeca/teruggave.js).

   Fase 0, defect D8: een correctie na de betaling zette een teruggaverecht klaar
   met "een medewerker betaalt het terug langs RTG Pay", en er was geen weg om
   dat te doen. Besluit van 4 oktober 2026: de ZAAK voert uit, per wijze -- de
   manager beslist, het geld gaat terug langs de weg waarlangs het binnenkwam.

   Pin en bon draaien tegen een echte server; de online weg met een nagemaakte
   betaalwaarheid, want een echte providerterugbetaling bestaat hier niet.

   Draai los: node --test test/horeca-teruggave.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');

let srv, base, MGR, MDW;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-horecateruggave-'));

/* De gast aan tafel heeft een gratis account (eigenaarsbesluit 19 oktober 2026):
   de QR is een extra sleutel bij de sessie, nooit een vervanging. Een /api/gast-
   aanroep zonder eigen token reist met dat account mee; een expliciete null is
   een aanroep zonder account. */
const gastLeden = new Map();
async function api(pad, body, token) {
  if (token === undefined && String(pad).startsWith('/api/gast/')) {
    if (!gastLeden.has(base)) gastLeden.set(base, await registreerGratis(base));
    token = (gastLeden.get(base) || {}).token;
  }
  return apiKaal(pad, body, token);
}
async function apiKaal(pad, body, token) {
  const h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(base + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function zaak(rol) {
  const roster = (await api('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const s = (roster.staff || []).find(x => rol === 'manager' ? x.role === 'manager' : x.role !== 'manager');
  return (await api('/api/supplier/login', { code: 'KIKUNOI', staffId: s.id, pin: rol === 'manager' ? '1234' : '5678' })).body.token;
}

/* Een tafel met twee regels, helemaal betaald (met `betaal`), en daarna een
   correctie op de eerste: er staat 1600 klaar om terug te gaan. */
async function betaaldEnGecorrigeerd(naam, betaal) {
  const qr = await api('/api/supplier/horeca/gast/qr', { tafel: naam }, MGR);
  const aan = (await api('/api/gast/aanschuiven', { token: qr.body.token, naam: 'Gast ' + naam })).body;
  const rekeningId = aan.rekening.rekeningId;
  const a = await api('/api/supplier/horeca/rekening/regel', { rekeningId, naam: 'Hoofdgerecht', centen: 1600, aantal: 1 }, MGR);
  await api('/api/supplier/horeca/rekening/regel', { rekeningId, naam: 'Nagerecht', centen: 900, aantal: 1 }, MGR);
  const regelId = a.body.rekening.regels.find(r => r.naam === 'Hoofdgerecht').id;
  const b = await betaal(rekeningId);
  assert.equal(b.status, 200, JSON.stringify(b.body).slice(0, 200));
  const c = await api('/api/supplier/horeca/rekening/regel/corrigeer',
    { rekeningId, regelId, grond: 'niet-gebracht', reden: 'gast heeft het nooit gekregen' }, MGR);
  assert.equal(c.status, 200, JSON.stringify(c.body).slice(0, 200));
  assert.equal(c.body.correctie.teruggave.centen, 1600);
  assert.equal(c.body.rekening.openstaand, -1600, 'het te veel betaalde spiegelt het recht');
  return { rekeningId, correctieId: c.body.correctie.id, betalingId: b.body.betaling.id };
}

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } }); base = srv.base;
  MGR = await zaak('manager'); MDW = await zaak('medewerker');
  assert.ok(MGR && MDW);
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

test('1. pin: de manager legt vast wie het terugdeed en waarom, en de rekening klopt weer', async () => {
  const t = await betaaldEnGecorrigeerd('TG-1', id => api('/api/supplier/horeca/betaal', { rekeningId: id, wijze: 'pin' }, MGR));
  const lijf = { rekeningId: t.rekeningId, correctieId: t.correctieId, betalingId: t.betalingId,
    reden: 'teruggeboekt op de pinautomaat', idem: 'tg1' };

  const mdw = await api('/api/supplier/horeca/teruggave', Object.assign({}, lijf, { idem: 'tg1-mdw' }), MDW);
  assert.equal(mdw.status, 403, 'een medewerker zonder managerrol voert geen teruggave uit');

  const zonderReden = await api('/api/supplier/horeca/teruggave', Object.assign({}, lijf, { reden: '', idem: 'tg1-leeg' }), MGR);
  assert.equal(zonderReden.status, 400);

  const r = await api('/api/supplier/horeca/teruggave', lijf, MGR);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(r.body.terugbetaling.stand, 'uitgevoerd');
  assert.equal(r.body.terugbetaling.wijze, 'pin');
  assert.ok(r.body.terugbetaling.door, 'de naam van de manager staat erbij');
  assert.equal(r.body.teruggave.uitgevoerd, true);
  assert.equal(r.body.rekening.openstaand, 0, 'na de teruggave staat er niets meer te veel');

  // dezelfde klik nog eens: dezelfde terugbetaling, geen tweede
  const nog = await api('/api/supplier/horeca/teruggave', lijf, MGR);
  assert.equal(nog.body.herhaald, true);
  assert.equal(nog.body.rekening.terugbetalingen.length, 1);
  // een nieuwe sleutel: het recht is op
  const ander = await api('/api/supplier/horeca/teruggave', Object.assign({}, lijf, { idem: 'tg1-b' }), MGR);
  assert.equal(ander.status, 409, JSON.stringify(ander.body).slice(0, 160));
});

test('2. bon: het geld gaat terug op dezelfde bon, en niet meer dan het recht', async () => {
  const maak = await api('/api/supplier/horeca/bon/maak', { soort: 'cadeaubon', bedrag: 40, idem: 'tg-bon-1' }, MGR);
  assert.equal(maak.status, 200, JSON.stringify(maak.body).slice(0, 200));
  const bonId = maak.body.bon.id, bonCode = maak.body.bon.code;
  const t = await betaaldEnGecorrigeerd('TG-2', id => api('/api/supplier/horeca/betaal',
    { rekeningId: id, wijze: 'bon', bonId, idem: 'tg-bon-betaal' }, MGR));
  const saldo = async () => (await api('/api/supplier/horeca/bon', { bonCode }, MGR)).body.bon.saldo;
  assert.equal(await saldo(), 4000 - 2500);

  const teVeel = await api('/api/supplier/horeca/teruggave', { rekeningId: t.rekeningId, correctieId: t.correctieId,
    betalingId: t.betalingId, centen: 1601, reden: 'terug op de bon', idem: 'tg2-a' }, MGR);
  assert.equal(teVeel.status, 409, 'meer dan het recht ging terug');

  const r = await api('/api/supplier/horeca/teruggave', { rekeningId: t.rekeningId, correctieId: t.correctieId,
    betalingId: t.betalingId, reden: 'terug op de bon', idem: 'tg2-b' }, MGR);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.equal(r.body.terugbetaling.stand, 'uitgevoerd');
  assert.equal(await saldo(), 4000 - 2500 + 1600, 'het saldo van de bon steeg niet met het recht');
  assert.equal(r.body.rekening.openstaand, 0);
});

/* ------------------------------------------------- de kern, per wijze */

const horeca = require('../server/kern/horeca')({ db: { data: {} }, save: () => {}, crypto: require('crypto'),
  schoon: (v, n) => String(v == null ? '' : v).slice(0, n || 200) });
const C = require('../server/kern/horeca/correctie')({ horeca, schoon: (v, n) => String(v || '').trim().slice(0, n) });
let teller = 0;
const maakKern = (deps) => require('../server/kern/horeca/teruggave')(Object.assign({ horeca, nu: () => 'nu', id: () => String(++teller) }, deps));

function rek(betaling) {
  const r = { id: 'r', status: 'betaald', kortingen: [], fooiCenten: 0, betalingen: [betaling],
    regels: [{ id: 'a', naam: 'A', aantal: 1, centen: 1600 }, { id: 'b', naam: 'B', aantal: 1, centen: 900 }] };
  const c = C.corrigeer(r, { regelId: 'a', grond: 'breuk', reden: 'gevallen' }).correctie;
  return { r, c };
}

/* Een betaalwaarheid die de terugbetaling vastlegt en pas bevestigt als de
   toets dat zegt -- zoals een provider die later een webhook stuurt. */
function nepWaarheid() {
  const doos = { W1: { terugbetaalOpdrachten: [] } };
  return { doos,
    van: id => doos[id],
    terugbetalen: async (id, inv) => { await new Promise(k => setImmediate(k));
      doos[id].terugbetaalOpdrachten.push({ reden: inv.reden, centen: inv.centen, status: 'BIJ_PROVIDER' }); } };
}

test('3. online: uitgevoerd pas als de provider het bevestigt', async () => {
  const w = nepWaarheid();
  const K = maakKern({ betaalWaarheid: w });
  const { r, c } = rek({ id: 'p1', wijze: 'Mollie', waarheidId: 'W1', centen: 2500 });
  const u = await K.uitvoeren(r, { correctieId: c.id, betalingId: 'p1', reden: 'via de provider', door: 'M', idem: 'o1' });
  assert.equal(u.terugbetaling.stand, 'bij-provider');
  assert.equal(c.teruggave.uitgevoerd, false);
  assert.equal(horeca.openstaand(r), -1600, 'geld dat nog bij de provider ligt, telt nog niet als terug');

  w.doos.W1.terugbetaalOpdrachten[0].status = 'BEVESTIGD';
  const na = await K.uitvoeren(r, { correctieId: c.id, betalingId: 'p1', reden: 'via de provider', door: 'M', idem: 'o1' });
  assert.equal(na.herhaald, true);
  assert.equal(na.terugbetaling.stand, 'uitgevoerd');
  assert.equal(c.teruggave.uitgevoerd, true);
  assert.equal(horeca.openstaand(r), 0);
});

test('4. twee managers tegelijk betalen samen nooit meer terug dan het recht', async () => {
  const w = nepWaarheid();
  const K = maakKern({ betaalWaarheid: w });
  const { r, c } = rek({ id: 'p1', wijze: 'Mollie', waarheidId: 'W1', centen: 2500 });
  const uit = await Promise.all([
    K.uitvoeren(r, { correctieId: c.id, betalingId: 'p1', reden: 'manager een', door: 'A', idem: 'x1' }),
    K.uitvoeren(r, { correctieId: c.id, betalingId: 'p1', reden: 'manager twee', door: 'B', idem: 'x2' })]);
  assert.deepEqual(uit.map(u => !!u.ok).sort(), [false, true]);
  assert.equal(w.doos.W1.terugbetaalOpdrachten.length, 1, 'de provider kreeg twee opdrachten');
});

test('5. kamer, rekening en munt gaan niet hier terug, met de weg erbij', async () => {
  for (const wijze of ['kamer', 'rekening', 'munt']) {
    const K = maakKern({});
    const { r, c } = rek({ id: 'p1', wijze, centen: 2500 });
    const u = await K.uitvoeren(r, { correctieId: c.id, betalingId: 'p1', reden: 'probeer het', door: 'M', idem: 'k' });
    assert.equal(u.status, 409, wijze);
    assert.ok(u.hoe, wijze + ' zegt niet waar het wel kan');
    assert.equal((r.terugbetalingen || []).length, 0, wijze + ' liet een spoor achter');
  }
});

test('6. een mislukte bon-terugboeking telt niet als terug', async () => {
  const K = maakKern({ bonlaag: { terug: async () => ({ status: 409, error: 'bon ingetrokken' }) } });
  const { r, c } = rek({ id: 'p1', wijze: 'bon', bonId: 'B1', bonRef: 'ref', centen: 2500 });
  const u = await K.uitvoeren(r, { correctieId: c.id, betalingId: 'p1', reden: 'terug op bon', door: 'M', idem: 'b' });
  assert.equal(u.status, 409);
  assert.equal(r.terugbetalingen[0].stand, 'mislukt');
  assert.equal(horeca.openstaand(r), -1600);
  assert.equal(c.teruggave.uitgevoerd, false);
});

/* HET VERZOEK STRANDDE NADAT HET GELD AL TERUG WAS. De bank en de bon leggen hun kant zelf vast; de rekening
   gaat pas aan het eind van het verzoek mee. Een botsing of een storing op dat moment, en de rekening weet
   van niets: hier is dat de rekening van voor de poging, met een bank die het zich wel herinnert. */
const voorDePoging = r => JSON.parse(JSON.stringify(r));
const naVraag = (r, idem, extra) => ({ correctieId: r.correcties[0].id, betalingId: 'p1', reden: 'het gerecht viel', door: 'M', zaak: 'Z', idem, ...extra });

test('7. dezelfde knop na een gestrand verzoek is dezelfde teruggave: de bank hoort er een keer van', async () => {
  const w = nepWaarheid(), K = maakKern({ betaalWaarheid: w });
  w.terugbetalen = async (id, inv) => {   // zoals de betaalwaarheid: dezelfde sleutel is dezelfde opdracht
    const l = w.doos[id].terugbetaalOpdrachten;
    if (!l.some(o => o.idem === inv.idem)) l.push({ idem: inv.idem, reden: inv.reden, centen: inv.centen, status: 'BEVESTIGD' });
  };
  const { r } = rek({ id: 'p1', wijze: 'Mollie', waarheidId: 'W1', centen: 5000 });
  const ervoor = voorDePoging(r);
  assert.equal((await K.uitvoeren(r, naVraag(r, 'knop'))).terugbetaling.stand, 'uitgevoerd');

  const weer = voorDePoging(ervoor);
  const u = await K.uitvoeren(weer, naVraag(weer, 'knop'));
  assert.equal(u.ok, true); assert.equal(u.terugbetaling.stand, 'uitgevoerd'); assert.equal(u.teruggave.uitgevoerd, true);
  assert.equal(w.doos.W1.terugbetaalOpdrachten.length, 1, 'de bank betaalde een keer terug');

  // en wie het scherm opnieuw opende, met een nieuwe sleutel, ziet dat het al gebeurd is
  const nieuw = voorDePoging(ervoor);
  const n = await K.uitvoeren(nieuw, naVraag(nieuw, 'andere-knop'));
  assert.equal(n.status, 409); assert.match(n.error, /al uitgevoerd/);
  assert.equal(w.doos.W1.terugbetaalOpdrachten.length, 1);
  assert.equal(nieuw.terugbetalingen.length, 1); assert.match(nieuw.terugbetalingen[0].reden, /Teruggevonden/);
  assert.equal(nieuw.correcties[0].teruggave.uitgevoerd, true);
});

test('8. antwoordde de bank niet, dan wordt diezelfde opdracht hervat, met welke knop ook, en nooit voor een ander bedrag', async () => {
  const w = nepWaarheid(), K = maakKern({ betaalWaarheid: w }), sleutels = [];
  let antwoord = false;
  w.terugbetalen = async (id, inv) => {
    sleutels.push(inv.idem);
    const l = w.doos[id].terugbetaalOpdrachten; let o = l.find(x => x.idem === inv.idem);
    if (!o) l.push(o = { idem: inv.idem, reden: inv.reden, centen: inv.centen, status: 'VASTGELEGD' });
    if (!antwoord) throw new Error('geen antwoord van de bank');
    o.status = 'BEVESTIGD';
  };
  const { r } = rek({ id: 'p1', wijze: 'Mollie', waarheidId: 'W1', centen: 5000 });
  const mis = await K.uitvoeren(r, naVraag(r, 'k1'));
  assert.equal(mis.status, 502); assert.equal(mis.terugbetaling.stand, 'mislukt'); assert.equal(mis.nietVerstuurd, false);
  const minder = await K.uitvoeren(r, naVraag(r, 'k2', { centen: 100 }));
  assert.equal(minder.status, 409); assert.match(minder.error, /16\.00 open die niet lukte/);
  antwoord = true;
  const af = await K.uitvoeren(r, naVraag(r, 'k3'));
  assert.equal(af.ok, true); assert.equal(af.terugbetaling.stand, 'uitgevoerd'); assert.equal(af.terugbetaling.fout, undefined);
  assert.equal(new Set(sleutels).size, 1, 'de bank kent er een'); assert.equal(sleutels.length, 2);
  assert.equal(r.terugbetalingen.length, 1);
});

test('9. ook op een bon gaat het na een gestrand verzoek een keer terug', async () => {
  const mutaties = [];
  const bonlaag = { terug: async o => { if (!mutaties.some(m => m.idem === o.idem)) mutaties.push(o); return { ok: true }; },
    teruggeboekt: async o => mutaties.filter(m => m.ref === o.ref).map(m => ({ reden: m.bron, centen: m.centen, status: 'BEVESTIGD' })) };
  const K = maakKern({ bonlaag });
  const { r } = rek({ id: 'p1', wijze: 'bon', bonId: 'B1', bonRef: 'ref', centen: 2500 });
  const ervoor = voorDePoging(r);
  await K.uitvoeren(r, naVraag(r, 'knop'));
  for (const idem of ['knop', 'nieuwe-knop']) {
    const weer = voorDePoging(ervoor);
    await K.uitvoeren(weer, naVraag(weer, idem));
    assert.equal(weer.correcties[0].teruggave.uitgevoerd, true, idem);
  }
  assert.equal(mutaties.length, 1);
});

/* MET DE ECHTE BETAALWAARHEID, en een bank die pas antwoordt als de toets dat zegt. `nu` is de klok van beide. */
/* Met een grens: gebeurt het niet, dan zakt de toets en blijft zij niet hangen. */
const wacht = async klaar => { for (let i = 0; i < 5000 && !klaar(); i++) await new Promise(setImmediate); assert.ok(klaar(), 'waar de toets op wacht gebeurde niet'); };
async function bankweg() {
  const data = {}, sleutels = [], klok = { nu: Date.parse('2026-12-28T12:00:00Z') };
  const w = { data, sleutels, klok, bank: null, over: ms => { klok.nu += ms; } };
  const betaal = { maakBetaling: async v => ({ id: 'pi_1', aanbieder: 'stripe', status: 'succeeded', bedrag: v.bedrag, valuta: v.valuta }),
    maakTerugbetaling: v => {
      if (w.dicht) return Promise.reject(Object.assign(new Error('onze grendel staat dicht; er is niets verstuurd'), { nietVerstuurd: true }));
      sleutels.push(v.idempotentieSleutel);
      return new Promise((ja, nee) => { w.bank = { ja: () => ja({ id: 're_1', status: 'refunded', bedrag: v.bedrag, valuta: v.valuta }), nee: () => nee(new Error('de lijn viel weg')) }; }); } };
  const server = () => { // elke server zijn eigen geheugen, en samen een database
    const bw = require('../server/kern/betaalwaarheid')({ d: () => data, save() {}, crypto: require('crypto'), betaal, nu: () => new Date(klok.nu).toISOString() });
    bw.registreerAfhandeling('proef', async () => {});
    return bw;
  };
  w.waarheid = server(); w.kern = maakKern({ betaalWaarheid: w.waarheid });
  w.andereServer = () => { const bw = server(); return { bw, kern: maakKern({ betaalWaarheid: bw }) }; };
  const b = w.waarheid.maak({ actor: 'gast', idem: 'tg-' + (++teller) + Date.now(), soort: 'proef', bronRef: 'r', centen: 5000 });
  await w.waarheid.begin(b.id, { aanbieder: 'stripe' });
  w.r = rek({ id: 'p1', wijze: 'Stripe', waarheidId: b.id, centen: 5000 }).r;
  w.opdracht = () => data.betaalWaarheid[b.id].terugbetaalOpdrachten;
  w.antwoord = async (werk, wat) => {
    let klaar = false; werk.finally(() => { klaar = true; }).catch(() => {});
    await wacht(() => w.bank || klaar); if (!w.bank) return werk; // de bank werd niet gebeld
    const { [wat]: doe } = w.bank; w.bank = null; doe(); return werk; };
  return w;
}

test('10. een tweede tik terwijl de bank nog antwoordt verandert niets, en de eerste houdt haar uitslag', async () => {
  for (const wat of ['ja', 'nee']) {
    const w = await bankweg(), ervoor = voorDePoging(w.r);
    const een = w.kern.uitvoeren(w.r, naVraag(w.r, 'knop'));
    await wacht(() => w.bank);
    for (const idem of ['knop', 'ander-toestel']) { // een ander verzoek kent de rekening van voor de eerste tik
      const twee = voorDePoging(ervoor), nee = await w.kern.uitvoeren(twee, naVraag(twee, idem));
      assert.equal(nee.status, 409, idem);
      if (idem === 'knop') assert.equal(nee.code, 'TERUGGAVE_LOOPT');
    }
    const uit = await w.antwoord(een, wat);
    assert.equal(uit.terugbetaling.stand, wat === 'ja' ? 'uitgevoerd' : 'mislukt');
    if (wat === 'nee') { // en dan is dezelfde knop genoeg om haar af te maken
      const weer = await w.antwoord(w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')), 'ja');
      assert.equal(weer.terugbetaling.stand, 'uitgevoerd');
    }
    assert.equal(w.r.correcties[0].teruggave.uitgevoerd, true);
    assert.equal(new Set(w.sleutels).size, 1, 'de bank kent er een'); assert.equal(w.opdracht().length, 1);
  }
});

test('11. viel de server om tijdens het gesprek, dan maakt een andere haar na twee minuten af', async () => {
  const w = await bankweg(), ervoor = voorDePoging(w.r);
  w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')); await wacht(() => w.bank); w.bank = null; // hier komt niemand meer op terug
  const { kern } = w.andereServer(), r = voorDePoging(ervoor);
  assert.equal((await kern.uitvoeren(r, naVraag(r, 'knop'))).code, 'TERUGGAVE_LOOPT');
  assert.equal(r.terugbetalingen[0].stand, 'bezig', 'de rekening zegt niet dat het bij de bank ligt');
  w.over(2 * 60000 + 1);
  const af = await w.antwoord(kern.uitvoeren(r, naVraag(r, 'andere-knop')), 'ja');
  assert.equal(af.terugbetaling.stand, 'uitgevoerd');
  assert.equal(new Set(w.sleutels).size, 1); assert.equal(r.terugbetalingen.length, 1);
});

test('12. een dag zonder antwoord van de bank: een mens kijkt, en pas zijn woord sluit de teruggave', async () => {
  for (const uitkomst of ['terug', 'niet-terug']) {
    const w = await bankweg();
    const mis = await w.antwoord(w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')), 'nee');
    assert.equal(mis.terugbetaling.stand, 'mislukt');
    w.over(23 * 3600000);
    const oud = await w.kern.uitvoeren(w.r, naVraag(w.r, 'knop'));
    assert.match(oud.error, /menselijke controle/); assert.equal(w.sleutels.length, 1, 'de bank kent de sleutel niet meer: dit zou een tweede zijn');
    await w.waarheid.ronde({ tot: w.klok.nu });
    const [op] = w.opdracht(); assert.match(op.escalatie.reden, /geen antwoord/);
    const { regels } = require('../server/kern/betaalregie-waarheid')(w.data);
    assert.deepEqual(regels.map(x => [x.code, x.opdrachtId]), [['TERUGBETALING-VASTGELOPEN', op.id]]);
    const mens = await w.waarheid.terugAfhandelen({ betalingId: w.r.betalingen[0].waarheidId, opdrachtId: op.id, uitkomst, door: 'Kim', reden: 'gezien op het afschrift' });
    assert.equal(mens.ok, true, JSON.stringify(mens));
    const na = await w.kern.uitvoeren(w.r, naVraag(w.r, 'knop'));
    assert.equal(w.r.correcties[0].teruggave.uitgevoerd, uitkomst === 'terug', JSON.stringify(na).slice(0, 200));
    assert.equal(w.sleutels.length, 1);
    if (uitkomst === 'terug') continue;
    // het geld is er niet, en dat is nagekeken: na de controle kan de gast het alsnog krijgen, als nieuwe opdracht
    assert.equal(w.r.terugbetalingen[0].stand, 'controle');
    await w.waarheid.controleAfronden({ betalingId: w.r.betalingen[0].waarheidId, door: 'Kim', reden: 'met de bank gebeld, mag opnieuw' });
    const af = await w.antwoord(w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')), 'ja');
    assert.equal(af.terugbetaling.stand, 'uitgevoerd', JSON.stringify(af).slice(0, 200));
    assert.equal(w.r.correcties[0].teruggave.uitgevoerd, true); assert.equal(w.r.terugbetalingen.length, 1);
    assert.equal(new Set(w.sleutels).size, 2, 'de oude sleutel kan de bank al vergeten zijn');
    assert.equal(w.waarheid.van(w.r.betalingen[0].waarheidId).terugbetaaldCenten, 1600);
    assert.equal((await w.kern.uitvoeren(w.r, naVraag(w.r, 'knop'))).herhaald, true); assert.equal(w.sleutels.length, 2);
  }
});

test('13. twee managers op hetzelfde moment, elk met een kopie van de rekening: op een bon nooit meer dan het recht', async () => {
  const db = { data: { horecaBonnen: {} } };
  const bonlaag = require('../server/kern/horeca/bon')({ db, crypto: require('crypto'), bewerkCollectie: async (k, doe) => doe(db.data[k]) });
  const { bon } = await bonlaag.maak({ zaak: 'Z', soort: 'cadeaubon', centen: 10000, idem: 'maak' });
  const af = await bonlaag.boek({ zaak: 'Z', vind: bonlaag.opId('Z', bon.id), centen: 7000, idem: 'betaal' });
  assert.equal(af.geboekt, 7000, JSON.stringify(af));
  const K = maakKern({ bonlaag: { ...bonlaag, teruggeboekt: async () => [] } }); // geen van beide zag de ander nog
  const { r } = rek({ id: 'p1', wijze: 'bon', bonId: bon.id, bonRef: af.ref, centen: 7000 });
  const kopie = [voorDePoging(r), voorDePoging(r)];
  const uit = await Promise.all(kopie.map((k, i) => K.uitvoeren(k, naVraag(k, 'toestel-' + i))));
  assert.deepEqual(uit.map(u => u.status || 200).sort(), [200, 409]);
  assert.match(uit.find(u => u.error).error, /net al iets terug/); assert.equal(uit.find(u => u.error).nietVerstuurd, true);
  assert.equal((await bonlaag.lees({ zaak: 'Z', code: (await bonlaag.roteer({ zaak: 'Z', id: bon.id, idem: 'r' })).code })).bon.saldo, 3000 + 1600);
});

test('14. en contant of met pin legt de database er maar een van vast', async () => {
  const { opslag, db } = require('./lib/verzoekopslag'), context = require('../server/db/verzoekcontext');
  const K = maakKern({}), { r } = rek({ id: 'p1', wijze: 'pin', centen: 2500 });
  const o = opslag({ rekeningen: [r] });
  const geef = idem => o.verzoek(async () => {
    const mijn = db.data.rekeningen[0], u = await K.uitvoeren(mijn, naVraag(mijn, idem, { centen: 1000 }));
    await new Promise(setImmediate); context.noteerSave(); return u;
  }, { geweigerd: u => !!u.error }).then(u => u.status || 200, e => e.code);
  assert.deepEqual((await Promise.all([geef('toestel-1'), geef('toestel-2')])).sort(), [200, 'PG_REQUEST_CONFLICT'], 'samen zouden zij 20 euro teruggeven van een recht van 16');
  assert.equal(o.bewaard('rekeningen')[0].terugbetalingen.length, 1);
  assert.equal(await geef('toestel-3'), 409, 'en wie opnieuw kijkt, ziet dat er nog 6 euro open staat');
});

test('15. hield onze eigen grendel het geld tegen, dan werkt dezelfde knop later gewoon, ook na dagen', async () => {
  const w = await bankweg(); w.dicht = true;
  const nee = await w.kern.uitvoeren(w.r, naVraag(w.r, 'knop'));
  assert.equal(nee.nietVerstuurd, true); assert.equal(nee.terugbetaling.stand, 'mislukt');
  w.over(50 * 3600000); await w.waarheid.ronde({ tot: w.klok.nu });
  assert.equal(w.opdracht()[0].escalatie, undefined, 'bij de bank valt niets na te kijken: zij weet van niets');
  w.dicht = false;
  const af = await w.antwoord(w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')), 'ja');
  assert.equal(af.terugbetaling.stand, 'uitgevoerd', JSON.stringify(af).slice(0, 200)); assert.equal(w.sleutels.length, 1);

  // maar kan een eerdere poging zijn aangekomen, dan telt de dag vanaf toen, ook als de grendel er daarna voor ging
  const x = await bankweg();
  await x.antwoord(x.kern.uitvoeren(x.r, naVraag(x.r, 'knop')), 'nee');
  x.over(20 * 3600000); x.dicht = true; await x.kern.uitvoeren(x.r, naVraag(x.r, 'knop'));
  x.over(4 * 3600000); x.dicht = false;
  assert.match((await x.kern.uitvoeren(x.r, naVraag(x.r, 'knop'))).error, /menselijke controle/);
  await x.waarheid.ronde({ tot: x.klok.nu }); assert.match(x.opdracht()[0].escalatie.reden, /geen antwoord/);
  assert.equal(x.sleutels.length, 1);
});

test('16. komt het bericht van de bank nadat een mens het geld al terug zag, dan telt dat geld een keer', async () => {
  const w = await bankweg(), betaling = w.r.betalingen[0].waarheidId, stand = () => w.waarheid.van(betaling);
  await w.antwoord(w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')), 'nee');
  w.over(24 * 3600000); await w.waarheid.ronde({ tot: w.klok.nu });
  await w.waarheid.terugAfhandelen({ betalingId: betaling, opdrachtId: w.opdracht()[0].id, uitkomst: 'terug', door: 'Kim', reden: 'staat op het afschrift' });
  const bericht = (eventId, providerRefundId) => w.waarheid.providerTerugbetaling({ eventId, providerRefundId, aanbieder: 'stripe', referentie: betaling, centen: 1600, valuta: 'eur' });
  for (const e of ['evt_1', 'evt_1', 'evt_2']) { await bericht(e, 're_9'); assert.equal(stand().terugbetaaldCenten, 1600, e); }
  assert.equal(w.opdracht()[0].providerRefundId, 're_9', 'en het kenmerk van de bank staat er voortaan bij');
  assert.deepEqual(stand().terugbetalingen.map(x => x.providerRefundId), ['re_9']);
  await bericht('evt_3', 're_10'); // een andere terugbetaling, bijvoorbeeld door de zaak zelf bij de bank gedaan
  assert.equal(stand().terugbetaaldCenten, 3200);
});

test('17. zei een mens "niet terug" en meldt de bank het daarna toch, dan gaat het niet nog eens terug', async () => {
  for (const eerst of ['afgerond', 'bericht']) {
    const w = await bankweg(), betaling = w.r.betalingen[0].waarheidId, mens = { betalingId: betaling, door: 'Kim', reden: 'niets te zien bij de bank' };
    await w.antwoord(w.kern.uitvoeren(w.r, naVraag(w.r, 'knop')), 'nee');
    w.over(24 * 3600000); await w.waarheid.ronde({ tot: w.klok.nu });
    await w.waarheid.terugAfhandelen({ ...mens, opdrachtId: w.opdracht()[0].id, uitkomst: 'niet-terug' });
    const stappen = { afgerond: () => w.waarheid.controleAfronden(mens),
      bericht: () => w.waarheid.providerTerugbetaling({ eventId: 'evt_1', providerRefundId: 're_9', aanbieder: 'stripe', referentie: betaling, centen: 1600, valuta: 'eur' }) };
    await stappen[eerst](); await stappen[eerst === 'bericht' ? 'afgerond' : 'bericht']();
    for (const knop of ['knop', 'andere-knop']) await w.kern.uitvoeren(w.r, naVraag(w.r, knop));
    assert.equal(w.sleutels.length, 1, 'de bank betaalde het al een keer terug: ' + eerst);
    // kwam het bericht tijdens de controle, dan ziet een mens het daar staan; anders is de teruggave gewoon rond
    assert.equal(w.r.terugbetalingen[0].stand, eerst === 'afgerond' ? 'uitgevoerd' : 'controle');
  }
});
