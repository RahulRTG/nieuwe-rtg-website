/* RTG Thuis: thuisverhuur van lid aan lid -- ons antwoord op Airbnb, met de
   premium functies gratis. Getest: huis live zetten (validatie), zoeken met
   filters, de transparante prijsopbouw met 0% servicekosten en weekkorting,
   instant boeken vs aanvraag + hostbeslissing, dubbele periodes geweigerd,
   keyless deurcode pas dichtbij aankomst, annuleringsbeleid, reviews twee
   kanten op, wenslijst, berichten, het hostbord en de Reiswijzer die met de
   boeking meereist. Draai los: node --test test/thuis.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');

let srv, base, host, gastLid;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-thuis-'));
const api = (pad, body, token) => fetch(base + (pad.startsWith('/api/') ? pad : '/api/thuis/' + pad), {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const login = tier => fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier }) }).then(r => r.json());

// dagen in de huiszone, dezelfde klok als de check-in (kern/tijdzone.js): rond middernacht UTC scheelt dat een dag
const tijdzone = require('../server/kern/tijdzone');
const dag = n => tijdzone.plusDagen(tijdzone.datumIn(), n);

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  host = { token: (await login('business')).token };   // de host (codenaam van de business-persona)
  gastLid = { token: (await login('rtg')).token };     // de gast (ander lid)
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

let huisId, instantId;

test('een host zet zijn huis live; rommel wordt geweigerd', async () => {
  assert.equal((await api('/api/thuis/huis', { huis: { titel: '', plaats: 'Ibiza' } }, host.token)).status, 400, 'zonder titel geen huis');
  const r = await api('/api/thuis/huis', { huis: { titel: 'Finca met zeezicht', plaats: 'Ibiza', land: 'Spanje', type: 'villa',
    prijs: 200, schoonmaak: 40, borg: 300, maxGasten: 6, kortingWeek: 10, minNachten: 2,
    voorzieningen: ['wifi', 'zwembad', 'nepvoorziening'], instant: false, keyless: true, annulering: 'gemiddeld' } }, host.token);
  assert.equal(r.status, 200);
  huisId = r.body.huis.id;
  assert.equal(r.body.huis.land, 'ES', 'het land wordt uit de tekst herkend');
  assert.deepEqual(r.body.huis.voorzieningen, ['wifi', 'zwembad'], 'onbekende voorzieningen vallen weg');
  const r2 = await api('/api/thuis/huis', { huis: { titel: 'Stadsloft', plaats: 'Ibiza', type: 'appartement', prijs: 90, maxGasten: 2, instant: true } }, host.token);
  instantId = r2.body.huis.id;
  assert.ok(instantId);
});

/* De voltooiproef van Logeren bij leden (scripts/lib/voltooi/huis.js, 19 oktober
   2026): een dubbele tik op "opslaan" zette een nieuw huis er twee keer neer.
   Met de herhaalsleutel die het scherm meestuurt, is het een huis. */
test('dezelfde herhaalsleutel bij een nieuw huis is een huis, een nieuwe sleutel een tweede', async () => {
  const lijf = { idem: 'toets-thuis-huis-1', huis: { titel: 'Dubbeltikhuis', plaats: 'Ibiza', prijs: 80, maxGasten: 2 } };
  const [a, b] = await Promise.all([api('/api/thuis/huis', lijf, host.token), api('/api/thuis/huis', lijf, host.token)]);
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal(a.body.huis.id, b.body.huis.id, 'hetzelfde huis');
  const nog = await api('/api/thuis/huis', Object.assign({}, lijf, { idem: 'toets-thuis-huis-2' }), host.token);
  const mijn = (await api('/api/thuis/huizen', {}, host.token)).body.huizen.filter(h => h.titel === 'Dubbeltikhuis');
  assert.equal(mijn.length, 2, 'een nieuwe sleutel is een bewust tweede huis');
  for (const h of mijn) await api('/api/thuis/huis', { id: h.id, huis: { titel: 'Dubbeltikhuis', plaats: 'Ibiza', live: false } }, host.token);
  assert.ok(nog.body.huis.id);
});

/* En na een crash: de antwoordkas in het geheugen is dan leeg, en alleen de
   kern kan de herhaling nog herkennen, omdat de sleutel op het huis zelf staat.
   Twee keer het domein op dezelfde gegevens -- precies wat een herstart doet. */
test('na een herstart is dezelfde herhaalsleutel nog steeds hetzelfde huis', () => {
  const crypto = require('crypto');
  const maak = (data) => require('../server/kern/thuis')({ db: { data }, save: () => {}, crypto,
    schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200), reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {} });
  const data = {};
  const eerst = maak(data).thuis.thuisHuisZet('Gastheer', { titel: 'Na de storing', plaats: 'Ibiza' }, null, 'sleutel-1');
  const na = maak(JSON.parse(JSON.stringify(data))).thuis.thuisHuisZet('Gastheer', { titel: 'Na de storing', plaats: 'Ibiza' }, null, 'sleutel-1');
  assert.equal(na.huis.id, eerst.huis.id);
});

test('zoeken: filters werken en het eigen huis staat er voor de host niet tussen', async () => {
  const alles = await api('/api/thuis/zoek', { plaats: 'ibiza', gasten: 2 }, gastLid.token);
  assert.equal(alles.body.huizen.length, 2, 'de gast ziet beide huizen');
  const eigen = await api('/api/thuis/zoek', { plaats: 'ibiza' }, host.token);
  assert.equal(eigen.body.huizen.length, 0, 'de host vindt zijn eigen huizen niet als gast');
  const groot = await api('/api/thuis/zoek', { plaats: 'ibiza', gasten: 5 }, gastLid.token);
  assert.equal(groot.body.huizen.length, 1, 'gastenfilter: alleen de finca past bij 5 gasten');
  const instant = await api('/api/thuis/zoek', { plaats: 'ibiza', instant: true }, gastLid.token);
  assert.deepEqual(instant.body.huizen.map(h => h.id), [instantId], 'instant-filter');
});

test('de prijsopbouw: weekkorting, schoonmaak en ALTIJD 0 servicekosten', async () => {
  const d = await api('/api/thuis/detail', { id: huisId, van: dag(10), tot: dag(17) }, gastLid.token);
  const p = d.body.huis.prijsopbouw;
  assert.equal(p.nachten, 7);
  assert.equal(p.basis, 1400);
  assert.equal(p.kortingPct, 10);
  assert.equal(p.korting, 140);
  assert.equal(p.schoonmaak, 40);
  assert.equal(p.serviceKosten, 0, 'het punt: 0% servicekosten');
  assert.equal(p.totaal, 1300);
  assert.equal(p.borg, 300);
  assert.ok(d.body.huis.reiswijzer && d.body.huis.reiswijzer.code === 'ES', 'de reiswijzer van Spanje staat bij het huis');
});

let aanvraagRef, instantRef;
// sinds 30 december 2026 betaalt de gast vooraf via RTG Pay; pas daarna is het bevestigd
const betaal = (b, t = gastLid.token) => api('/api/thuis/betaal', { ref: b.ref, totaal: b.prijsopbouw.totaal }, t);
test('boeken: instant is meteen bevestigd; een aanvraag wacht op de host; dubbel kan niet', async () => {
  const inst = await api('/api/thuis/boek', { id: instantId, van: dag(10), tot: dag(12), gasten: 2 }, gastLid.token);
  assert.equal(inst.status, 200);
  assert.equal(inst.body.boeking.status, 'wacht-op-betaling');
  assert.equal((await betaal(inst.body.boeking)).status, 200);
  assert.equal((await api('/api/thuis/mijn', {}, gastLid.token)).body.reizen[0].status, 'bevestigd', 'betaald is bevestigd, zonder dat de host iets hoeft te doen');
  assert.equal(inst.body.reiswijzer.code, 'ES', 'de reiswijzer reist mee met de boeking');
  instantRef = inst.body.boeking.ref;
  const dubbel = await api('/api/thuis/boek', { id: instantId, van: dag(11), tot: dag(13), gasten: 1 }, gastLid.token);
  assert.equal(dubbel.status, 409, 'overlappende periode geweigerd');
  const kort = await api('/api/thuis/boek', { id: huisId, van: dag(10), tot: dag(11), gasten: 2 }, gastLid.token);
  assert.equal(kort.status, 400, 'minimaal aantal nachten wordt bewaakt');
  // dit verblijf begint vandaag: inchecken kan alleen op de dagen van het verblijf
  const aan = await api('/api/thuis/boek', { id: huisId, van: dag(0), tot: dag(4), gasten: 4 }, gastLid.token);
  assert.equal(aan.body.boeking.status, 'aangevraagd');
  aanvraagRef = aan.body.boeking.ref;
  assert.equal((await api('/api/thuis/boek', { id: huisId, van: dag(1), tot: dag(4), gasten: 1 }, host.token)).status, 400, 'je eigen huis boeken hoeft niet');
});

test('de host ziet de aanvraag op zijn bord en accepteert; de gast checkt in en de deurcode verschijnt', async () => {
  const bord = await api('/api/thuis/bord', {}, host.token);
  assert.equal(bord.body.aanvragen.length, 1);
  const ok = await api('/api/thuis/beslis', { ref: aanvraagRef, akkoord: true }, host.token);
  assert.equal(ok.body.boeking.status, 'wacht-op-betaling');
  assert.equal((await api('/api/thuis/checkin', { ref: aanvraagRef }, gastLid.token)).status, 409, 'onbetaald kom je er niet in');
  assert.equal((await betaal(ok.body.boeking)).status, 200);
  // de instant-boeking (keyless is uit op de loft): geen deurcode; de finca heeft keyless
  /* EEN VERBLIJF VER WEG: geen deurcode, en inchecken kan nog niet. Er stond
     geen datumcontrole op de check-in, dus wie voor over een maand boekte kon
     meteen inchecken en had dan de deurcode. */
  const ver = await api('/api/thuis/boek', { id: huisId, van: dag(100), tot: dag(104), gasten: 2 }, gastLid.token);
  await api('/api/thuis/beslis', { ref: ver.body.boeking.ref, akkoord: true }, host.token);
  await betaal(ver.body.boeking);
  const mijnVoor = await api('/api/thuis/mijn', {}, gastLid.token);
  const finca = mijnVoor.body.reizen.find(b => b.ref === ver.body.boeking.ref);
  assert.equal(finca.deurcode, null, 'de deurcode is er pas dichtbij aankomst of na check-in');
  const teVroeg = await api('/api/thuis/checkin', { ref: ver.body.boeking.ref }, gastLid.token);
  // ZAKT OP: zonder de datumcontrole in kern/thuis/boeken.js geeft dit 200 met de deurcode erbij
  assert.equal(teVroeg.status, 409, 'inchecken kan pas op de dag van aankomst');
  assert.match(teVroeg.body.error, new RegExp(dag(100)), 'en de melding zegt vanaf wanneer');
  assert.equal((await api('/api/thuis/mijn', {}, gastLid.token)).body.reizen.find(b => b.ref === ver.body.boeking.ref).deurcode, null, 'en de deurcode blijft dicht');
  assert.equal((await api('/api/thuis/annuleer', { ref: ver.body.boeking.ref, terug: ver.body.boeking.prijsopbouw.totaal }, gastLid.token)).status, 200, 'annuleren kan dan ook nog gewoon');
  const inChk = await api('/api/thuis/checkin', { ref: aanvraagRef }, gastLid.token);
  assert.equal(inChk.body.boeking.status, 'ingecheckt');
  assert.match(inChk.body.boeking.deurcode, /^\d{6}$/, 'na check-in staat de keyless deurcode klaar');
  const uit = await api('/api/thuis/checkuit', { ref: aanvraagRef }, gastLid.token);
  assert.equal(uit.body.boeking.status, 'uitgecheckt');
  assert.equal(uit.body.boeking.uitbetaling, undefined, 'wie via RTG betaalde hoeft niets meer af te spreken');
  assert.equal(uit.body.boeking.geld.stand, 'vast', 'en het geld staat vast tot de dag na vertrek');
});

test('reviews twee kanten op, een keer per kant; het huis krijgt zijn rating', async () => {
  assert.equal((await api('/api/thuis/review', { ref: aanvraagRef, sterren: 9 }, gastLid.token)).status, 400, 'sterren 1-5');
  assert.equal((await api('/api/thuis/review', { ref: aanvraagRef, sterren: 5, tekst: 'Prachtig huis' }, gastLid.token)).status, 200);
  assert.equal((await api('/api/thuis/review', { ref: aanvraagRef, sterren: 4 }, gastLid.token)).status, 409, 'niet twee keer');
  assert.equal((await api('/api/thuis/review', { ref: aanvraagRef, sterren: 5, tekst: 'Nette gast' }, host.token)).status, 200, 'de host beoordeelt de gast');
  const rev = await api('/api/thuis/reviews', { id: huisId }, gastLid.token);
  assert.equal(rev.body.rating.sterren, 5);
  assert.equal(rev.body.reviews.length, 1, 'alleen de gast-over-huis-reviews staan bij het huis');
});

test('annuleren volgt het beleid van het huis (gemiddeld: ver vooruit 100%)', async () => {
  const b = await api('/api/thuis/boek', { id: huisId, van: dag(30), tot: dag(33), gasten: 2 }, gastLid.token);
  await api('/api/thuis/beslis', { ref: b.body.boeking.ref, akkoord: true }, host.token);
  const ann = await api('/api/thuis/annuleer', { ref: b.body.boeking.ref }, gastLid.token);
  assert.equal(ann.body.terugPct, 100, '30 dagen vooruit bij beleid gemiddeld = alles terug');
});

test('wenslijst, berichten en het hostbord met inkomsten en blokkades', async () => {
  await api('/api/thuis/wens', { id: huisId }, gastLid.token);
  const w = await api('/api/thuis/wenslijst', {}, gastLid.token);
  assert.equal(w.body.huizen.length, 1);
  assert.equal((await api('/api/thuis/bericht', { ref: instantRef, tekst: 'Hoe laat kunnen we erin?' }, gastLid.token)).status, 200);
  const ber = await api('/api/thuis/berichten', { ref: instantRef }, host.token);
  assert.equal(ber.body.berichten.length, 1, 'de host leest het bericht op de boeking');
  const vreemd = await api('/api/thuis/berichten', { ref: instantRef }, (await login('lifestyle')).token);
  assert.equal(vreemd.status, 403, 'buitenstaanders lezen niet mee');
  const blok = await api('/api/thuis/blokkeer', { id: huisId, van: dag(60), tot: dag(65) }, host.token);
  assert.equal(blok.status, 200);
  assert.equal((await api('/api/thuis/boek', { id: huisId, van: dag(61), tot: dag(63), gasten: 2 }, gastLid.token)).status, 409, 'geblokkeerde datums zijn niet boekbaar');
  const bord = await api('/api/thuis/bord', {}, host.token);
  assert.equal(bord.body.inkomstenTotaal, 840, 'de afgeronde finca-boeking telt als inkomsten (4 nachten x 200 + 40 schoonmaak, geen weekkorting)');
});

test('hosts horen bij de leveranciers: de zaak host onder de zaaknaam, manager beheert, staf leest', async () => {
  const roster = await (await fetch(base + '/api/supplier/roster', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'KIKUNOI' }) })).json();
  const man = roster.staff.find(x => x.role === 'manager');
  const staf = roster.staff.find(x => x.role !== 'manager');
  const sup = (pad, body, token) => fetch(base + (pad.startsWith('/api/') ? pad : '/api/supplier/' + pad), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body || {})
  }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const manT = (await sup('/api/supplier/login', { code: 'KIKUNOI', staffId: man.id, pin: '1234' })).body.token;
  const stafT = (await sup('/api/supplier/login', { code: 'KIKUNOI', staffId: staf.id, pin: '5678' })).body.token;

  // de manager zet een huis van de zaak live; de staf mag dat niet
  assert.equal((await sup('/api/supplier/thuis/huis', { huis: { titel: 'Gastenverblijf boven de zaak', plaats: 'Ibiza', prijs: 95, maxGasten: 2, instant: true } }, stafT)).status, 403, 'alleen de manager zet huizen live');
  const zet = await sup('/api/supplier/thuis/huis', { huis: { titel: 'Gastenverblijf boven de zaak', plaats: 'Ibiza', land: 'Spanje', type: 'appartement', prijs: 95, maxGasten: 2, instant: false, keyless: true } }, manT);
  assert.equal(zet.status, 200);
  const zaakHuisId = zet.body.huis.id;

  // gasten zien de ZAAKNAAM als host (nooit de vlag 'zaak:CODE')
  const vind = await api('/api/thuis/zoek', { plaats: 'gastenverblijf' }, gastLid.token);
  assert.equal(vind.body.huizen.length, 1);
  assert.ok(vind.body.huizen[0].hostZaak, 'het huis is herkenbaar als zaak-aanbod');
  assert.ok(!/^zaak:/.test(vind.body.huizen[0].host), 'de interne vlag lekt nooit naar buiten');
  assert.match(vind.body.huizen[0].host, /Sal de Mar|Kikunoi/i, 'de gast ziet de zaaknaam');

  // een lid vraagt aan; de staf ziet het bord, de manager beslist
  const b = await api('/api/thuis/boek', { id: zaakHuisId, van: dag(50), tot: dag(52), gasten: 2 }, gastLid.token);
  assert.equal(b.body.boeking.status, 'aangevraagd');
  const bord = await sup('/api/supplier/thuis/bord', {}, stafT);
  assert.equal(bord.status, 200);
  assert.equal(bord.body.aanvragen.length, 1, 'het hele team leest het bord');
  assert.equal((await sup('/api/supplier/thuis/beslis', { ref: b.body.boeking.ref, akkoord: true }, stafT)).status, 403, 'beslissen is voor de manager');
  const ok = await sup('/api/supplier/thuis/beslis', { ref: b.body.boeking.ref, akkoord: true }, manT);
  assert.equal(ok.body.boeking.status, 'wacht-op-betaling');
  assert.equal((await sup('/api/supplier/thuis/prijsadvies', { id: zaakHuisId }, stafT)).status, 200, 'het prijsadvies mag het team lezen');
});

test('prijsadvies en poorten: gast (gratis app) mag kijken, niet boeken', async () => {
  const adv = await api('/api/thuis/prijsadvies', { id: huisId }, host.token);
  assert.equal(adv.status, 200);
  assert.ok(adv.body.advies > 0 && adv.body.uitleg, 'het AI-advies zegt eerlijk waarom');
  const g = await login('guest');
  assert.equal((await api('/api/thuis/zoek', { plaats: 'ibiza' }, g.token)).status, 200, 'kijken mag iedereen');
  assert.equal((await api('/api/thuis/boek', { id: huisId, van: dag(40), tot: dag(42), gasten: 1 }, g.token)).status, 403, 'boeken is voor leden');
});

/* /api/thuis/typen en /api/thuis/cohost: de keuzelijsten voor het huisformulier,
   en een co-host die meebeheert. Alleen de HOOFDHOST zet of haalt co-hosts; een
   co-host mag daarna beheren (hier: het prijsadvies lezen), en na het weghalen
   niet meer.
   MUTATIE GEZIEN ZAKKEN: in server/kern/thuis/aanbod.js `h.host !== codenaam` in
   coHostZet() op `false`; de toets zakte op "alleen de hoofdhost beheert de
   co-hosts". */
test('typen voor het formulier, en een co-host die de hoofdhost zelf aanwijst', async () => {
  const t = await api('/api/thuis/typen', {}, gastLid.token);
  assert.equal(t.status, 200);
  assert.ok(t.body.types.villa && t.body.types.appartement, 'de huistypen staan erin');
  assert.ok(Array.isArray(t.body.voorzieningen) ? t.body.voorzieningen.length > 0 : Object.keys(t.body.voorzieningen).length > 0,
    'en de voorzieningen');
  assert.equal((await fetch(base + '/api/thuis/typen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);

  const gastNaam = (await fetch(base + '/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json',
    Authorization: 'Bearer ' + gastLid.token }, body: '{}' }).then(r => r.json())).state.user.codename;
  assert.ok(gastNaam, 'de gast heeft een codenaam');
  assert.equal((await api('/api/thuis/prijsadvies', { id: huisId }, gastLid.token)).status, 404, 'zonder co-hostschap beheert de gast niets');
  assert.equal((await api('/api/thuis/cohost', { id: huisId, wie: gastNaam }, gastLid.token)).status, 403, 'alleen de hoofdhost beheert de co-hosts');
  assert.equal((await api('/api/thuis/cohost', { id: huisId, wie: '' }, host.token)).status, 400);

  const zet = await api('/api/thuis/cohost', { id: huisId, wie: gastNaam }, host.token);
  assert.equal(zet.status, 200, JSON.stringify(zet.body).slice(0, 160));
  assert.equal(zet.body.coHosts.length, 1, 'er staat een co-host');
  assert.deepEqual(zet.body.coHosts, [gastNaam]);
  assert.equal((await api('/api/thuis/prijsadvies', { id: huisId }, gastLid.token)).status, 200, 'de co-host mag meebeheren');
  const beheerd = await fetch(base + '/api/thuis/huizen', { method: 'POST', headers: { 'Content-Type': 'application/json',
    Authorization: 'Bearer ' + gastLid.token }, body: '{}' }).then(r => r.json());
  assert.deepEqual(beheerd.huizen.map(h => h.id), [huisId], 'de co-host ziet precies het huis dat hij meebeheert');
  assert.equal((await api('/api/thuis/cohost', { id: huisId, wie: gastNaam }, gastLid.token)).status, 403, 'maar zet zelf geen co-hosts');

  const weg = await api('/api/thuis/cohost', { id: huisId, wie: gastNaam, weg: true }, host.token);
  assert.equal(weg.status, 200);
  assert.equal(weg.body.coHosts.length, 0);
  assert.equal((await api('/api/thuis/prijsadvies', { id: huisId }, gastLid.token)).status, 404, 'na het weghalen beheert hij niets meer');
  const hostHuizen = await fetch(base + '/api/thuis/huizen', { method: 'POST', headers: { 'Content-Type': 'application/json',
    Authorization: 'Bearer ' + host.token }, body: '{}' }).then(r => r.json());
  assert.ok(hostHuizen.huizen.some(h => h.id === huisId) && hostHuizen.huizen.some(h => h.id === instantId), 'de host ziet zijn eigen huizen');
});

/* De herhaling van een afgebroken aanvraag (19 oktober 2026): de tweede poging
   met dezelfde sleutel kreeg "deze periode is al bezet" over de eigen boeking.
   Nu: 200, herhaald, en precies een boeking -- ook na een herstart (de sleutel
   staat op de boeking). Dezelfde sleutel voor een andere aanvraag is een 409. */
test('dezelfde herhaalsleutel bij boeken geeft de eigen aanvraag terug, ook na een herstart', () => {
  const crypto = require('crypto');
  const maak = (data) => require('../server/kern/thuis')({ db: { data }, save: () => {}, crypto,
    schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200), reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {} }).thuis;
  const data = {};
  const h = maak(data).thuisHuisZet('Gastheer', { titel: 'Herhaalhuis', plaats: 'Ibiza', maxGasten: 4 }, null).huis;
  const lijf = { id: h.id, van: dag(20), tot: dag(23), gasten: 2, idem: 'boek-1' };
  const eerst = maak(data).thuisBoek('Gast', lijf);
  assert.ok(eerst.ok);
  const na = maak(JSON.parse(JSON.stringify(data)));
  const nogEens = na.thuisBoek('Gast', lijf);
  assert.equal(nogEens.herhaald, true, 'een herhaling en geen "al bezet"');
  assert.equal(nogEens.boeking.ref, eerst.boeking.ref);
  assert.equal(na.thuisMijnReizen('Gast').reizen.filter(b => b.huisId === h.id).length, 1);
  assert.equal(na.thuisBoek('Gast', Object.assign({}, lijf, { van: dag(30), tot: dag(32) })).status, 409);
});

/* HET BORD VAN DE VERHUURDER. "Komende en lopende verblijven" toonde de twintig nieuwste
   boekingen: een gast die er al was viel eraf zodra er genoeg nieuwe bij kwamen, en wie hem
   moet uitchecken zag hem dus niet meer. */
test('het hostbord: wie binnen is staat bovenaan en valt er niet af, en de deurcode blijft van de gast', () => {
  const crypto = require('crypto'), data = {};
  const { thuis } = require('../server/kern/thuis')({ db: { data }, save: () => {}, crypto,
    schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200), reiswijzer: null, landVind: () => null, findSupplier: () => null, LANDEN: {} });
  const id = thuis.thuisHuisZet('Gastheer', { titel: 'Bordhuis', plaats: 'Ibiza', maxGasten: 4, instant: true, keyless: true }, null).huis.id;
  const boek = (van, tot) => { const r = thuis.thuisBoek('Gast', { id, van: dag(van), tot: dag(tot), gasten: 1 }); assert.ok(r.ok, r.error); return data.thuisBoekingen.find(b => b.ref === r.boeking.ref); };
  const zet = (b, van, tot) => Object.assign(b, { van: dag(van), tot: dag(tot) });
  const binnen = boek(1, 3), voorbij = boek(4, 6), straks = boek(7, 9);
  zet(binnen, -2, 2); zet(voorbij, -30, -28);
  assert.ok(thuis.thuisCheckin('Gast', binnen.ref).ok);
  assert.deepEqual(thuis.thuisHostBord('Gastheer').komend.map(b => b.ref), [binnen.ref, straks.ref, voorbij.ref], 'wat voorbij is staat onderaan');
  for (let n = 0; n < 60; n++) boek(200 + 3 * n, 202 + 3 * n);

  const komend = thuis.thuisHostBord('Gastheer').komend;
  assert.equal(komend[0].ref, binnen.ref, 'wie binnen is staat bovenaan, hoe lang geleden hij ook boekte');
  assert.equal(komend[1].ref, straks.ref, 'daarna wie het eerst komt');
  assert.deepEqual(komend.slice(1).map(b => b.van), komend.slice(1).map(b => b.van).sort());
  assert.equal(komend.some(b => b.ref === voorbij.ref), false, 'een verblijf dat voorbij is verdringt niemand');
  assert.equal(komend.length, 51);

  // de verhuurder ziet nergens de code waarmee de gast binnenkomt
  assert.match(binnen.deurcode, /^\d{6}$/);
  assert.equal(komend.some(b => b.deurcode), false);
  const aanvraag = thuis.thuisHuisZet('Gastheer', { titel: 'Vraaghuis', plaats: 'Ibiza', maxGasten: 4, instant: false, keyless: true }, null).huis.id;
  const vraag = thuis.thuisBoek('Gast', { id: aanvraag, van: dag(1), tot: dag(3), gasten: 1 }).boeking.ref;
  assert.equal(thuis.thuisBeslis('Gastheer', vraag, true).boeking.deurcode, null);

  // een co-host ziet hetzelfde bord en doet hetzelfde; een ander niet
  assert.equal(thuis.thuisCoHost('Gastheer', id, 'Co').ok, true);
  assert.equal(thuis.thuisHostBord('Co').komend[0].ref, binnen.ref);
  assert.equal(thuis.thuisCheckuit('Vreemde', binnen.ref).status, 404);
  const uit = thuis.thuisCheckuit('Co', binnen.ref);
  assert.deepEqual([uit.ok, uit.boeking && uit.boeking.status, uit.boeking && uit.boeking.uitbetaling.status], [true, 'uitgecheckt', 'zelf-afspreken']);
});
