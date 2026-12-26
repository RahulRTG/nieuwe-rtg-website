/* De rest van het marketingteam (server/kern/marketing/studio.js), zonder server:
   Scheduler, Comment & DM, Trend Spotter, Audience Researcher, Graphic Designer
   en Lead Magnet. Draai: node --test test/marketing-studio.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const studioMaker = require('../server/kern/marketing/studio');
const { reactieSleutel } = studioMaker;

const NU = Date.parse('2026-12-20T12:00:00Z');
const dag = (n) => new Date(NU - n * 86400000).toISOString();

function maak({ dossier = { voice: { aanspreekvorm: 'u' }, uitgangen: ['website', 'salon'] }, bron = {}, voorstellen = [] } = {}) {
  const gelegd = [];
  const balie = {
    lijst: () => ({ voorstellen }),
    voorstel: (code, b, door, intern) => { const v = { ...b, door, ...(intern ? { intern } : {}) }; gelegd.push(v); return { ok: true, voorstel: v }; }
  };
  const s = studioMaker({ dossier: { huidig: () => dossier }, balie, bron });
  return { s, gelegd };
}

test('Scheduler: voorstellen, PR-klok en site op volgorde; oud valt weg', () => {
  const { s } = maak({
    voorstellen: [
      { id: 'a', moment: '2026-12-24T09:00:00.000Z', uitgang: 'salon', concept: 'Kerst', status: 'wacht' },
      { id: 'b', moment: dag(5), uitgang: 'rtmail', concept: 'Oud', status: 'goedgekeurd' },
      { id: 'c', uitgang: 'website', concept: 'Zonder moment', status: 'wacht' }
    ],
    bron: {
      campagnes: () => [{ status: 'gepland', publiceerOp: '2026-12-22T08:00:00.000Z', tekst: 'Geplande post' }, { status: 'geplaatst', publiceerOp: dag(1), tekst: 'al weg' }],
      sitePlan: () => '2026-12-23T07:00:00.000Z'
    }
  });
  const r = s.planOverzicht('Z', NU);
  assert.deepEqual(r.items.map((i) => i.wat.slice(0, 13)), ['Geplande post', 'de site gaat ', 'Kerst']);
  assert.equal(r.items[2].stand, 'wacht op uw besluit');
  assert.equal(r.items[2].voorstel, 'a');
});

test('Comment & DM: een concept per reactie zonder antwoord van de zaak, met spoed', () => {
  const posts = [{ id: 7, partnerCode: 'Z', comments: [
    { id: 1, who: 'Lid-A', text: 'Mooi!' },
    { id: 2, who: 'Lid-B', text: 'Mijn dochter is allergisch voor noten' },
    { id: 3, who: 'Zaak', zaak: 'Z', text: 'Dank', op: 1, antwoordOp: '1' },
    { who: 'Oud-lid', text: 'Zonder id' }
  ] }];
  const { s, gelegd } = maak({ bron: { zaakPosts: () => posts } });
  const r = s.reactieVoorstellen('Z');
  assert.equal(r.gemaakt, 2);
  assert.equal(r.spoed, 1);
  assert.deepEqual(gelegd.map((v) => v.intern.reactie), ['7:2', '7:' + reactieSleutel(posts[0].comments[3])]);
  assert.ok(gelegd.every((v) => v.soort === 'reactie' && v.uitgang === 'salonreacties'));
  assert.match(gelegd[0].intern.omschrijving, /^Spoed \(allergisch\)/);
  assert.match(gelegd[0].concept, /Dank voor uw reactie, Lid-B/);
  // ligt er al een antwoord te wachten, dan komt er geen tweede
  const tweede = maak({ bron: { zaakPosts: () => posts }, voorstellen: [{ status: 'wacht', reactie: { id: '7:2' } }] });
  assert.equal(tweede.s.reactieVoorstellen('Z').gemaakt, 1);
  assert.equal(tweede.gelegd[0].intern.reactie.startsWith('7:h'), true);
});

test('een reactie zonder id houdt dezelfde sleutel; een andere tekst niet', () => {
  assert.equal(reactieSleutel({ who: 'A', text: 'x' }), reactieSleutel({ who: 'A', text: 'x' }));
  assert.notEqual(reactieSleutel({ who: 'A', text: 'x' }), reactieSleutel({ who: 'A', text: 'y' }));
  assert.equal(reactieSleutel({ id: 12, who: 'A', text: 'x' }), '12');
});

test('Trend Spotter: alleen vanaf drie leden, alleen stijgend, alleen het venster', () => {
  const post = (wie, tekst, n) => ({ authorKey: wie, text: tekst, at: dag(n) });
  const { s } = maak({ bron: { allePosts: () => [
    post('a', '#winter brunch', 1), post('b', '#Winter', 2), post('c', '#winter en kaas', 3), post('a', '#winter', 4),
    post('a', '#kaas', 1), post('b', '#kaas', 2),
    post('a', '#zon', 1), post('b', '#zon', 2), post('c', '#zon', 3),
    post('a', '#zon', 20), post('b', '#zon', 21), post('c', '#zon', 22), post('d', '#zon', 23),
    post('x', '#oud', 40), post('y', '#oud', 41), post('z', '#oud', 42)
  ] } });
  const r = s.trendLezing('Z', NU);
  assert.deepEqual(r.trends, [{ tag: '#winter', leden: 3, vorige: 0 }]);
  assert.equal(r.venster, 14);
});

test('Audience Researcher: aantallen, en onder vijf klanten geen verdeling', () => {
  const klant = (aantal, n) => ({ codenaam: 'K' + aantal + n, aantal, laatste: dag(n) });
  const weinig = maak({ bron: { klanten: () => [klant(1, 1), klant(2, 2)], volgers: () => 9, aangemeld: () => ['a'] } }).s.publiekLezing('Z', NU);
  assert.equal(weinig.klanten, 2);
  assert.equal(weinig.volgers, 9);
  assert.equal(weinig.aangemeld, 1);
  assert.equal(weinig.verdeling, null);
  const genoeg = maak({ bron: { klanten: () => [klant(1, 1), klant(1, 200), klant(3, 10), klant(6, 5), klant(2, 120)] } }).s.publiekLezing('Z', NU);
  assert.deepEqual(genoeg.verdeling, { eenmalig: 2, terugkerend: 2, vast: 1, actief90: 3 });
  assert.equal(JSON.stringify(genoeg).includes('K1'), false, 'geen codenamen in de uitkomst');
});

test('Graphic Designer: eigen foto\'s en Salon-beeld met naam, niets van buiten', () => {
  const db = { data: { posts: [
    { partner: true, author: 'Bakker', photo: '/media/brood.jpg' },
    { featured: true, author: 'Lid', photo: '/media/lid.jpg' },
    { featured: true, promoMag: true, author: 'Lid2', photo: '/media/lid2.jpg' },
    { partner: true, author: 'Vreemd', photo: 'https://elders.example/x.jpg' }
  ] } };
  const r = maak({ bron: { fotos: () => ['/media/eigen.jpg'], db: () => db } }).s.beeldKeuze('Z');
  assert.deepEqual(r.beelden.slice(0, 3), [
    { src: '/media/eigen.jpg', naam: null, bron: 'eigen' },
    { src: '/media/brood.jpg', naam: 'Bakker', bron: 'salon' },
    { src: '/media/lid2.jpg', naam: 'Lid2', bron: 'salon' }
  ]);
  assert.ok(r.beelden.every((b) => /^\/(media|campagne)\//.test(b.src)));
  assert.ok(r.beelden.every((b) => b.bron !== 'salon' || b.naam), 'Salon-beeld heeft altijd een naam');
  assert.ok(r.beelden.some((b) => b.bron === 'campagne' && b.naam === null), 'het eigen campagnebeeld draagt geen Salon-naam');
});

test('Lead Magnet: een aanmeldlink op de site, de Salon als er geen site is, anders een fout', () => {
  const site = maak({ bron: { naam: () => 'Bakkerij Aan Zee' } });
  const r = site.s.leadMagneet('ZAAK1');
  assert.equal(r.link, '/apps/mijnmall.html?postvan=ZAAK1');
  assert.equal(site.gelegd[0].uitgang, 'website');
  assert.equal(site.gelegd[0].soort, 'pagina');
  assert.match(site.gelegd[0].concept, /^# Post van Bakkerij Aan Zee\nWilt u horen/);
  assert.match(site.gelegd[0].concept, /altijd weer afmelden\.\nAanmelden: \/apps\/mijnmall\.html\?postvan=ZAAK1$/);
  const salon = maak({ dossier: { voice: { aanspreekvorm: 'je' }, uitgangen: ['salon'] } });
  salon.s.leadMagneet('Z');
  assert.equal(salon.gelegd[0].uitgang, 'salon');
  assert.match(salon.gelegd[0].concept, /^Wil je horen/);
  assert.equal(maak({ dossier: { voice: {}, uitgangen: ['rtmail'] } }).s.leadMagneet('Z').status, 400);
  assert.equal(maak({ dossier: null }).s.leadMagneet('Z').status, 409);
});
