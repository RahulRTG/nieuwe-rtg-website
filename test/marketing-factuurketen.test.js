/* De hele weg van een factuur die de zaak in gewone taal maakt (MARKETING.md par. 6.5 en
   6.6a): voorstel, goedkeuren, open staan, over de datum gaan, herinneren, versturen.

   Tot 22 december 2026 brak die weg op twee plekken, en geen toets zag het omdat elke
   schakel los klopte. De kaart zei "zonder btw" en er werd inclusief geboekt. En de
   geboekte factuur stond meteen op betaald, dus een herinnering kon nooit komen.

   Twee servers op dezelfde opslag: de eerste boekt vandaag, de tweede draait twintig
   dagen later (RTG_KLOK). Zo is het de echte vervaldatum die verloopt.
   Draai: node --test test/marketing-factuurketen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { startServer, stop } = require('./helper');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-factuurketen-'));
let srv;
const start = async (klok) => { srv = await startServer({ env: { RTG_DATA_DIR: dataDir, RTG_DEMO: '1', RTG_AI_UIT: '1', SMTP_URL: '', RTG_KLOK: klok } }); };
test.after(async () => { if (srv) await stop(srv.child); fs.rmSync(dataDir, { recursive: true, force: true }); });

async function vraag(pad, body, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function post(pad, body, token) {
  const r = await vraag(pad, body, token);
  assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body).slice(0, 250));
  return r.body;
}
const inlog = async (code) => {
  const man = (await post('/api/supplier/roster', { code })).staff.find((s) => s.role === 'manager');
  return (await post('/api/supplier/login', { code, staffId: man.id, pin: '1234' })).token;
};
/* Laat de Invoice Chaser kijken en geef terug welke herinneringen er op de balie wachten. */
const herinneringen = async (zaak) => {
  await post('/api/supplier/marketing/finance/herinneringen', {}, zaak);
  return (await post('/api/supplier/marketing/balie', {}, zaak)).voorstellen.filter((v) => v.soort === 'herinnering' && v.status === 'wacht');
};
const KLANT = { email: 'factuurklant@example.test', password: 'geheim12345' };

test('een goedgekeurde factuur staat open, verloopt, en de herinnering komt bij de klant aan', async () => {
  await start('');
  let zaak = await inlog('KIKUNOI');
  const lid = (await post('/api/auth/register', { name: 'Factuur Klant', phone: '0612345744', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg', ...KLANT })).token;
  const codenaam = (await post('/api/state', {}, lid)).state.user.codename;

  const v = (await post('/api/supplier/marketing/finance/factuur', { opdracht: 'maak een factuur voor ' + codenaam + ', 2 uur advies a 1.200 euro' }, zaak)).voorstel;
  assert.match(v.concept, /Prijs per stuk inclusief btw: 1200,00\nTotaal inclusief btw: 2400,00$/);
  const ok = (await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', versie: v.versie }, zaak)).voorstel;
  assert.equal(ok.uitgevoerd, true, ok.uitgangReden);
  assert.equal(ok.uitkomst.includes(codenaam), false, 'de uitkomst noemt de klant niet');
  const f = (await post('/api/facturen/mijn', {}, lid)).facturen.find((x) => x.totaal === 2400);
  assert.ok(f, 'de klant heeft precies het goedgekeurde totaal');
  assert.equal(f.betaald, false);
  assert.ok(Math.abs(f.subtotaal + f.btwBedrag - f.totaal) < 0.005 && f.btwBedrag > 0, 'de btw zit in dat totaal');

  assert.deepEqual(await herinneringen(zaak), [], 'wie nog tijd heeft krijgt geen herinnering');

  await stop(srv.child); srv = null; await start('+20d');
  zaak = await inlog('KIKUNOI');
  const klant = (await post('/api/auth/login', { login: KLANT.email, password: KLANT.password, pasApp: 'rtg' })).token;
  const h = await herinneringen(zaak);
  assert.equal(h.length, 1, 'na de vervaldatum is er een voorstel');
  assert.match(h[0].concept, new RegExp('factuur ' + f.nummer + ' nog open: € 2\\.400,00, te betalen uiterlijk'));
  const na = (await post('/api/supplier/marketing/balie/beslis', { id: h[0].id, actie: 'goedkeuren', versie: h[0].versie }, zaak)).voorstel;
  assert.equal(na.uitgevoerd, true, na.uitgangReden);
  assert.match(na.uitkomst, /versturen doet u daar$/, 'RTG weet wie de klant is');
  assert.equal(na.uitkomst.includes(codenaam), false);

  const concept = (await post('/api/supplier/rtmail/concepten', {}, zaak)).concepten.find((c) => c.id === na.verwijzing.id);
  assert.ok(concept && concept.naar, 'het concept heeft de klant al als ontvanger');
  const van = async () => (await post('/api/member/rtmail/inbox', {}, klant)).berichten.filter((m) => m.onderwerp === 'Herinnering: factuur ' + f.nummer);
  assert.equal((await van()).length, 0, 'klaargezet is nog niet verstuurd');
  await post('/api/supplier/rtmail/concept/verstuur', { id: concept.id }, zaak);
  assert.equal((await van()).length, 1, 'na versturen staat hij bij precies deze klant');

  /* Betaalt de klant, dan zet de zaak hem op betaald en is er niets meer te herinneren. */
  await post('/api/supplier/facturen/betaald', { id: f.id, betaald: true }, zaak);
  assert.equal((await post('/api/facturen/mijn', {}, klant)).facturen.find((x) => x.id === f.id).betaald, true, 'ook de klant ziet dat hij betaald is');
  assert.deepEqual(await herinneringen(zaak), []);
});

test('een oud voorstel dat "zonder btw" zei, wordt niet stil inclusief geboekt', async () => {
  const zaak = await inlog('KIKUNOI');
  const v = (await post('/api/supplier/marketing/finance/factuur', { opdracht: 'maak een factuur voor Gouden Vos, 1 uur advies a 80 euro' }, zaak)).voorstel;
  const oud = v.concept.replace(' inclusief btw: 80,00\nTotaal inclusief', ': 80,00\nTotaal zonder');
  assert.match(oud, /Totaal zonder btw: 80,00$/);
  const tel = async () => (await post('/api/supplier/facturen/mijn', {}, zaak)).stats.verkocht;
  const voor = await tel();
  const na = await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'aanpassen', concept: oud, versie: v.versie }, zaak);
  const r = await vraag('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', versie: na.voorstel.versie }, zaak);
  assert.notEqual(r.status === 200 && r.body.voorstel.uitgevoerd, true);
  assert.match(JSON.stringify(r.body), /inclusief btw/, 'de reden staat erbij');
  assert.equal(await tel(), voor, 'er is niets geboekt');
});

test('een betaaltermijn is geen aantal, en een omschrijving zonder btw is op de balie niet goed te keuren', async () => {
  const zaak = await inlog('KIKUNOI');
  const opdracht = (zin) => vraag('/api/supplier/marketing/finance/factuur', { opdracht: 'maak een factuur voor Gouden Vos, ' + zin }, zaak);
  const v = (await opdracht('advies a 500 euro, te betalen binnen 30 dagen')).body.voorstel;
  assert.match(v.concept, /\nAantal: 1\nPrijs per stuk inclusief btw: 500,00\nTotaal inclusief btw: 500,00$/, 'geen 30 x 500');
  for (const zin of ['3 uur advies voor 240 euro totaal', 'advies 80 euro excl. 21% btw']) {
    const r = await opdracht(zin);
    assert.equal(r.status, 400, zin); assert.match(r.body.error, /Schrijf het zo|inclusief btw/, zin);
  }
  const tel = async () => (await post('/api/supplier/facturen/mijn', {}, zaak)).stats.verkocht, voor = await tel();
  const na = (await post('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'aanpassen', concept: v.concept.replace(/Omschrijving: .*/, 'Omschrijving: advies excl. 21% btw'), versie: v.versie }, zaak)).voorstel;
  const nee = await vraag('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren', versie: na.versie }, zaak);
  assert.equal(nee.status, 422, JSON.stringify(nee.body).slice(0, 200));
  assert.match(JSON.stringify(nee.body), /in de omschrijving staat/);
  assert.equal(await tel(), voor, 'er is niets geboekt');
});
