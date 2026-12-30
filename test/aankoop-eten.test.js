/* RTG Eten op rekening van een bedrijf, van aanvraag tot creditnota, door de echte routes.
   Werkgever: MKKX, een vervoerder die hier KLANT is. Restaurant: KIKUNOI.
   Draai los: node --test test/aankoop-eten.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const opzet = require('./aankoop-helper');

let o, post, baas, zaak, werker, item, teller = 0;
const Z = { org: 'MKKX', reden: 'Teamlunch met klanten' };
const bestel = (wie, meer = {}) => post(meer.kanaal === 'afhaal' ? 'gast/afhaal/bestel' : 'gast/bezorg/bestel', { zaak: 'KIKUNOI', postcode: '1011AB', adres: 'Damstraat 1',
  idem: 'az-' + (++teller), items: [{ itemId: item.id, aantal: 3 }], ...meer }, wie.token);
const mijn = async (wie, id) => (await post('gast/bezorg/mijn', {}, wie.token)).body.bestellingen.find(b => b.rekeningId === id);
const order = async id => (await post('supplier/eten/werkblad', { rol: 'management' }, zaak)).body.orders.find(x => x.rekeningId === id);
const stand = (id, status) => post('supplier/eten/status', { rekeningId: id, status }, zaak);
const besluit = (id, akkoord, meer) => post('supplier/aankoop/besluit', { soort: 'eten', id, akkoord, ...meer }, baas);
const goed = r => { assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300)); return r.body; };
const geplaatst = async (meer) => goed(await bestel(werker, { zakelijk: Z, ...meer })).rekening.rekeningId;

test.before(async () => {
  o = await opzet({ naam: 'aankoop-eten' }); post = o.post;
  baas = await o.manager('MKKX'); zaak = await o.manager('KIKUNOI');
  goed(await post('supplier/horeca/bezorg/zone', { open: true, zones: [{ id: 'z1', naam: 'Centrum', postcodes: ['1011'], kosten: 3.5, minimum: 1, gratisVanaf: 4000, minuten: 30 }] }, zaak));
  werker = await o.inDienst(await o.lid('Nora Vermeer'), 'MKKX', 'Ibiza Executive Cars', baas);
  await o.opRekening(werker, 'MKKX', 'KIKUNOI', zaak);
  const kaart = (await post('gast/bezorg/kaart', { zaak: 'KIKUNOI' }, werker.token)).body.kaart;
  item = kaart.filter(k => !k.alcohol && !k.uitverkocht && k.centen > 0).sort((a, b) => a.centen - b.centen)[0];
});
test.after(() => o.dicht());

test('heen en terug: akkoord, koken, bezorgen, factuur, klacht en creditnota', async () => {
  const idem = 'dubbel-1', id = await geplaatst({ idem, fooiCenten: 500 }), centen = 3 * item.centen + 350;
  assert.equal(goed(await bestel(werker, { zakelijk: Z, idem })).rekening.rekeningId, id, 'dezelfde knop nog eens is dezelfde bestelling');
  const b = await mijn(werker, id);
  assert.equal(b.order.fase, 'wacht-akkoord'); assert.equal(b.order.zakelijk.bedrijf, 'Ibiza Executive Cars');
  assert.equal(b.order.prijs.totaal, centen, 'geen fooi op kosten van het bedrijf');

  // tot het akkoord weet de zaak van niets
  assert.equal(await order(id), undefined);
  assert.equal((await stand(id, 'geaccepteerd')).status, 404);
  assert.ok(!(await o.zaakPost(zaak)).some(t => /nieuwe bestelling/.test(t)));
  const wacht = (await o.overzicht(baas)).wacht;
  assert.equal(wacht.length, 1); assert.equal(wacht[0].centen, centen); assert.equal(wacht[0].door, 'Nora Vermeer');

  goed(await besluit(id, true)); assert.equal(goed(await besluit(id, true)).herhaald, true);
  assert.ok((await o.lidPost(werker.token)).some(t => /^Goedgekeurd/.test(t)));
  assert.equal((await o.zaakPost(zaak)).filter(t => /nieuwe bestelling.*Op factuur naar Ibiza Executive Cars/.test(t)).length, 1);
  assert.equal((await order(id)).zakelijk.bedrijf, 'Ibiza Executive Cars');

  // niet ook nog aan de kassa of online
  assert.equal((await post('supplier/horeca/betaal', { rekeningId: id, wijze: 'pin' }, zaak)).status, 409);
  assert.equal((await post('gast/bezorg/betaling/start', { zaak: 'KIKUNOI', rekeningId: id, idem: 'x', aanbieder: 'magnaat-test' }, werker.token)).status, 409);

  for (const s of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg']) goed(await stand(id, s));
  assert.equal((await o.overzicht(baas)).besteld[0].factuur, null, 'nog geen factuur voor het eten er is');
  const [een, twee] = await Promise.all([stand(id, 'geleverd'), stand(id, 'geleverd')]);
  assert.ok([een, twee].some(r => r.status === 200));
  const r = (await o.overzicht(baas)).besteld.find(x => x.id === id);
  assert.equal(Math.round(r.factuur.totaal * 100), centen); assert.equal(r.factuur.stand.wat, 'open');
  assert.equal((await post('supplier/aankoop/verkocht', {}, zaak)).body.verkocht.filter(x => x.id === id).length, 1);
  assert.equal((await post('supplier/facturen/mijn', {}, baas)).body.gekocht.length, 1, 'een factuur, ook na een dubbele tik');
  assert.equal((await mijn(werker, id)).order.fase, 'geleverd');
  assert.equal((await mijn(werker, id)).order.prijs.openstaand, 0);

  // een klacht: geld terug kan alleen met een creditnota op die factuur
  goed(await post('gast/eten/probleem', { zaak: 'KIKUNOI', rekeningId: id, tekst: 'Er ontbrak een gerecht' }, werker.token));
  const klacht = () => post('supplier/eten/klacht', { rekeningId: id, uitkomst: 'teruggave', antwoord: 'U krijgt een creditnota.' }, zaak);
  assert.equal((await klacht()).body.code, 'geen-creditnota');
  const rest = (await post('supplier/aankoop/verkocht', {}, zaak)).body.verkocht[0].restCenten;
  const credit = () => post('supplier/aankoop/credit', { soort: 'eten', id, rest, centen: item.centen, reden: 'Een gerecht ontbrak' }, zaak);
  goed(await credit()); assert.equal(goed(await credit()).herhaald, true);
  goed(await klacht());
  const na = (await o.overzicht(baas)).besteld[0];
  assert.equal(na.factuur.creditnotas.length, 1); assert.equal(Math.round(na.factuur.stand.bedrag * 100), centen - item.centen);
  assert.equal((await mijn(werker, id)).order.prijs.openstaand, 0, 'de medewerker heeft niets open staan');
});

test('prive en zakelijk staan nooit op een bon, en het bedrijf ziet prive niet', async () => {
  const prive = goed(await bestel(werker)).rekening.rekeningId, zak = await geplaatst(), nogPrive = goed(await bestel(werker)).rekening.rekeningId;
  assert.notEqual(prive, zak); assert.equal(nogPrive, prive, 'een prive aanvulling gaat naar de prive bestelling');
  const alles = JSON.stringify(await o.overzicht(baas));
  assert.ok(alles.includes(zak) && !alles.includes(prive));
  assert.ok(!alles.includes('user-'), 'geen lidsleutel');
  goed(await post('gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: zak }, werker.token));
  goed(await post('gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: prive }, werker.token));
  assert.ok(!(await o.zaakPost(zaak)).some(t => t.includes(zak)));
});

test('geweigerd: de medewerker leest waarom en de zaak hoort niets', async () => {
  const voor = (await o.zaakPost(zaak)).length, id = await geplaatst();
  goed(await besluit(id, false, { toelichting: 'Liever in de kantine' }));
  assert.equal((await mijn(werker, id)).order.fase, 'geannuleerd');
  assert.ok((await o.lidPost(werker.token)).some(t => /Niet goedgekeurd.*Liever in de kantine/.test(t)));
  assert.equal((await o.zaakPost(zaak)).length, voor); assert.equal(await order(id), undefined);
  assert.equal((await besluit(id, true)).status, 409);
});

test('de medewerker annuleert, het bedrijf trekt in, de zaak weigert: ieder hoort het, geen factuur', async () => {
  const facturen = async () => (await post('supplier/facturen/mijn', {}, baas)).body.gekocht.length, n = await facturen();
  const a = await geplaatst(); goed(await besluit(a, true));
  goed(await post('gast/eten/annuleer', { zaak: 'KIKUNOI', rekeningId: a }, werker.token));
  assert.ok((await o.zaakPost(baas)).some(t => /van Nora Vermeer is geannuleerd/.test(t)));
  const b = await geplaatst(); goed(await besluit(b, true));
  assert.equal((await o.overzicht(baas)).besteld.find(x => x.id === b).intrekken, true);
  goed(await post('supplier/aankoop/intrekken', { soort: 'eten', id: b, reden: 'De bijeenkomst gaat niet door' }, baas));
  assert.equal((await mijn(werker, b)).order.fase, 'geannuleerd');
  assert.ok((await o.zaakPost(zaak)).some(t => /heeft een bestelling ingetrokken/.test(t)));
  const c = await geplaatst(); goed(await besluit(c, true));
  goed(await post('supplier/eten/weiger', { rekeningId: c, reden: 'Te druk' }, zaak));
  assert.ok((await o.zaakPost(baas)).some(t => /de verkoper zegde af/.test(t)));
  const d = await geplaatst(); goed(await besluit(d, true));
  for (const s of ['geaccepteerd', 'in-bereiding']) goed(await stand(d, s));
  assert.equal((await post('supplier/aankoop/intrekken', { soort: 'eten', id: d, reden: 'Toch niet' }, baas)).status, 409, 'de keuken is bezig');
  assert.equal(await facturen(), n);
});

test('ophalen onder het bedrag: geen akkoord nodig, factuur bij het meegeven', async () => {
  goed(await post('supplier/aankoop/beleid', { akkoordVanaf: 100000, kostenplaatsen: ['Sales'], kostenplaatsVerplicht: true }, baas));
  assert.equal((await bestel(werker, { kanaal: 'afhaal', zakelijk: Z })).status, 400, 'de kostenplaats is verplicht');
  const id = goed(await bestel(werker, { kanaal: 'afhaal', zakelijk: { ...Z, kostenplaats: 'Sales' } })).rekening.rekeningId;
  assert.equal((await order(id)).fase, 'ontvangen');
  for (const s of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen']) goed(await stand(id, s));
  const r = (await o.overzicht(baas)).besteld.find(x => x.id === id);
  assert.ok(r.factuur.nummer); assert.equal(r.kostenplaats, 'Sales');
  goed(await post('supplier/aankoop/afboeken', { soort: 'eten', id, wat: 'ontvangst' }, zaak));
  assert.equal((await o.overzicht(baas)).besteld.find(x => x.id === id).factuur.stand.wat, 'betaald');
  goed(await post('supplier/aankoop/beleid', { kostenplaatsen: [], kostenplaatsVerplicht: false }, baas));
});

test('download en verwijder: het lid krijgt zijn aankopen mee, en daarna staat hij niet meer bij het bedrijf', async () => {
  const weg = await o.inDienst(await o.lid('Vera Vertrek'), 'MKKX', 'Ibiza Executive Cars', baas);
  const zak = { org: 'MKKX', reden: 'Afscheidslunch Vera' }, id = goed(await bestel(weg, { zakelijk: zak })).rekening.rekeningId;
  await o.opRekening(weg, 'MKKX', 'HOSHI', await o.manager('HOSHI'));
  const kamer = goed(await post('verblijf', { supplierCode: 'HOSHI', roomId: 'r2', aankomst: '2027-09-01', vertrek: '2027-09-02', personen: 1, zakelijk: zak }, weg.token)).verblijf.id;
  const mee = goed(await post('privacy/export', {}, weg.token)).zakelijkeAankopen;
  assert.deepEqual(mee.map(a => a.id).sort(), [id, kamer].sort());
  goed(await post('privacy/delete', {}, weg.token));
  const beeld = await o.overzicht(baas), alles = JSON.stringify(beeld);
  assert.doesNotMatch(alles, /Afscheidslunch/);
  for (const x of [id, kamer]) assert.notEqual((beeld.wacht.concat(beeld.besteld).find(r => r.id === x) || {}).door, 'Vera Vertrek');
});

test('niemand beslist: na een paar uur vervalt de aanvraag, een keer gemeld', async () => {
  goed(await post('supplier/aankoop/beleid', { akkoordVanaf: 1 }, baas));
  const id = await geplaatst();
  await o.herstart({ RTG_KLOK: new Date(Date.now() + 4 * 3600000).toISOString() });
  baas = await o.manager('MKKX'); zaak = await o.manager('KIKUNOI'); werker.token = await o.inlog(werker.mail);
  assert.equal((await besluit(id, true)).status, 409);
  const { wacht } = await o.overzicht(baas);
  assert.equal(wacht.filter(x => x.id === id).length, 0);
  assert.equal((await mijn(werker, id)).order.fase, 'geannuleerd');
  await o.overzicht(baas);
  assert.equal((await o.lidPost(werker.token)).filter(t => /Er kwam geen akkoord voor/.test(t)).length, 1);
});
