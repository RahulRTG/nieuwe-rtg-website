/* WELK BEELD MAG EEN ZAAK BIJ EEN SALON-POST ZETTEN (server/kern/marketing/
   beeld.js en de balie), zonder server. Een foto in een Salon-post van een zaak
   is voor iedereen leesbaar; wat de server hier doorlaat, wordt dus openbaar.
   Draai los: node --test test/marketing-beeld.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const beeldMaker = require('../server/kern/marketing/beeld');
const balieMaker = require('../server/kern/marketing/balie');

const zaakpost = (code, author, photo, extra) => ({ partner: true, partnerCode: code, author, photo, ...extra });
const POSTS = () => [
  zaakpost('BAKKER', 'Bakker Zoet', '/media/brood.jpg'),
  { featured: true, promoMag: true, publiek: 'iedereen', author: 'Rode Vos', photo: '/media/lid-uitgelicht.jpg' },
  { publiek: 'vrienden', author: 'Rode Vos', photo: '/media/lid-prive.jpg' },
  zaakpost('BAKKER', 'Bakker Zoet', '/media/alleen-volgers.jpg', { publiek: 'volgers' }),
  zaakpost('BAKKER', 'Bakker Zoet', '/media/verborgen.jpg', { verborgen: true }),
  zaakpost('BAKKER', 'Bakker Zoet', 'https://elders.example/x.jpg'),
  zaakpost('ZAAK', 'Onze Zaak', '/media/eigen-post.jpg'),
  zaakpost('ZAAK', 'Onze Zaak', '/media/geleend.jpg', { photoVan: 'Bloemist Vlier' })
];
const maak = (fotos = ['/media/pagina.jpg', 'https://elders.example/y.jpg'], posts = POSTS()) =>
  beeldMaker({ fotos: (code) => (code === 'ZAAK' ? fotos : []), posts: () => posts });

test('de keuzelijst: eigen beeld, beeld van andere zaken met hun naam, en het campagnebeeld', () => {
  const r = maak().keuze('ZAAK');
  const van = (bron) => r.beelden.filter((b) => b.bron === bron);
  assert.deepEqual(van('eigen'), [
    { src: '/media/pagina.jpg', naam: null, bron: 'eigen' },
    { src: '/media/eigen-post.jpg', naam: null, bron: 'eigen' }], 'eigen beeld draagt geen vermelding');
  assert.deepEqual(van('salon'), [
    { src: '/media/brood.jpg', naam: 'Bakker Zoet', bron: 'salon' },
    { src: '/media/geleend.jpg', naam: 'Bloemist Vlier', bron: 'salon' }], 'geleend beeld houdt de naam van de maker');
  assert.ok(van('campagne').length && van('campagne').every((b) => b.naam === null && b.src.startsWith('/campagne/')));
  assert.equal(r.beelden.length, van('eigen').length + van('salon').length + van('campagne').length, 'en verder niets');
});

test('geen foto van een lid, ook niet als RTG hem uitlichtte en het lid daar ja op zei', () => {
  const b = maak();
  assert.doesNotMatch(JSON.stringify(b.keuze('ZAAK')), /lid-|Rode Vos/);
  for (const src of ['/media/lid-uitgelicht.jpg', '/media/lid-prive.jpg']) assert.equal(b.kies('ZAAK', src), null, src);
});

test('een foto uit een post van een lid blijft van dat lid, ook als een zaak hem eerder al plaatste', () => {
  const posts = [zaakpost('BAKKER', 'Bakker Zoet', '/media/lid-prive.jpg'), zaakpost('BAKKER', 'Bakker Zoet', '/media/lid-tweede.jpg'),
    { publiek: 'vrienden', author: 'Rode Vos', photo: '/media/lid-prive.jpg', media: [{ src: '/media/lid-prive.jpg' }, { src: '/media/lid-tweede.jpg' }, null] }];
  const b = maak([], posts);
  for (const code of ['ZAAK', 'BAKKER']) for (const src of ['/media/lid-prive.jpg', '/media/lid-tweede.jpg']) assert.equal(b.kies(code, src), null, code + src);
});

test('kiezen: de naam komt van de bron, en wat niet op de lijst staat bestaat niet', () => {
  const b = maak();
  assert.deepEqual(b.kies('ZAAK', '/media/brood.jpg'), { src: '/media/brood.jpg', naam: 'Bakker Zoet' });
  assert.deepEqual(b.kies('ZAAK', '/media/pagina.jpg'), { src: '/media/pagina.jpg', naam: null });
  assert.equal(b.kies('BAKKER', '/media/pagina.jpg'), null, 'de paginafoto van een ander is niet te kiezen');
  assert.deepEqual(b.kies('BAKKER', '/media/eigen-post.jpg'), { src: '/media/eigen-post.jpg', naam: 'Onze Zaak' });
  for (const src of ['/media/alleen-volgers.jpg', '/media/verborgen.jpg', 'https://elders.example/x.jpg', 'https://elders.example/y.jpg',
    '/campagne/bestaat-niet.jpg', '/media/../server.js', '', null, undefined, { toString: () => '/media/brood.jpg' }.src]) {
    assert.equal(b.kies('ZAAK', src), null, String(src));
  }
});

test('wat op de lijst staat is ook te kiezen, en wie veel foto\'s heeft houdt ruimte voor de rest', () => {
  const veel = Array.from({ length: 30 }, (_, i) => zaakpost('BAKKER', 'Bakker Zoet', '/media/b' + i + '.jpg'));
  const b = maak(Array.from({ length: 20 }, (_, i) => '/media/p' + i + '.jpg'), veel);
  const r = b.keuze('ZAAK');
  assert.equal(r.beelden.filter((x) => x.bron === 'eigen').length, 12);
  assert.equal(r.beelden.filter((x) => x.bron === 'salon').length, 24);
  for (const x of r.beelden) assert.deepEqual(b.kies('ZAAK', x.src), { src: x.src, naam: x.naam });
  assert.ok(b.kies('ZAAK', '/media/p19.jpg'), 'de lijst is kort, het recht niet');
});

/* De balie met een uitgang die beeld aanneemt, en een die dat niet doet. */
function balie(b) {
  const geplaatst = [];
  const salon = (code, v) => { geplaatst.push({ tekst: v.concept, beeld: v.beeld || null }); return { ok: true, uitkomst: 'geplaatst' }; };
  salon.beeld = b.kies;
  const website = (code, v) => { geplaatst.push({ tekst: v.concept, beeld: v.beeld || null }); return { ok: true, uitkomst: 'geplaatst' }; };
  const db = { data: {} };
  const x = balieMaker({ db, save() {}, dossier: { huidig: () => ({ versie: 1, uitgangen: ['salon', 'website'], voice: {} }) }, uitgangen: { salon, website } });
  const leg = (uitgang = 'salon') => x.voorstel('ZAAK', { soort: uitgang === 'salon' ? 'post' : 'pagina', uitgang, concept: 'Vers brood op zaterdag.' }, 'Baas').voorstel.id;
  const staat = (id) => x.lijst('ZAAK').voorstellen.find((v) => v.id === id);
  return { x, leg, staat, geplaatst };
}

test('goedkeuren met beeld dat niet mag: niets geplaatst, het voorstel blijft wachten', async () => {
  const { x, leg, staat, geplaatst } = balie(maak());
  const id = leg();
  for (const beeld of [{ src: '/media/lid-prive.jpg', naam: null }, { src: '/media/lid-uitgelicht.jpg', naam: 'Rode Vos' }, { naam: 'Zonder pad' }]) {
    const r = await x.beslis('ZAAK', { id, actie: 'goedkeuren', beeld }, 'Baas');
    assert.equal(r.status, 400, JSON.stringify(r)); assert.match(r.error, /Kies een ander beeld/);
  }
  assert.deepEqual(geplaatst, []);
  assert.equal(staat(id).status, 'wacht');
  assert.equal(staat(id).beeld, undefined, 'een geweigerd beeld blijft niet achter op het voorstel');
});

test('een verzonnen naam telt niet, en weglaten kan ook niet', async () => {
  const { x, leg, geplaatst } = balie(maak());
  for (const naam of ['Iemand Anders', '', null]) await x.beslis('ZAAK', { id: leg(), actie: 'goedkeuren', beeld: { src: '/media/brood.jpg', naam } }, 'Baas');
  assert.deepEqual(geplaatst.map((g) => g.beeld), Array(3).fill({ src: '/media/brood.jpg', naam: 'Bakker Zoet' }));
});

test('beeld dat er al stond wordt bij goedkeuren opnieuw nagekeken', async () => {
  const fotos = ['/media/pagina.jpg'], { x, leg, staat, geplaatst } = balie(maak(fotos));
  const id = leg();
  await x.beslis('ZAAK', { id, actie: 'aanpassen', concept: 'Vers brood, ook op zondag.', beeld: { src: '/media/pagina.jpg' } }, 'Baas');
  assert.deepEqual(staat(id).beeld, { src: '/media/pagina.jpg', naam: null });
  fotos.length = 0;
  assert.equal((await x.beslis('ZAAK', { id, actie: 'goedkeuren', versie: 2 }, 'Baas')).status, 400, 'de foto staat er niet meer');
  assert.deepEqual(geplaatst, []);
  /* Zonder beeld gaat het wel, en dan is het ook echt van het voorstel af. */
  assert.equal((await x.beslis('ZAAK', { id, actie: 'goedkeuren', beeld: null, versie: 2 }, 'Baas')).ok, true);
  assert.deepEqual(geplaatst, [{ tekst: 'Vers brood, ook op zondag.', beeld: null }]);
});

test('een uitgang die geen beeld aanneemt krijgt er geen, en afwijzen kijkt nergens naar', async () => {
  const { x, leg, staat, geplaatst } = balie(maak());
  await x.beslis('ZAAK', { id: leg('website'), actie: 'goedkeuren', beeld: { src: '/media/brood.jpg' } }, 'Baas');
  assert.deepEqual(geplaatst.map((g) => g.beeld), [null]);
  const id = leg();
  assert.equal((await x.beslis('ZAAK', { id, actie: 'afwijzen', beeld: { src: '/media/lid-prive.jpg' } }, 'Baas')).ok, true);
  assert.equal(staat(id).beeld, undefined);
});

/* Wat de PR-klok doet met een geplande post waarvan het beeld weg is: test/prplus-klok.test.js. */
test('de planning op het marketingscherm zegt dat een post is tegengehouden, en waarom', () => {
  const studio = require('../server/kern/marketing/studio')({ dossier: { huidig: () => null }, balie: { lijst: () => ({ voorstellen: [] }) },
    bron: { campagnes: () => [{ status: 'tegengehouden', reden: 'het beeld is weg', publiceerOp: '2026-12-20T09:00:00.000Z', tekst: 'Vers brood' }] } });
  assert.deepEqual(studio.planOverzicht('ZAAK').items.map((i) => [i.wat, i.stand]), [['Vers brood', 'niet geplaatst: het beeld is weg; weghalen kan in de PR-kamer']]);
});
