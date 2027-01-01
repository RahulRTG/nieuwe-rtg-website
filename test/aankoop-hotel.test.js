/* Zakelijk boeken bij een hotel, van aanvraag tot creditnota, door de echte routes.
   Werkgever: MKKX (een vervoerder die hier KLANT is). Hotel: HOSHI. Draai los:
   node --test test/aankoop-hotel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./aankoop-helper');
const tijdzone = require('../server/kern/tijdzone');

let o, post, baas, hotel, werker, collega;
const dag = n => tijdzone.plusDagen(tijdzone.datumIn(new Date().toISOString()), n);
const boek = (wie, van, meer) => post('verblijf', { supplierCode: 'HOSHI', roomId: 'r2', aankomst: dag(van), vertrek: dag(van + 1), personen: 1,
  zakelijk: { org: 'MKKX', reden: 'Beurs op Ibiza' }, ...meer }, wie.token);
const mijn = async (wie, id) => (await post('verblijf/mijn', {}, wie.token)).body.verblijven.find(v => v.id === id);
const besluit = (id, akkoord, token, toelichting) => post('supplier/aankoop/besluit', { soort: 'verblijf', id, akkoord, toelichting }, token);
const bord = async () => (await post('supplier/receptie', {}, hotel)).body;

test.before(async () => {
  o = await opzet({ naam: 'aankoop-hotel' }); post = o.post;
  baas = await o.manager('MKKX'); hotel = await o.manager('HOSHI');
  werker = await o.inDienst(await o.lid('Nora Vermeer'), 'MKKX', 'Ibiza Executive Cars', baas);
  await o.opRekening(werker, 'MKKX', 'HOSHI', hotel);
  collega = await o.inDienst(await o.lid('Sam de Wit'), 'MKKX', 'Ibiza Executive Cars', baas, 'manager');
});
test.after(() => o.dicht());

test('wie er niet werkt koopt niets op rekening, en zonder reden ook niet', async () => {
  const vreemde = await o.lid('Vreemde');
  assert.deepEqual((await post('aankoop/werkgevers', {}, vreemde.token)).body.werkgevers, []);
  assert.equal((await boek(vreemde, 3)).status, 403);
  assert.equal((await boek(werker, 3, { zakelijk: { org: 'MKKX', reden: '' } })).status, 400);
  assert.equal((await boek(werker, 3, { zakelijk: { org: 'HOSHI', reden: 'Beurs' } })).status, 403);
  assert.equal((await post('verblijf/mijn', {}, werker.token)).body.verblijven.length, 0);
  const w = (await post('aankoop/werkgevers', {}, werker.token)).body.werkgevers;
  assert.equal(w.length, 1); assert.equal(w[0].org, 'MKKX'); assert.equal(w[0].akkoordVanaf, null);
});

test('heen en terug: aanvraag, akkoord, verblijf, factuur, vraag en creditnota', async () => {
  const r = await boek(werker, 0);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = r.body.verblijf.id;
  assert.equal(r.body.verblijf.status, 'wacht-akkoord');
  // de dubbele tik is geen tweede kamer
  assert.equal((await boek(werker, 0)).body.verblijf.id, id);
  // het hotel weet van niets
  assert.equal((await bord()).aanvragen.length, 0);
  assert.ok(!(await o.zaakPost(hotel)).some(x => /verblijfsaanvraag/.test(x)));
  assert.equal((await post('supplier/verblijf/beslis', { id, actie: 'bevestig' }, hotel)).status, 409);
  // de manager ziet het, met de naam uit zijn eigen team; de medewerker mag er niet bij
  assert.ok((await o.zaakPost(baas)).some(x => /Nora Vermeer vraagt akkoord/.test(x)));
  assert.ok(!(await o.zaakPost(werker.werk)).some(x => /vraagt akkoord/.test(x)), 'niet voor de hele ploeg');
  assert.equal((await post('supplier/aankoop/overzicht', {}, werker.werk)).status, 403);
  const wacht = (await o.overzicht(baas)).wacht;
  assert.equal(wacht.length, 1); assert.equal(wacht[0].door, 'Nora Vermeer'); assert.equal(wacht[0].centen, 52000);
  // een ander bedrijf kan hier niets mee
  assert.equal((await besluit(id, true, hotel)).status, 404);
  // akkoord; nog eens is niets
  assert.equal((await besluit(id, true, baas)).body.ok, true);
  assert.equal((await besluit(id, true, baas)).body.herhaald, true);
  assert.equal((await besluit(id, false, baas)).status, 409);
  assert.equal((await o.zaakPost(hotel)).filter(x => /Nieuwe verblijfsaanvraag/.test(x)).length, 1);
  assert.ok((await o.lidPost(werker.token)).some(x => /^Goedgekeurd/.test(x)));
  const opBord = (await bord()).aanvragen[0];
  assert.equal(opBord.id, id); assert.ok(opBord.zakelijk.bedrijf);
  assert.ok(!JSON.stringify(opBord).includes('Beurs op Ibiza'), 'het hotel leest niet waarvoor het is');

  assert.equal((await post('supplier/verblijf/beslis', { id, actie: 'bevestig' }, hotel)).status, 200);
  const inn = await post('supplier/verblijf/checkin', { id }, hotel);
  assert.equal(inn.body.verblijf.openLast, 0, 'de logies komen niet op de kamer van de gast');
  const uit = await post('supplier/verblijf/checkout', { id }, hotel);
  assert.equal(uit.status, 200, JSON.stringify(uit.body));
  assert.ok(uit.body.factuur.nummer);
  assert.equal((await post('supplier/verblijf/checkout', { id }, hotel)).status, 409);

  // een factuur, op naam van het bedrijf, open, en het lid ziet hem niet bij zijn eigen facturen
  let fact = (await post('supplier/facturen/mijn', {}, baas)).body.gekocht;
  assert.equal(fact.length, 1); assert.equal(fact[0].totaal, 520); assert.equal(fact[0].stand.wat, 'open'); assert.equal(fact[0].classificatie, 'zakelijk');
  assert.equal((await post('facturen/mijn', {}, werker.token)).body.facturen.length, 0);
  let b = (await o.overzicht(baas)).besteld.find(x => x.id === id);
  assert.equal(b.factuur.nummer, uit.body.factuur.nummer); assert.equal(b.door, 'Nora Vermeer');
  assert.equal((await o.overzicht(baas)).totaal.centen, 52000);

  // het klopt niet: een vraag, en een creditnota voor een deel
  const zelf = { soort: 'verblijf', id };
  assert.equal((await post('supplier/aankoop/bezwaar', { ...zelf, reden: 'Er is een nacht te veel gerekend' }, baas)).status, 200);
  assert.equal((await post('supplier/aankoop/bezwaar', { ...zelf, reden: 'nog eens' }, baas)).body.herhaald, true);
  assert.equal((await o.zaakPost(hotel)).filter(x => /klopt niet volgens de klant/.test(x)).length, 1);
  assert.equal((await post('supplier/aankoop/credit', { ...zelf, rest: 52000, centen: 100, reden: 'Korting' }, baas)).status, 404, 'alleen de verkoper crediteert');
  const credit = () => post('supplier/aankoop/credit', { ...zelf, rest: 52000, centen: 20000, reden: 'Korting op de nacht' }, hotel);
  const c = await credit(); assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal((await credit()).body.herhaald, true);
  assert.equal((await post('supplier/aankoop/credit', { ...zelf, rest: 32000, centen: 99999, reden: 'Te veel' }, hotel)).status, 400);
  fact = (await post('supplier/facturen/mijn', {}, baas)).body.gekocht;
  assert.equal(fact.filter(f => f.documentSoort === 'creditnota').length, 1);
  b = (await o.overzicht(baas)).besteld.find(x => x.id === id);
  assert.equal(b.factuur.bezwaar.status, 'gecrediteerd'); assert.equal(b.factuur.stand.bedrag, 320);
  // voldaan melden is geen afboeken; afboeken doet het hotel, een keer
  assert.equal((await post('supplier/aankoop/voldaan', zelf, baas)).body.ok, true);
  assert.equal((await post('supplier/aankoop/voldaan', zelf, baas)).body.herhaald, true);
  assert.equal((await post('supplier/aankoop/afboeken', { ...zelf, wat: 'ontvangst' }, hotel)).body.centen, 32000);
  assert.equal((await post('supplier/aankoop/afboeken', { ...zelf, wat: 'ontvangst' }, hotel)).body.herhaald, true);
  // de rest crediteren na betaling: dan krijgt het bedrijf geld terug, en dat eindigt ook
  const rest = await post('supplier/aankoop/credit', { ...zelf, rest: 32000, reden: 'Alsnog alles terug' }, hotel);
  assert.equal(rest.body.terugCenten, 32000, JSON.stringify(rest.body));
  assert.equal((await post('supplier/aankoop/verkocht', {}, hotel)).body.verkocht[0].factuur.stand.wat, 'terug');
  assert.equal((await post('supplier/aankoop/afboeken', { ...zelf, wat: 'terugbetaling' }, hotel)).body.centen, 32000);
  assert.equal((await o.overzicht(baas)).besteld.find(x => x.id === id).factuur.stand.wat, 'verrekend');
});

test('niet goedgekeurd, zelf ingetrokken en door het hotel afgezegd: iedereen hoort het en er komt geen factuur', async () => {
  const facturen = async () => (await post('supplier/facturen/mijn', {}, baas)).body.stats.gekocht, stond = await facturen();
  let id = (await boek(werker, 5)).body.verblijf.id;
  assert.equal((await besluit(id, false, baas, 'Te duur')).status, 200);
  assert.equal((await mijn(werker, id)).status, 'geannuleerd');
  assert.ok((await o.lidPost(werker.token)).some(x => /Niet goedgekeurd.*Te duur/.test(x)));
  id = (await boek(werker, 6)).body.verblijf.id;
  assert.equal((await post('verblijf/annuleer', { id }, werker.token)).status, 200);
  assert.equal((await o.overzicht(baas)).wacht.length, 0);
  assert.equal((await besluit(id, true, baas)).status, 409);
  assert.ok(!(await o.zaakPost(hotel)).some(x => /Verblijf geannuleerd/.test(x)), 'het hotel kende deze aanvraag niet');
  id = (await boek(werker, 7)).body.verblijf.id;
  await besluit(id, true, baas);
  await post('supplier/verblijf/beslis', { id, actie: 'weiger' }, hotel);
  assert.ok((await o.zaakPost(baas)).some(x => /gaat niet door; de verkoper zegde af/.test(x)));
  // het bedrijf trekt een lopende boeking in
  id = (await boek(werker, 8)).body.verblijf.id;
  await besluit(id, true, baas);
  assert.equal((await post('supplier/aankoop/intrekken', { soort: 'verblijf', id, reden: 'De beurs gaat niet door' }, baas)).status, 200);
  assert.equal((await post('supplier/aankoop/intrekken', { soort: 'verblijf', id, reden: 'De beurs gaat niet door' }, baas)).body.herhaald, true);
  assert.equal((await mijn(werker, id)).status, 'geannuleerd');
  assert.ok((await o.lidPost(werker.token)).some(x => /ingetrokken: De beurs gaat niet door/.test(x)));
  assert.equal(await facturen(), stond);
});

test('het beleid is van het bedrijf: grens, kostenplaats en budget; niemand keurt zijn eigen aankoop goed', async () => {
  assert.equal((await post('supplier/aankoop/beleid', { akkoordVanaf: 0 }, werker.werk)).status, 403);
  assert.equal((await post('supplier/aankoop/beleid', { akkoordVanaf: 60000, kostenplaatsen: ['Verkoop'], kostenplaatsVerplicht: true }, baas)).status, 200);
  assert.equal((await post('supplier/aankoop/beleid', { akkoordVanaf: 60000 }, baas)).status, 200);
  assert.equal((await boek(werker, 10)).status, 400, 'zonder kostenplaats');
  assert.equal((await boek(werker, 10, { zakelijk: { org: 'MKKX', reden: 'Klantbezoek', kostenplaats: 'Bestaat niet' } })).status, 400);
  const z = { zakelijk: { org: 'MKKX', reden: 'Klantbezoek', kostenplaats: 'Verkoop' } };
  let r = await boek(werker, 10, z);
  assert.equal(r.body.verblijf.status, 'aangevraagd', 'onder de grens gaat hij meteen door');
  // boven de grens gaat ook een manager langs een ander
  r = await boek(collega, 11, { ...z, vertrek: dag(13) });
  assert.equal(r.body.verblijf.status, 'wacht-akkoord');
  assert.equal((await o.overzicht(collega.werk)).wacht[0].eigen, true);
  assert.equal((await besluit(r.body.verblijf.id, true, collega.werk)).status, 403);
  assert.equal((await besluit(r.body.verblijf.id, true, baas)).status, 200);
  const per = (await o.overzicht(baas)).perKostenplaats.find(k => k.naam === 'Verkoop');
  assert.equal(per.aantal, 2); assert.equal(per.centen, 52000 + 104000);
});

test('het bedrijf ziet nooit een prive boeking, en de medewerker zijn eigen aankopen wel', async () => {
  const prive = await boek(werker, 20, { zakelijk: undefined });
  assert.equal(prive.body.verblijf.status, 'aangevraagd'); assert.equal(prive.body.verblijf.zakelijk, undefined);
  const id = prive.body.verblijf.id, alles = JSON.stringify([await o.overzicht(baas), await o.zaakPost(baas)]);
  assert.ok(!alles.includes(id) && !alles.includes(prive.body.verblijf.ref) && !alles.includes(dag(20)));
  for (const pad of ['besluit', 'intrekken', 'bezwaar', 'voldaan']) assert.equal((await post('supplier/aankoop/' + pad, { soort: 'verblijf', id, akkoord: true, reden: 'nieuwsgierig' }, baas)).status, 404, pad);
  assert.ok(!alles.includes(prive.body.verblijf.codenaam), 'de codenaam van een medewerker komt niet bij zijn bedrijf');
  const eigen = (await post('aankoop/mijn', {}, werker.token)).body.aankopen;
  assert.ok(eigen.length >= 5 && !eigen.some(a => a.id === id));
  assert.equal((await post('aankoop/mijn', {}, collega.token)).body.aankopen.length, 1);
});

test('reageert niemand, dan vervalt de aanvraag en hoort iedereen het een keer', async () => {
  await post('supplier/aankoop/beleid', { akkoordVanaf: 100, kostenplaatsVerplicht: false }, baas);
  const id = (await boek(werker, 40)).body.verblijf.id;
  await o.herstart({ RTG_KLOK: new Date(Date.now() + 15 * 86400000).toISOString() });
  baas = await o.manager('MKKX');
  werker.token = await o.inlog(werker.mail);
  for (let i = 0; i < 40 && (await mijn(werker, id)).status === 'wacht-akkoord'; i++) await new Promise(r => setTimeout(r, 100));
  assert.equal((await mijn(werker, id)).status, 'geannuleerd');
  assert.equal((await o.lidPost(werker.token)).filter(x => /Er kwam geen akkoord/.test(x)).length, 1);
  assert.equal((await o.zaakPost(baas)).filter(x => /Niemand besliste op tijd/.test(x)).length, 1);
});

test('het hotel legt uit waarom de factuur klopt: een antwoord, een keer, en alleen door de verkoper', async () => {
  hotel = await o.manager('HOSHI');   // de klok staat sinds de vorige toets vijftien dagen verder
  const id = (await boek(werker, 15)).body.verblijf.id, zelf = { soort: 'verblijf', id };
  const antwoord = (tekst, wie) => post('supplier/aankoop/antwoord', { ...zelf, antwoord: tekst }, wie);
  assert.equal((await besluit(id, true, baas)).status, 200);
  assert.equal((await antwoord('Alles klopt', hotel)).status, 404, 'er is nog geen vraag');
  assert.equal((await post('supplier/verblijf/beslis', { id, actie: 'bevestig' }, hotel)).status, 200);
  assert.equal((await post('supplier/verblijf/checkin', { id }, hotel)).status, 200);
  assert.equal((await post('supplier/verblijf/checkout', { id }, hotel)).status, 200);
  assert.equal((await post('supplier/aankoop/bezwaar', { ...zelf, reden: 'Het ontbijt staat er dubbel op' }, baas)).status, 200);
  assert.equal((await antwoord('ok', hotel)).status, 400, 'een antwoord zonder inhoud');
  assert.equal((await antwoord('Wij vinden van niet', baas)).status, 404, 'het bedrijf antwoordt niet op zijn eigen vraag');
  assert.equal((await antwoord('Twee ontbijten, voor twee dagen', hotel)).body.ok, true);
  assert.equal((await antwoord('Iets anders', hotel)).body.herhaald, true);
  const rij = (await o.overzicht(baas)).besteld.find(x => x.id === id).factuur.bezwaar;
  assert.deepEqual([rij.status, rij.antwoord], ['uitgelegd', 'Twee ontbijten, voor twee dagen'], 'het tweede antwoord schrijft niets over');
  assert.equal((await o.zaakPost(baas)).filter(x => /Antwoord op uw vraag over factuur/.test(x)).length, 1);
});

test('commissie: de kamer telt na het uitchecken, zakelijk pas na betaling, en de gast ziet er niets van', async () => {
  await o.herstart({}); // de klok weer op vandaag
  const office = (await post('auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).body.token;
  const ronde = async () => { const r = await post('office/commercie/ronde', {}, office); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200)); };
  const rijen = async () => { await ronde(); return (await post('supplier/verkoopafspraak', {}, hotel)).body.maand.rijen; };
  for (const [code, pas] of [['HOSHI', 'gratis'], ['MKKX', 'business']]) assert.equal((await post('office/commercie/zaakabonnement/zet', { code, pas }, office)).status, 200);
  const versie = (await post('supplier/verkoopafspraak', {}, hotel)).body.versie;
  assert.equal((await post('supplier/verkoopafspraak/aanvaard', { versie, land: 'NL', akkoord: true }, hotel)).status, 200);
  assert.deepEqual(await rijen(), [], 'wat er eerder was, telt niet mee');

  const lid = await o.lid('Gast zonder werkgever');
  const verblijf = async (wie, meer) => {
    const r = await boek(wie, 0, { roomId: 'r1', ...meer }); assert.equal(r.status, 200, JSON.stringify(r.body));
    if (r.body.verblijf.status === 'wacht-akkoord') assert.equal((await besluit(r.body.verblijf.id, true, baas)).status, 200);
    const id = r.body.verblijf.id;
    for (const [pad, b] of [['beslis', { actie: 'bevestig' }], ['checkin', {}]]) assert.equal((await post('supplier/verblijf/' + pad, { id, ...b }, hotel)).status, 200, pad);
    return r.body.verblijf;
  };
  const prive = await verblijf(lid, { zakelijk: undefined });
  assert.deepEqual(await rijen(), []);
  // gratis is zonder kassa: de receptie zegt zelf dat de gast betaalde, en dat geeft een bon
  const vraag = await post('supplier/verblijf/checkout', { id: prive.id }, hotel);
  assert.deepEqual([vraag.status, vraag.body.code], [409, 'GAST_BETAALD']);
  assert.equal((await post('supplier/verblijf/checkout', { id: prive.id, betaald: true }, hotel)).status, 200);
  assert.equal((await post('supplier/verblijf/checkout', { id: prive.id, betaald: true }, hotel)).status, 409);
  const een = await rijen();
  assert.deepEqual(een.map(x => [x.ref, x.soort, x.koper, x.pct]), [[prive.ref, 'verblijf', 'betaald', 15]]);
  assert.equal(een[0].grondslagCenten, prive.totaal * 100 - Math.round(prive.totaal * 100 * 10 / 110), 'het hotel staat in Spanje: 10 procent over logies');
  assert.doesNotMatch(JSON.stringify(await mijn(lid, prive.id)), /ommissie|koperPas/);

  const zak = await verblijf(werker);
  assert.equal((await post('supplier/verblijf/checkout', { id: zak.id }, hotel)).status, 200);
  assert.equal((await rijen()).length, 1, 'de factuur staat nog open');
  assert.equal((await post('supplier/aankoop/afboeken', { soort: 'verblijf', id: zak.id, wat: 'ontvangst' }, hotel)).status, 200);
  const twee = (await rijen()).find(x => x.ref === zak.ref);
  assert.deepEqual([twee.soort, twee.koper, twee.pct], ['verblijf', 'betaald', 15]);
});
