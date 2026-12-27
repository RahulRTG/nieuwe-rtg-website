/* HET RECEPT VAKMAN -- van vraag tot afspraak, en terug als het niet doorgaat.

   Een vakman kiest een recept, krijgt een website, en een klant vraagt daar een
   offerte. De tweede ingang is de Mall: een aanvaarde aanvraag wordt vanzelf een
   offerte, zodat het lid niets twee keer invult. Beide eindigen in dezelfde
   bevestigde afspraak, en beide hebben een weg terug.

   Draai los: node --test test/recept-vakman.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, maakBetaaldRtgTestaccount } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vakman-'));
let srv, lid, gast, bouw, tweede, resto;
const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, ...await r.json().catch(() => ({})) }));
const zaak = async code => {
  const r = await api('/api/supplier/roster', { code });
  return (await api('/api/supplier/login', { code, staffId: r.staff.find(x => x.role === 'manager').id, pin: '1234' })).token;
};
const account = async (n, betaald) => {
  const email = 'vakman' + n + '@example.test';
  const r = await api('/api/auth/register', { name: 'Proef ' + n, email, phone: '061234560' + n, password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg' });
  if (betaald) maakBetaaldRtgTestaccount(TMP, email);
  return r.token;
};
const mijnOfferte = async id => (await api('/api/vak/offertes/mijn', {}, lid)).offertes.find(o => o.id === id);
const bijZaak = async (t, tekst) => (await api('/api/supplier/vak/pro', {}, t)).offertes.filter(o => o.omschrijving.includes(tekst));

test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '', RTG_AI_UIT: '1' } });
  lid = await account(1, true); gast = await account(2, false);
  bouw = await zaak('CASTELL'); tweede = await zaak('AYAKA'); resto = await zaak('KIKUNOI');
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

let adres;
test('1. alleen een passende zaak kan het recept kiezen, en de site draagt een werkend offerteblok', async () => {
  assert.deepEqual((await api('/api/supplier/site/mijn', {}, bouw)).recepten.map(r => r.id), ['vakman']);
  assert.deepEqual((await api('/api/supplier/site/mijn', {}, resto)).recepten, []);
  assert.equal((await api('/api/supplier/site/genereer', { recept: 'vakman' }, resto)).status, 403);
  assert.equal((await api('/api/supplier/site/genereer', { recept: 'constructor' }, bouw)).status, 400);
  assert.equal((await api('/api/supplier/site/mijn', {}, resto)).lijst.length, 0, 'een geweigerd recept laat geen site achter');
  const r = await api('/api/supplier/site/genereer', { recept: 'vakman' }, bouw);
  assert.equal(r.status, 200, JSON.stringify(r)); adres = r.adres;
  const o = await api('/api/browser/open', { adres }, lid);
  const f = o.site.blokken.find(b => b.type === 'formulier');
  assert.equal(f.soort, 'offerte'); assert.equal(f.afspraak, true);
  assert.ok(o.site.blokken.some(b => b.type === 'kop' && b.tekst === 'Diensten'), 'het aanbod staat er live op');
});

test('2. via de website: een vraag, een prijs, een akkoord, een afspraak -- ook bij een dubbele klik', async () => {
  const lijf = { adres, tekst: 'Badkamer opnieuw betegelen, acht vierkante meter', soort: 'offerte', wens: '2027-03-01', idem: 'web-1' };
  const [a, b] = await Promise.all([api('/api/browser/bericht', lijf, lid), api('/api/browser/bericht', lijf, lid)]);
  assert.equal(a.via, 'offerte'); assert.equal(b.status, 200);
  assert.equal((await api('/api/browser/bericht', { ...lijf, tekst: 'Een heel andere klus dan daarnet' }, lid)).status, 409);
  const rij = await bijZaak(bouw, 'Badkamer'); assert.equal(rij.length, 1, 'een dubbele klik is een aanvraag');
  const id = rij[0].id;
  assert.equal((await api('/api/vak/offerte/akkoord', { id }, lid)).status, 409, 'zonder prijs valt er niets te accepteren');
  assert.equal((await api('/api/supplier/vak/offerte/antwoord', { id, prijs: 1800 }, bouw)).status, 200);
  const twee = await Promise.all([1, 2].map(() => api('/api/vak/offerte/akkoord', { id }, lid)));
  assert.deepEqual(twee.map(x => x.status).sort(), [200, 409], 'dubbel akkoord is een afspraak');
  const ref = twee.find(x => x.status === 200).boeking.ref;
  const bord = await api('/api/supplier/vak/bord', {}, bouw);
  assert.equal(bord.binnenkort.filter(x => x.ref === ref).length, 1);
  // annuleren door het lid sluit ook de offerte
  assert.equal((await api('/api/annuleer', { soort: 'boeking', ref }, lid)).status, 200);
  assert.equal((await mijnOfferte(id)).status, 'geannuleerd');
  assert.equal((await api('/api/vak/offerte/intrek', { id }, lid)).status, 409, 'een geannuleerde offerte verandert niet meer van naam');
});

test('3. een gratis account raakt zijn vraag niet kwijt: die landt als bericht in de werklijst', async () => {
  const r = await api('/api/browser/bericht', { adres, tekst: 'Kunt u mijn schuur schilderen', soort: 'offerte', idem: 'g1' }, gast);
  assert.equal(r.via, 'werklijst');
  assert.equal((await bijZaak(bouw, 'schuur')).length, 0);
});

const stand = async id => (await api('/api/mall/aanvragen/mijn', {}, lid)).aanvragen.find(a => a.id === id);
const reageer = async (id, t, prijs) => api('/api/supplier/mall/aanvraag/reageer', { id, versie: (await stand(id)).versie, tekst: 'Wij doen het graag', prijs }, t);
const kiesEnAanvaard = async (id, code, t) => {
  await api('/api/mall/aanvraag/kies', { id, versie: (await stand(id)).versie, code }, lid);
  return api('/api/supplier/mall/aanvraag/behandel', { id, versie: (await stand(id)).versie, actie: 'aanvaard' }, t);
};

test('4. via de Mall: aanvaarden maakt de offerte, en een afhaker geeft de vraag terug', async () => {
  const id = (await api('/api/mall/aanvraag', { sleutel: 'm1', wat: 'Woning isoleren', plek: 'Ibiza', verdieping: 'diensten', budget: 3000, wanneer: '2027-02-01' }, lid)).aanvraag.id;
  await reageer(id, bouw, 4200); await reageer(id, tweede, 2900);
  assert.deepEqual((await stand(id)).reacties.map(r => r.bovenBudget), [true, false], 'boven budget wordt gezegd');
  assert.equal((await kiesEnAanvaard(id, 'CASTELL', bouw)).status, 200);
  let a = await stand(id); assert.ok(a.offerteId);
  let o = await mijnOfferte(a.offerteId);
  assert.equal(o.status, 'aangevraagd'); assert.equal(o.prijs, null, 'een indicatie is geen aanbod'); assert.equal(o.wens, '2027-02-01');
  assert.equal((await bijZaak(bouw, 'isoleren'))[0].indicatie, 4200);
  // de zaak haakt af op de offerte: de aanvraag is weer open met de andere reactie
  assert.equal((await api('/api/supplier/vak/offerte/weiger', { id: a.offerteId }, bouw)).status, 200);
  a = await stand(id);
  assert.equal(a.status, 'open'); assert.equal(a.offerteId, null);
  assert.deepEqual(a.reacties.map(r => r.ingetrokken), [true, false]);
  assert.equal((await kiesEnAanvaard(id, 'AYAKA', tweede)).status, 200);
  a = await stand(id); const oid = a.offerteId;
  await api('/api/supplier/vak/offerte/antwoord', { id: oid, prijs: 2950 }, tweede);
  const ok = await api('/api/vak/offerte/akkoord', { id: oid }, lid); assert.equal(ok.status, 200);
  assert.equal(ok.boeking.customerTier, 'rtg');
  a = await stand(id); assert.equal(a.boekingRef, ok.boeking.ref);
  assert.ok(!a.acties.some(x => x.id === 'sluit'), 'een aanvraag wordt niet onder een afspraak vandaan getrokken');
  assert.equal((await api('/api/supplier/mall/aanvraag/behandel', { id, versie: a.versie, actie: 'teruggeven', tekst: 'Toch niet' }, tweede)).status, 409);
  // de zaak zegt de afspraak af: offerte dicht, vraag weer open
  assert.equal((await api('/api/supplier/booking/status', { ref: a.boekingRef, status: 'geweigerd' }, tweede)).status, 200);
  assert.equal((await mijnOfferte(oid)).status, 'geannuleerd');
  a = await stand(id); assert.equal(a.status, 'open'); assert.equal(a.boekingRef, null);
  assert.equal(a.wat, 'Woning isoleren', 'niets hoeft opnieuw te worden ingevuld');
});

test('5. teruggeven en intrekken van de aanvraag sluiten de offerte mee', async () => {
  for (const [sleutel, wie, eind] of [['m2', 'zaak', 'afgewezen'], ['m3', 'lid', 'ingetrokken']]) {
    const id = (await api('/api/mall/aanvraag', { sleutel, wat: 'Schutting plaatsen ' + sleutel, plek: 'Ibiza', verdieping: 'diensten' }, lid)).aanvraag.id;
    await reageer(id, bouw, 500); await kiesEnAanvaard(id, 'CASTELL', bouw);
    const a = await stand(id);
    const r = wie === 'zaak'
      ? await api('/api/supplier/mall/aanvraag/behandel', { id, versie: a.versie, actie: 'teruggeven', tekst: 'Wij zijn volgeboekt' }, bouw)
      : await api('/api/mall/aanvraag/sluit', { id, versie: a.versie }, lid);
    assert.equal(r.status === 200 || r.ok, true, JSON.stringify(r));
    assert.equal((await mijnOfferte(a.offerteId)).status, eind);
  }
});

test('6. een volle opslag weigert, en een winkelblok blijft een winkelblok', () => {
  const { plekVoor } = require('../server/kern/webmaker-plek');
  const lijst = [{ eigenaar: 'a' }, { eigenaar: 'b' }];
  assert.equal(plekVoor(lijst, 'c', 3), null);
  assert.equal(plekVoor(lijst, 'c', 2).status, 503);
  assert.equal(plekVoor(Array(12).fill({ eigenaar: 'c' }), 'c').status, 400);
  const w = require('../server/kern/webmaker')({ db: { data: {} }, save() {}, crypto: require('crypto') });
  const r = w.bewaar('zaak:X', { titel: 't', blokken: [{ type: 'zaakdata', bron: 'winkel' }, { type: 'zaakdata', bron: 'verzonnen' }] });
  assert.deepEqual(r.design.blokken.map(b => b.bron), ['winkel', 'contact']);
});

test('7. weigert de opslag het aanvaarden, dan blijft er geen losse offerte achter', async () => {
  const db = { data: {} }; let stuk = false, offertes = [];
  const vak = { isVak: () => true, offerteUitAanvraag: (s, a) => { offertes.push(a.id); return { ok: true, id: 'OF-1', terug: () => offertes.pop() }; } };
  const m = require('../server/kern/mall/aanvragen')({ db, crypto: require('crypto'), bijeen: async w => w(), save() { if (stuk) throw Error('proef'); },
    haalVakwerk: () => vak, plek: { plekVan: x => ({ stad: x.stad }), bereikVan: () => ({}), bedient: () => true } }).mallAanvragen;
  const z = { code: 'Z', name: 'Zaak', type: 'bouw' };
  let a = (await m.plaats('l', 'Codenaam', { wat: 'Een klus in huis', plek: 'Ibiza', verdieping: 'diensten' })).aanvraag;
  a = (await m.reageer(z, a.id, { versie: a.versie, tekst: 'Graag', prijs: 10 })).aanvraag;
  a = (await m.kies('l', a.id, 'Z', { versie: a.versie })).aanvraag;
  stuk = true;
  assert.equal((await m.zaakActie(z, a.id, 'aanvaard', { versie: a.versie })).status, 503);
  assert.deepEqual(offertes, []); assert.equal(m.mijn('l').aanvragen[0].status, 'gegund'); assert.equal(m.mijn('l').aanvragen[0].offerteId, null);
});
