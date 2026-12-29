/* De Analytics Loop van het marketingteam (server/kern/marketing/analyse.js en
   de cijferregels van ./ochtend.js, MARKETING.md par. 0.7). Deze toets houdt vast:
     - met aangereikte dagcijfers zijn bereik, binnenkomers en omzet GEMETEN, en
       zegt de ochtend erbij dat De Salon niet per dag telt; "alles" gaat dan over
       wat er is nagekeken;
     - een cijferbron die faalt, zegt dat, en valt niet terug op een nul;
     - de Post Analyst telt per goedgekeurd voorstel likes, reacties of
       bezorgde mails, en zegt wat hij niet kan volgen;
     - lezen schrijft niets, en geen enkele regel noemt een codenaam.
   Draai: node --test test/marketing-analyse.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
// De Post Analyst zelf, ook als module waar de mutatiemotor langs gaat.
const analyse = require('../server/kern/marketing/analyse');

const DOSSIER = {
  versie: 0, voice: { aanspreekvorm: 'u', welWoorden: [], nietWoorden: [], voorbeelden: [] },
  regels: [], publiek: 'Gasten.', uitgangen: ['salon', 'website', 'rtmail']
};

function wereld({ cijfers, salonStand, mail } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  let saves = 0;
  const uitgangen = {
    salon: () => ({ ok: true, uitkomst: 'geplaatst op De Salon', verwijzing: { soort: 'salon', id: 1734567 } }),
    website: () => ({ ok: true, uitkomst: 'toegevoegd aan het concept van de site' }),
    rtmail: () => ({ ok: true, uitkomst: 'verstuurd', verwijzing: mail })
  };
  const gevraagd = [];
  const salon = (code, ids) => { gevraagd.push([code, ids]); return salonStand || {}; };
  const m = maak({ db, save: () => { saves++; }, uitgangen, cijfers, salon });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  return { db, m, saves: () => saves, gevraagd };
}

const goed = (m, body) => {
  const r = m.balie.voorstel('ZAAK', body, 'mgr');
  return m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren', gezienConcept: r.voorstel.concept }, 'mgr').voorstel;
};

test('1. met dagcijfers zijn bereik, boekingen en omzet gemeten, met wat ze niet tellen', () => {
  const dagen = [];
  const { m } = wereld({ cijfers: (code, dag) => { dagen.push([code, dag]); return { binnen: 3, mall: 1, berichten: 2, omzet: 245.5, site: { online: true, geopend: 12, verschenen: 30 } }; } });
  const o = m.ochtend.lees('ZAAK');
  const r = (id) => o.regels.find((x) => x.id === id);
  assert.deepEqual(dagen, [['ZAAK', o.gisteren]], 'de cijfers van gisteren, voor deze zaak');
  assert.equal(r('bereik').graad, 'gemeten');
  assert.match(r('bereik').tekst, /12 keer geopend en stond hij 30 keer in de zoekresultaten/);
  assert.match(o.nietGeteld.join(' '), /bereik op De Salon/);
  assert.equal(r('aanvragen').aantal, 6, 'boekingen, bestellingen, Mall-vragen en berichten via de website samen');
  assert.equal(r('aanvragen').tekst, 'Gisteren kwam binnen: 3 boekingen en bestellingen, 1 vraag in de Mall en 2 berichten via uw website.');
  assert.equal(r('omzet').tekst, 'Gisteren is er € 245,50 betaald aan boekingen en bestellingen, zonder wat werd terugbetaald.');
  assert.equal(o.alles, true, 'alles gemeten en niets vraagt aandacht');
  assert.equal(o.kop, 'Alles wat wij nakijken, loopt.', 'en niet: alles loopt');
});

test('2. zonder site zegt de bereikregel dat, en een offline site staat erbij', () => {
  const zonder = wereld({ cijfers: () => ({ binnen: 0, omzet: 0, site: null }) }).m.ochtend.lees('ZAAK');
  assert.match(zonder.regels.find((x) => x.id === 'bereik').tekst, /nog geen website/);
  assert.match(zonder.regels.find((x) => x.id === 'aanvragen').tekst, /niets binnen: geen boeking, bestelling, vraag in de Mall of bericht/);
  const een = wereld({ cijfers: () => ({ binnen: 0, mall: 0, berichten: 1, omzet: 0, site: null }) }).m.ochtend.lees('ZAAK');
  assert.equal(een.regels.find((x) => x.id === 'aanvragen').tekst, 'Gisteren kwam binnen: 1 bericht via uw website.');
  const offline = wereld({ cijfers: () => ({ binnen: 0, omzet: 0, site: { online: false, geopend: 0, verschenen: 0 } }) }).m.ochtend.lees('ZAAK');
  assert.match(offline.regels.find((x) => x.id === 'bereik').tekst, /staat niet online/);
});

test('3. een cijferbron die faalt, zegt dat en wordt geen nul', () => {
  const { m } = wereld({ cijfers: () => { throw new Error('stuk'); } });
  const o = m.ochtend.lees('ZAAK');
  const omzet = o.regels.find((x) => x.id === 'omzet');
  assert.equal(omzet.graad, 'onbekend');
  assert.match(omzet.tekst, /nu niet te lezen/);
  assert.equal(o.alles, false);
});

test('4. de Post Analyst telt per goedgekeurd voorstel, en zegt wat hij niet kan volgen', () => {
  const { m, gevraagd, saves } = wereld({ salonStand: { 1734567: { likes: 7, reacties: 2 } } });
  goed(m, { soort: 'post', uitgang: 'salon', concept: 'Het najaarsmenu staat.' });
  goed(m, { soort: 'pagina', uitgang: 'website', concept: '# Najaar\n\nWild.' });
  m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Nog niet goedgekeurd.' }, 'mgr');
  const voor = saves();
  const a = m.analyse.lees('ZAAK');
  assert.equal(saves(), voor, 'lezen schrijft niets');
  assert.deepEqual(gevraagd, [['ZAAK', ['1734567']]]);
  assert.equal(a.resultaten.length, 2, 'alleen wat goedgekeurd en uitgevoerd is');
  const post = a.resultaten.find((x) => x.uitgang === 'salon');
  assert.equal(post.graad, 'gemeten');
  assert.equal(post.tekst, '7 likes, 2 reacties op De Salon.');
  const site = a.resultaten.find((x) => x.uitgang === 'website');
  assert.equal(site.graad, 'onbekend');
  assert.match(site.tekst, /ziet de balie niet/);
  assert.ok(a.nietGemeten.some((t) => /kliks in een mail die u zelf vanuit RTMAIL verstuurt/.test(t)));
  assert.equal(/nog geen links/.test(a.nietGemeten.join(' ')), false, 'RTMAIL toont links, en kliks per mailing worden geteld');
});

test('5. een verdwenen post is onbekend, en een draaiboekmail telt bezorgd', () => {
  const { m, db } = wereld({ salonStand: {} });
  goed(m, { soort: 'post', uitgang: 'salon', concept: 'Weg.' });
  db.data.marketingbalie.ZAAK.push({ id: 'x', soort: 'mail', uitgang: 'rtmail', status: 'goedgekeurd', uitgevoerd: true,
    verwijzing: { soort: 'zaakpost', bezorgd: 4 }, op: new Date().toISOString(), bron: { agent: 'Draaiboek Win-back' } });
  const a = m.analyse.lees('ZAAK');
  assert.equal(a.resultaten.find((x) => x.uitgang === 'salon').tekst, 'De post staat niet meer op De Salon.');
  assert.equal(a.resultaten.find((x) => x.id === 'x').tekst, 'Bezorgd aan minder dan 5 aangemelde klanten.');
  /* Een voorstel van voor 22 december 2026 draagt het echte aantal nog in de opslag. */
  assert.equal(a.resultaten.find((x) => x.id === 'x').bezorgd, null, 'het veld zegt het ook niet');
  assert.equal(JSON.stringify(a).includes('"bezorgd":4'), false);
});

test('6. de balie bewaart alleen een verwijzing, nooit een ontvanger', () => {
  const { db, m } = wereld();
  const v = goed(m, { soort: 'post', uitgang: 'salon', concept: 'Post.' });
  assert.deepEqual(v.verwijzing, { soort: 'salon', id: '1734567' });
  assert.equal(JSON.stringify(db.data.marketingbalie).includes('codenaam'), false);
});

test('6b. raakte de regel te weinig klanten, dan bewaart de balie dat en niet het aantal', () => {
  const { db, m } = wereld({ mail: { soort: 'zaakpost', bezorgd: 12, dicht: true, codenaam: 'Lid-A' } });
  const v = goed(m, { soort: 'mail', uitgang: 'rtmail', concept: 'Onderwerp: Hallo\n\nTekst.' });
  assert.deepEqual(v.verwijzing, { soort: 'zaakpost', bezorgd: null, dicht: true });
  assert.equal(/12|codenaam/.test(JSON.stringify(db.data.marketingbalie.ZAAK.map((x) => x.verwijzing))), false);
  const [r] = m.analyse.lees('ZAAK').resultaten;
  assert.deepEqual([r.graad, r.bezorgd, r.tekst], ['gemeten', null, 'Bezorgd aan aangemelde klanten; wij noemen geen aantal, want er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten.']);
  // een open regel houdt zijn aantal
  const open = goed(wereld({ mail: { soort: 'zaakpost', bezorgd: 12 } }).m, { soort: 'mail', uitgang: 'rtmail', concept: 'Onderwerp: Hallo\n\nTekst.' });
  assert.deepEqual(open.verwijzing, { soort: 'zaakpost', bezorgd: 12 });
});

test('7. de Post Analyst los: alleen uitgevoerde goedkeuringen, enkelvoud klopt, bezorging telt', () => {
  const voorstellen = [
    { id: 'a', status: 'goedgekeurd', uitgevoerd: true, uitgang: 'salon', soort: 'post', verwijzing: { soort: 'salon', id: '9' }, bron: { agent: 'post-writer' } },
    { id: 'b', status: 'goedgekeurd', uitgevoerd: true, uitgang: 'rtmail', soort: 'draaiboek', verwijzing: { soort: 'zaakpost', bezorgd: null } },
    { id: 'b2', status: 'goedgekeurd', uitgevoerd: true, uitgang: 'rtmail', soort: 'draaiboek', verwijzing: { soort: 'zaakpost', bezorgd: 12 } },
    { id: 'c', status: 'goedgekeurd', uitgevoerd: false, uitgang: 'website', soort: 'pagina' },
    { id: 'd', status: 'afgewezen', uitgevoerd: true, uitgang: 'website', soort: 'pagina' }
  ];
  const gevraagd = [];
  const a = analyse({ balie: { lijst: () => ({ voorstellen }) }, salon: (code, ids) => { gevraagd.push(ids); return { 9: { likes: 1, reacties: 1 } }; } });
  const r = a.lees('ZAAK');
  assert.deepEqual(r.resultaten.map((x) => x.id), ['a', 'b', 'b2']);
  assert.deepEqual(gevraagd, [['9']]);
  assert.equal(r.resultaten[0].tekst, '1 like, 1 reactie op De Salon.');
  assert.equal(r.resultaten[0].agent, 'post-writer');
  assert.equal(r.resultaten[1].graad, 'gemeten');
  // de balie bewaart onder de vijf geen getal (uitkomst.js); dat wordt hier geen nul
  assert.deepEqual([r.resultaten[1].bezorgd, r.resultaten[1].tekst], [null, 'Bezorgd aan minder dan 5 aangemelde klanten.']);
  assert.deepEqual([r.resultaten[2].bezorgd, r.resultaten[2].tekst], [12, 'Bezorgd aan 12 aangemelde klanten.']);
  assert.equal(r.nietGemeten, a.NIET_GEMETEN);
});
