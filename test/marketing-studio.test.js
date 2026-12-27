/* De rest van het marketingteam (server/kern/marketing/studio.js), zonder server:
   Scheduler, Comment & DM, Trend Spotter, Audience Researcher en Lead Magnet.
   De Graphic Designer staat in test/marketing-beeld.test.js.
   Draai: node --test test/marketing-studio.test.js */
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

/* Een post uit de PR-kamer heeft op de balie geen kaart. Toch stond er onder de hele lijst
   dat terugnemen op de balie kan. */
test('Scheduler: per geplande post staat er waar hij terug te nemen is', () => {
  const op = '2026-12-24T09:00:00.000Z', uit = 'Salon-marketing staat uit in uw boardroom. Zet het aan om te publiceren.';
  const { s } = maak({
    voorstellen: [{ id: 'a', status: 'goedgekeurd', uitgang: 'salon', concept: 'Kerst' }, { id: 'b', status: 'goedgekeurd', uitgang: 'salon', concept: 'Oud' }],
    bron: { campagnes: () => [{ status: 'gepland', publiceerOp: op, tekst: 'Van de balie', balie: 'a' }, { status: 'gepland', publiceerOp: op, tekst: 'Uit de PR-kamer' },
      { status: 'tegengehouden', reden: uit, publiceerOp: op, tekst: 'Balie, tegengehouden', balie: 'b' }, { status: 'tegengehouden', reden: 'het beeld is weg', publiceerOp: op, tekst: 'PR, tegengehouden' },
      { status: 'gepland', publiceerOp: op, tekst: 'Het voorstel is er niet meer', balie: 'weg' }] }
  });
  const r = s.planOverzicht('Z');
  assert.deepEqual(r.items.map((i) => [i.wat, i.stand]), [
    ['Van de balie', 'gaat op dat moment naar De Salon; terugnemen kan op de balie'],
    ['Uit de PR-kamer', 'gaat op dat moment naar De Salon; weghalen kan in de PR-kamer'],
    ['Balie, tegengehouden', 'niet geplaatst: Salon-marketing staat uit in uw boardroom. Zet het aan om te publiceren; terugnemen kan op de balie'],
    ['PR, tegengehouden', 'niet geplaatst: het beeld is weg; weghalen kan in de PR-kamer'],
    ['Het voorstel is er niet meer', 'gaat op dat moment naar De Salon; weghalen kan in de PR-kamer']]);
  assert.equal(r.grens, 'Een moment kiest u bij het goedkeuren, en dat kan alleen voor De Salon. Zolang een geplande post niet geplaatst is, kunt u hem terugnemen; bij de post staat waar. ' +
    'De PR-kamer opent u met de knop hieronder; uw planning staat daar bij Campagneplanner.');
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

test('Comment & DM antwoordt niet op iemand die zijn gegevens liet verwijderen', () => {
  const { s, gelegd } = maak({ bron: { zaakPosts: () => [{ id: 7, partnerCode: 'Z', comments: [{ id: 1, who: '(verwijderd)', text: 'Mooi!' }, { id: 2, who: 'Lid-B', text: 'Ook mooi!' }] }] } });
  assert.equal(s.reactieVoorstellen('Z').gemaakt, 1);
  assert.deepEqual(gelegd.map((v) => v.intern.reactie), ['7:2'], 'anders stond er "Dank voor uw reactie, (verwijderd)"');
});

/* Twintig per keer is de maat (telling.js). Wie ze alle twintig afwees, kreeg bij de volgende
   klik dezelfde twintig terug, en de reactie daarna kwam nooit op de balie. */
test('Comment & DM: na twintig afwijzingen is de volgende reactie aan de beurt, en valt er niemand af', () => {
  const comments = Array.from({ length: 22 }, (_, i) => ({ id: i, who: 'Lid-' + i, text: 'Reactie ' + i }));
  const voorstellen = [], zaakPosts = () => [{ id: 7, partnerCode: 'Z', comments }];
  const druk = () => { const { s, gelegd } = maak({ bron: { zaakPosts }, voorstellen }); s.reactieVoorstellen('Z'); return gelegd.map((v) => v.intern.reactie); };
  const eerst = druk();
  assert.deepEqual([eerst.length, eerst[0], eerst[19]], [20, '7:0', '7:19']);
  for (const id of eerst) voorstellen.unshift({ status: 'afgewezen', reactie: { id } }); // de balie heeft de nieuwste voorop
  assert.deepEqual(druk().slice(0, 4), ['7:20', '7:21', '7:0', '7:1'], 'eerst wie nog nooit aan de beurt was, dan de oudste afwijzing');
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
  assert.equal(weinig.aangemeld, null, 'een klein getal wijst een mens aan');
  assert.equal(weinig.aangemeldTekst, 'minder dan 5 aangemeld voor post (stand van gisteren)');
  assert.equal(weinig.verdeling, null);
  const genoeg = maak({ bron: { klanten: () => [klant(1, 1), klant(1, 200), klant(3, 10), klant(6, 5), klant(2, 120)],
    aangemeld: () => ['a', 'b', 'c', 'd', 'e'] } }).s.publiekLezing('Z', NU);
  assert.deepEqual([genoeg.aangemeld, genoeg.aangemeldTekst], [5, '5 aangemeld voor post (stand van gisteren)']);
  assert.deepEqual(genoeg.verdeling, { eenmalig: 2, terugkerend: 2, vast: 1, actief90: 3 });
  assert.equal(JSON.stringify(genoeg).includes('K1'), false, 'geen codenamen in de uitkomst');
  /* Weinig klanten en genoeg aanmeldingen: het aantal staat er gewoon, dus de zin eronder zegt niet
     dat het er niet staat. Zij klopt bij alle drie. */
  const nieuw = maak({ bron: { klanten: () => [klant(1, 1), klant(2, 2)], aangemeld: () => ['a', 'b', 'c', 'd', 'e', 'f', 'g'] } }).s.publiekLezing('Z', NU);
  assert.deepEqual([nieuw.aangemeld, nieuw.aangemeldTekst, nieuw.verdeling], [7, '7 aangemeld voor post (stand van gisteren)', null]);
  for (const r of [weinig, genoeg, nieuw]) assert.equal(r.grens,
    'Alleen aantallen. Onder 5 klanten tonen wij geen verdeling, en bij 1 tot en met 4 aanmeldingen geen aantal, omdat een klein getal een mens aanwijst.');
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
