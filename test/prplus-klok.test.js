/* DE KLOK VAN DE PR-KAMER (server/routes/supplier/prplus-klok.js) op de echte onderdelen:
   de collectietransactie, De Salon, de regel wie mag publiceren, de volgers en de meldingen.
   Alleen de zaken, de tijd en de opslag zijn van de toets.

   Wat hier bewezen wordt: op het moment van plaatsen wordt alles opnieuw gevraagd, een
   weigering is te lezen en wordt niet stil opgelost, en een post komt er een keer te staan.
   Over twee echte servers gaat test/prplus-klok.pg.test.js.
   Draai los: node --test test/prplus-klok.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const min = (n) => new Date(Date.now() + n * 60000).toISOString();
const plan = (tekst, extra) => ({ id: crypto.randomBytes(4).toString('hex'), soort: 'post', tekst, titel: null, geldigTot: null,
  photo: null, publiceerOp: min(-1), status: 'gepland', ...extra });
const zaakpost = (code, author, photo, extra) => ({ id: crypto.randomInt(1e6), partner: true, partnerCode: code, author, photo, comments: [], ...extra });
const BIO = 'Een huis aan zee met een open keuken.';

function wereld({ campagnes = {}, posts = [], zaken, salonMax } = {}) {
  const suppliers = zaken || [{ code: 'ZAAK', name: 'Onze Zaak', city: 'Ibiza', photos: ['/media/pagina.jpg', '/media/ander.jpg'],
    salon: { bio: BIO, volgers: ['user-1', 'user-2'] } }];
  const spoor = [], gewist = [], live = [], bel = [];
  const db = { writable: true, leider: true, data: { suppliers, posts, campagnes, notifications: {}, supplierNotifications: {}, meldingVoorkeur: {} } };
  const stuk = { nu: false };
  const save = () => { if (stuk.nu) throw new Error('opslag weg'); spoor.push('bewaard'); };
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'geheugen', db, save });
  const findSupplier = (code) => suppliers.find((s) => s.code === code) || null;
  const voor = process.env.SALON_MAX;
  if (salonMax) process.env.SALON_MAX = String(salonMax);
  const salon = require('../server/kern/salon')({ db, save, crypto, media: { isRef: (r) => /^\/media\//.test(r), verwijder: (r) => { gewist.push(r); spoor.push('gewist'); } } });
  if (voor === undefined) delete process.env.SALON_MAX; else process.env.SALON_MAX = voor;
  const { salonProfielCompleet } = require('../server/opzet/salonregel')({ db });
  const { notify } = require('../server/opzet/meldingen')({ DEMO: false, db, save, bewerkCollectie, crypto, webpush: null, sessions: {}, accounts: {}, eigenaar: {},
    bus: { publish: (kanaal, m) => { live.push(m); spoor.push('live'); } }, tokenHash: (x) => x });
  const notifySupplier = require('../server/opzet/leveranciersmeldingen')({ meldingen: () => db.data.supplierNotifications, save, crypto,
    rtgKlok: require('../server/lib/klok'), sseToSupplier: (code, wat, n, alleenVoor) => bel.push({ code, n, alleenVoor }), bewerkCollectie });
  const { salonNaarVolgers } = require('../server/kern/leverancier/zaak')({ db, save, notify, findSupplier, sseToCustomer() {} });
  const kern = { db, save, findSupplier, notify, notifySupplier, salonNaarVolgers, broadcastSync: () => spoor.push('sync'), sseToOffice() {},
    zaakFunctieAan: (s, wat) => !(s.uit || []).includes(wat),
    salonZaak: { salon, salonProfielCompleet, planning: require('../server/kern/salon/planning')({ db }),
      legGeplandVast: require('../server/kern/salon/gepland')({ db, bewerkCollectie }) } };
  const klok = require('../server/routes/supplier/prplus-klok')(kern);
  const van = (tekst, code = 'ZAAK') => db.data.campagnes[code].find((c) => c.tekst === tekst);
  const opSalon = (tekst) => db.data.posts.filter((p) => p.text === tekst);
  return { db, klok, van, opSalon, spoor, gewist, live, bel, stuk, zaak: suppliers[0], findSupplier };
}

test('waar "(verwijderd)" in de tekst of de titel staat gaat niet de deur uit, hoe die lege plek er ook kwam', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Dank, (verwijderd)'), plan('Taart', { soort: 'deal', titel: 'Van (verwijderd)', geldigTot: min(9000).slice(0, 10) }), plan('Vers brood')] } });
  assert.equal(await w.klok.publiceerRijp(['ZAAK']), 3);
  for (const tekst of ['Dank, (verwijderd)', 'Taart'])
    assert.deepEqual([w.van(tekst).status, w.van(tekst).reden], ['tegengehouden', 'er stond een naam in die er niet meer is; plan een nieuwe zonder die naam'], tekst);
  assert.deepEqual(w.db.data.posts.map((p) => p.text), ['Vers brood']);
  assert.equal(w.bel.length, 2, 'en de managers horen het');
  assert.equal(await w.klok.publiceerRijp(['ZAAK']), 0, 'hij probeert het niet elke minuut opnieuw');
});

test('een geplande post waarvan het beeld intussen weg is gaat niet de deur uit, ook niet zonder beeld', async () => {
  const brood = zaakpost('BAKKER', 'Bakker Zoet', '/media/brood.jpg');
  const w = wereld({ posts: [brood], campagnes: { ZAAK: [plan('Eigen beeld', { photo: '/media/pagina.jpg' }),
    plan('Geleend beeld', { photo: '/media/brood.jpg', photoVan: 'Bakker Zoet' }), plan('Zonder beeld'),
    plan('Later', { photo: '/media/ander.jpg', publiceerOp: min(90) })] } });
  w.db.data.posts = [];           // de bakker haalt zijn post weg
  w.zaak.photos.shift();          // en de zaak haar eigen foto

  assert.equal(await w.klok.publiceerRijp(['ZAAK']), 3);
  for (const tekst of ['Eigen beeld', 'Geleend beeld']) {
    assert.equal(w.van(tekst).status, 'tegengehouden', tekst); assert.match(w.van(tekst).reden, /het gekozen beeld staat er niet meer/);
  }
  assert.equal(w.van('Zonder beeld').status, 'geplaatst'); assert.equal(w.van('Later').status, 'gepland');
  assert.deepEqual(w.db.data.posts.map((p) => p.text), ['Zonder beeld']);
  assert.deepEqual(w.db.data.notifications['user-1'].map((n) => n.body), ['Zonder beeld'], 'volgers horen niets over wat er niet is');
  /* De leiding hoort het meteen, een keer per post, met de reden; de rest van het team niet. */
  const bel = w.db.data.supplierNotifications.ZAAK;
  assert.deepEqual(bel.map((n) => n.body).sort(), ['Eigen beeld', 'Geleend beeld'].map((t) => '"' + t + '": het gekozen beeld staat er niet meer, of mag niet meer gebruikt worden.'));
  assert.ok(bel.every((n) => n.alleenVoor && n.alleenVoor.staffId === null), 'alleen de managers');
  assert.deepEqual(w.bel.map((b) => [b.code, b.alleenVoor.staffId, 'alleenVoor' in b.n]), [['ZAAK', null, false], ['ZAAK', null, false]], 'ook op een open scherm');
  assert.equal(await w.klok.publiceerRijp(['ZAAK']), 0, 'en hij probeert het niet elke minuut opnieuw');
  assert.equal(w.db.data.supplierNotifications.ZAAK.length, 2, 'en meldt het niet nog eens');

  /* Staat het beeld er nog, dan gaat hij wel, en geleend beeld houdt zijn maker. */
  w.db.data.posts.push(zaakpost('BAKKER', 'Bakker Zoet', '/media/brood.jpg'));
  w.db.data.campagnes.ZAAK = [plan('Nu wel', { photo: '/media/brood.jpg', photoVan: 'Bakker Zoet' })];
  await w.klok.publiceerRijp(['ZAAK']);
  assert.deepEqual([w.db.data.posts[0].text, w.db.data.posts[0].photo, w.db.data.posts[0].photoVan], ['Nu wel', '/media/brood.jpg', 'Bakker Zoet']);
});

/* DE REGEL VAN HET MOMENT ZELF. Voor 22 december 2026 plaatste de klok ook voor een zaak die
   RTG had geschorst, en voor een zaak die haar Salon-marketing had uitgezet. */
for (const [wat, zet, reden] of [
  ['geschorst', (z) => { z.partnerStatus = 'geschorst'; }, /door RTG stilgezet/],
  ['beëindigd', (z) => { z.partnerStatus = 'beeindigd'; }, /door RTG stilgezet/],
  ['de Salon uit in de boardroom', (z) => { z.uit = ['salon']; }, /Salon-marketing staat uit/],
  ['een leeg profiel', (z) => { z.salon.bio = ''; }, /Vul eerst uw Salon-profiel in/]
]) test('een geplande post van een zaak met ' + wat + ' blijft staan, met de reden', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Morgen vers brood')] } });
  zet(w.zaak);
  await w.klok.publiceerRijp(['ZAAK']);
  assert.equal(w.van('Morgen vers brood').status, 'tegengehouden');
  assert.match(w.van('Morgen vers brood').reden, reden);
  assert.deepEqual([w.db.data.posts, w.db.data.notifications], [[], {}], 'niets op De Salon en niets bij de volgers');
  assert.match(w.db.data.supplierNotifications.ZAAK[0].body, reden);
  assert.doesNotMatch(w.db.data.supplierNotifications.ZAAK[0].body, /\.\./, 'een punt, ook als de reden er zelf een had');
  /* Mag het later weer, dan komt een oude post niet alsnog vanzelf: de manager beslist. */
  Object.assign(w.zaak, { partnerStatus: 'actief', uit: [], salon: { ...w.zaak.salon, bio: BIO } });
  assert.equal(await w.klok.publiceerRijp(['ZAAK']), 0);
  assert.equal(w.van('Morgen vers brood').status, 'tegengehouden');
});

test('de foto is die van het inplannen, ook als de zaak er daarna een weghaalt', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Nieuw plan', { photo: '/media/ander.jpg' }), plan('Oud plan zonder foto', { photoIndex: 1 }), plan('Oud plan', { photoIndex: 0 })] } });
  w.zaak.photos.shift();
  await w.klok.publiceerRijp(['ZAAK']);
  assert.equal(w.opSalon('Nieuw plan')[0].photo, '/media/ander.jpg');
  assert.equal(w.van('Oud plan zonder foto').status, 'tegengehouden', 'op die plek staat niets meer: niet stil zonder beeld');
  assert.equal(w.opSalon('Oud plan')[0].photo, '/media/ander.jpg', 'een oud plan kent alleen de plek');
});

test('een eigen paginafoto telt ook als hij niet in de mediastore staat, en een verzonnen pad nooit', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Eigen', { photo: 'https://elders.example/y.jpg' }), plan('Verzonnen', { photo: '/media/van-een-lid.jpg' })] } });
  w.zaak.photos = ['https://elders.example/y.jpg'];
  await w.klok.publiceerRijp(['ZAAK']);
  assert.equal(w.opSalon('Eigen')[0].photo, 'https://elders.example/y.jpg');
  assert.equal(w.van('Verzonnen').status, 'tegengehouden');
});

test('een beeld van een andere zaak krijgt altijd haar naam, ook als het plan die niet droeg', async () => {
  const w = wereld({ posts: [zaakpost('BAKKER', 'Bakker Zoet', '/media/brood.jpg')], campagnes: { ZAAK: [plan('Geleend', { photo: '/media/brood.jpg' })] } });
  await w.klok.publiceerRijp(['ZAAK']);
  assert.equal(w.opSalon('Geleend')[0].photoVan, 'Bakker Zoet');
});

test('een geplande aanbieding is op De Salon ook echt een aanbieding', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Bij elk diner', { soort: 'deal', titel: 'Amuse van het huis', geldigTot: '2027-01-31', photo: '/media/weg.jpg' })] } });
  await w.klok.publiceerRijp(['ZAAK']);
  const p = w.opSalon('Bij elk diner')[0];
  assert.deepEqual([p.momentType, p.publiek, p.photo], ['offer', 'iedereen', null]);
  assert.deepEqual(p.deal, { titel: 'Amuse van het huis', geldigTot: '2027-01-31', claims: [] });
  assert.deepEqual(p.offer, { titel: 'Amuse van het huis', geldigTot: '2027-01-31', capaciteit: null, actie: 'Bekijk aanbod' });
  assert.deepEqual(w.db.data.notifications['user-1'].map((n) => n.body), ['Amuse van het huis']);
});

test('twee zaken op hetzelfde moment: elk een eigen post met een eigen nummer', async () => {
  const zaken = ['EEN', 'TWEE', 'DRIE'].map((code) => ({ code, name: 'Zaak ' + code, city: undefined, photos: ['/media/' + code + '.jpg'], salon: { bio: BIO, volgers: ['user-1'] } }));
  const w = wereld({ zaken, campagnes: Object.fromEntries(zaken.map((z) => [z.code, [plan('Van ' + z.code)]])) });
  assert.equal(await w.klok.publiceerRijp(['EEN', 'TWEE', 'DRIE']), 3);
  assert.equal(new Set(w.db.data.posts.map((p) => p.id)).size, 3, 'op dit nummer hangen de reacties');
  for (const z of zaken) assert.equal(w.db.data.campagnes[z.code][0].postId, w.opSalon('Van ' + z.code)[0].id);
  assert.equal(w.db.data.notifications['user-1'].length, 3);
});

test('EEN keer bewaren voor alle posts, dan pas de meldingen, en pas daarna de schermen', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Een'), plan('Twee')] } });
  await w.klok.publiceerRijp(['ZAAK']);
  assert.deepEqual(w.spoor, ['bewaard', 'sync', 'bewaard', 'live', 'live', 'live', 'live']);
  assert.deepEqual(w.live.map((m) => m.match).sort(), ['user-1', 'user-1', 'user-2', 'user-2']);
});

test('wie meldingen van De Salon uitzette krijgt er geen, de andere volger wel', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Een')] } });
  w.db.data.meldingVoorkeur['user-1'] = { salon: false };
  await w.klok.publiceerRijp(['ZAAK']);
  assert.deepEqual(Object.keys(w.db.data.notifications), ['user-2']);
});

/* De transactie weigert `undefined`; het geheugen van een proefopslag kan dat bevatten. */
test('een oude post met een leeg veld houdt de planning niet tegen', async () => {
  const w = wereld({ posts: [zaakpost('BAKKER', 'Bakker Zoet', null, { text: 'Oud', place: undefined })], campagnes: { ZAAK: [plan('Nieuw', { photoVan: undefined })] } });
  assert.equal(await w.klok.publiceerRijp(['ZAAK']), 1);
  assert.deepEqual(w.db.data.posts.map((p) => p.text), ['Nieuw', 'Oud']);
});

test('een campagne die niet te lezen is houdt de andere niet op', async () => {
  const w = wereld({ zaken: [{ code: 'KAPOT', name: 'Kapot', salon: null }, { code: 'ZAAK', name: 'Onze Zaak', photos: ['/media/pagina.jpg'], salon: { bio: BIO } }],
    campagnes: { KAPOT: [plan('Kapot')], ZAAK: [plan('Goed')], VAAG: 'geen lijst' } });
  Object.defineProperty(w.findSupplier('KAPOT'), 'partnerStatus', { get() { throw new Error('stuk'); } });
  assert.equal(await w.klok.publiceerRijp(['KAPOT', 'ZAAK', 'ONBEKEND']), 2);
  assert.equal(w.van('Kapot', 'KAPOT').status, 'tegengehouden');
  assert.match(w.van('Kapot', 'KAPOT').reden, /niet te plaatsen/);
  assert.equal(w.van('Goed').status, 'geplaatst');
});

test('valt een oude post uit het venster, dan gaat zijn bestand weg, en pas als de rest vaststaat', async () => {
  const w = wereld({ salonMax: 2, posts: [zaakpost('BAKKER', 'Bakker Zoet', '/media/blijft.jpg'), zaakpost('BAKKER', 'Bakker Zoet', '/media/oud.jpg'),
    zaakpost('BAKKER', 'Bakker Zoet', '/media/pagina.jpg')], campagnes: { ZAAK: [plan('Nieuw')] } });
  await w.klok.publiceerRijp(['ZAAK']);
  assert.deepEqual(w.db.data.posts.map((p) => p.photo), [null, '/media/blijft.jpg']);
  assert.deepEqual(w.gewist, ['/media/oud.jpg'], 'de paginafoto van de zaak hangt nog ergens en blijft');
  assert.ok(w.spoor.indexOf('bewaard') < w.spoor.indexOf('gewist'));
});

test('valt de opslag weg, dan staat er niets half en doet de volgende ronde het alsnog, een keer', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Een')] } });
  w.stuk.nu = true;
  await w.klok.ronde();
  assert.deepEqual([w.db.data.posts, w.van('Een').status, w.db.data.notifications], [[], 'gepland', {}]);
  w.stuk.nu = false;
  await Promise.all([w.klok.ronde(), w.klok.ronde(), w.klok.ronde()]);
  assert.equal(w.opSalon('Een').length, 1);
  assert.equal(w.db.data.notifications['user-1'].length, 1);
});

test('een server die niet leidt plaatst niets in zijn ronde', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Een')] } });
  w.db.leider = false;
  await w.klok.ronde();
  assert.deepEqual([w.db.data.posts, w.van('Een').status], [[], 'gepland']);
  w.db.leider = true;
  await w.klok.ronde();
  assert.equal(w.opSalon('Een').length, 1);
});

/* TE LAAT IS NIET HETZELFDE BERICHT. "Vanavond livemuziek" van drie dagen terug zegt iets dat
   niet klopt. Zo'n post kan alleen blijven liggen als de server stilstond of niet mocht
   plaatsen; de eerste ronde daarna is dus precies waar het misging. */
test('een post die meer dan zes uur te laat aan de beurt komt gaat niet meer weg; minder laat wel', async () => {
  const oud = plan('Van voor deze regel', { publiceerOp: min(-5 * 1440), photoIndex: 0, door: 'Mateo' });
  const w = wereld({ campagnes: { ZAAK: [oud, plan('Vanavond livemuziek', { publiceerOp: min(-361) }), plan('Vandaag open', { publiceerOp: min(-359) }), plan('Nu', { publiceerOp: min(0) })] } });
  await w.klok.ronde();
  for (const tekst of ['Van voor deze regel', 'Vanavond livemuziek']) {
    assert.equal(w.van(tekst).status, 'tegengehouden', tekst);
    assert.equal(w.van(tekst).reden, 'het gekozen moment was al meer dan zes uur voorbij; kies een nieuw moment als de post nog klopt');
  }
  assert.deepEqual([w.van('Vandaag open').status, w.van('Nu').status], ['geplaatst', 'geplaatst']);
  assert.deepEqual(w.db.data.posts.map((p) => p.text).sort(), ['Nu', 'Vandaag open']);
  assert.deepEqual(w.db.data.notifications['user-1'].map((n) => n.body).sort(), ['Nu', 'Vandaag open'], 'volgers horen niets over wat er niet is');
  const bel = w.db.data.supplierNotifications.ZAAK;
  assert.deepEqual(bel.map((n) => n.body.slice(0, 22)).sort(), ['"Van voor deze regel":', '"Vanavond livemuziek":'], 'de leiding hoort het, een keer per post');
  await w.klok.ronde();
  assert.equal(w.db.data.supplierNotifications.ZAAK.length, 2);
});

test('mag de zaak niet publiceren, dan staat die reden er, ook bij een post die te laat is', async () => {
  const w = wereld({ campagnes: { ZAAK: [plan('Oud en uit', { publiceerOp: min(-1440) }), plan('Dank, (verwijderd)', { publiceerOp: min(-1440) })] } });
  await w.klok.publiceerRijp(['ZAAK']);
  assert.match(w.van('Dank, (verwijderd)').reden, /er stond een naam in/, 'opnieuw met dezelfde tekst helpt daar niet');
  Object.assign(w.van('Oud en uit'), { status: 'gepland' });
  w.zaak.uit = ['salon'];
  await w.klok.publiceerRijp(['ZAAK']);
  assert.match(w.van('Oud en uit').reden, /Salon-marketing staat uit/);
});
