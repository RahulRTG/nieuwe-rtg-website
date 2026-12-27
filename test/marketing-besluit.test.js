/* HET BESLUIT OP DE BALIE (server/kern/marketing/balie-besluit.js, MARKETING.md
   par. 1.2). De belofte is: wat u goedkeurt, komt aan zoals u het zag. Deze toets
   houdt vast:
     1-2. goedkeuren en aanpassen gelden voor precies de versie die de manager zag;
     3-5. een uitgang die weigert of stukgaat laat het voorstel wachten, met de reden,
          en dat voorstel kan opnieuw worden goedgekeurd;
     6.   zolang een uitgang bezig is, kan niemand er nog een besluit bij nemen;
     7-8. een moment ligt niet achter ons, hooguit een jaar vooruit en alleen bij een
          uitgang die zelf plaatst;
     9-10. terugnemen kan zolang het niet buiten is, en dan opnieuw;
     11.  te lang is niet goed te keuren en gaat dus nergens stil af;
     12.  een geslaagd besluit is een eindpunt;
     13-14. een aanpassing gaat heel mee of niet, met het moment erbij;
     15-16. wat het scherm toont geldt nu: de geraakte regels, waarheen een stuk nog
          kan en of het terug kan;
     17.  een geplande post die later ging, zegt dat.
   Draai: node --test test/marketing-besluit.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');

const DOSSIER = { versie: 0, voice: { aanspreekvorm: 'u', nietWoorden: ['goedkoop'] }, regels: [], publiek: 'Gasten.', uitgangen: ['salon', 'website', 'rtmail', 'extern'] };

function wereld(uitgangen) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, uitgangen });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const leg = (uitgang, concept, moment) => m.balie.voorstel('ZAAK', { soort: uitgang === 'website' ? 'pagina' : 'post', uitgang, concept: concept || 'Zeven gangen.', moment }, 'mgr').voorstel;
  const beslis = (id, actie, meer) => m.balie.beslis('ZAAK', { id, actie, ...meer }, 'Mevrouw Tan');
  const nu = (id) => m.balie.lijst('ZAAK').voorstellen.find((v) => v.id === id);
  return { db, m, leg, beslis, nu };
}

test('1. goedkeuren geldt voor de tekst die de manager zag', () => {
  const gedaan = [];
  const { leg, beslis, nu } = wereld({ website: (code, v) => { gedaan.push(v.concept); return { ok: true, uitkomst: 'klaar' }; } });
  const v = leg('website');
  assert.equal(v.versie, 1);
  const na = beslis(v.id, 'aanpassen', { concept: 'Acht gangen.', versie: 1 });
  assert.equal(na.voorstel.versie, 2);
  for (const versie of [undefined, 1, 3, 'x']) {
    const r = beslis(v.id, 'goedkeuren', versie === undefined ? {} : { versie });
    assert.equal(r.status, 409, 'versie ' + versie);
    assert.equal(r.versie, 2);
    assert.match(r.error, /intussen gewijzigd/);
  }
  assert.deepEqual(gedaan, []);
  assert.equal(nu(v.id).status, 'wacht');
  assert.equal(beslis(v.id, 'goedkeuren', { versie: 2 }).ok, true);
  assert.deepEqual(gedaan, ['Acht gangen.']);
});

test('2. een aanpassing op een oude tekst schrijft niets over; dezelfde tekst is geen nieuwe versie', () => {
  const { leg, beslis, nu } = wereld({});
  const v = leg('website');
  beslis(v.id, 'aanpassen', { concept: 'Van collega A.', versie: 1 });
  assert.equal(beslis(v.id, 'aanpassen', { concept: 'Van collega B.', versie: 1 }).status, 409);
  assert.equal(nu(v.id).concept, 'Van collega A.');
  assert.equal(beslis(v.id, 'aanpassen', { concept: 'Van collega A.', versie: 2 }).voorstel.versie, 2);
  assert.equal(beslis(v.id, 'afwijzen').ok, true, 'afwijzen kan altijd, ook van een tekst die net veranderde');
});

test('3. een weigering is geen besluit: het voorstel wacht met de reden en kan opnieuw', () => {
  let mag = false;
  const { m, leg, beslis, nu } = wereld({ website: () => (mag ? { ok: true, uitkomst: 'staat op het concept' } : { error: 'de site heeft geen concept' }) });
  const v = leg('website');
  const r = beslis(v.id, 'goedkeuren');
  assert.equal(r.ok, true);
  assert.equal(r.voorstel.status, 'wacht');
  assert.equal(r.voorstel.uitgevoerd, false);
  assert.equal(r.voorstel.uitgangReden, 'de site heeft geen concept');
  assert.equal(r.voorstel.poging.nr, 1);
  beslis(v.id, 'goedkeuren');
  assert.equal(nu(v.id).poging.nr, 2);
  assert.equal(m.balie.lijst('ZAAK').open, 1);
  mag = true;
  const goed = beslis(v.id, 'goedkeuren').voorstel;
  assert.equal(goed.status, 'goedgekeurd');
  assert.equal(goed.uitgevoerd, true);
  assert.equal(goed.uitgangReden, null);
  assert.equal(goed.uitkomst, 'staat op het concept');
});

test('4. een uitgang die een fout gooit geeft 500, nooit "gelukt", en het voorstel wacht', () => {
  const { leg, beslis, nu } = wereld({ website: () => { throw new Error('geheim intern pad /srv/x'); } });
  const v = leg('website');
  const r = beslis(v.id, 'goedkeuren');
  assert.equal(r.status, 500);
  assert.match(r.error, /Kijk eerst na of het al is aangekomen/);
  assert.equal(nu(v.id).status, 'wacht');
  assert.doesNotMatch(JSON.stringify(r) + JSON.stringify(nu(v.id)), /geheim intern/);
});

test('5. een belofte die afbreekt telt als een fout en laat het voorstel wachten', async () => {
  const { leg, beslis, nu } = wereld({ website: () => Promise.reject(new Error('weg')) });
  const v = leg('website');
  const r = await beslis(v.id, 'goedkeuren');
  assert.equal(r.status, 500);
  assert.equal(nu(v.id).status, 'wacht');
  assert.equal(nu(v.id).poging.nr, 1);
});

test('6. zolang een uitgang bezig is, komt er geen tweede besluit bij', async () => {
  let klaar, keer = 0;
  const { leg, beslis, nu } = wereld({ website: () => { keer++; return new Promise((ja) => { klaar = ja; }); } });
  const v = leg('website');
  const eerste = beslis(v.id, 'goedkeuren');
  for (const actie of ['goedkeuren', 'aanpassen', 'afwijzen', 'terugnemen']) {
    const r = beslis(v.id, actie, { concept: 'x', versie: 1 });
    assert.equal(r.status, 409, actie);
    assert.match(r.error, /op dit moment uitgevoerd/);
  }
  klaar({ ok: true, uitkomst: 'klaar' });
  assert.equal((await eerste).voorstel.uitgevoerd, true);
  assert.equal(keer, 1);
  assert.equal(nu(v.id).status, 'goedgekeurd');
});

test('7. een moment ligt niet achter ons en hooguit een jaar vooruit', () => {
  const gezien = [];
  const { m, leg, beslis, nu } = wereld({ salon: (code, v) => { gezien.push(v.moment); return { ok: true, uitkomst: 'x' }; } });
  const v = leg('salon');
  const over = (ms) => new Date(Date.now() + ms).toISOString();
  for (const [moment, tekst] of [[over(-3600000), /al voorbij/], ['2020-01-01T10:00:00Z', /al voorbij/], [over(400 * 86400000), /binnen een jaar/], ['morgen', /geldig moment/]]) {
    const r = beslis(v.id, 'goedkeuren', { moment });
    assert.equal(r.status, 400, moment);
    assert.match(r.error, tekst);
    assert.equal(nu(v.id).status, 'wacht');
  }
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'x', moment: '2020-01-01' }, 'mgr').status, 400);
  /* Zonder tijdzone is het geen moment: de server kan niet weten welke tien uur het is. */
  const kaal = over(30 * 3600000).slice(0, 16);
  for (const r of [beslis(v.id, 'goedkeuren', { moment: kaal }), beslis(v.id, 'aanpassen', { concept: v.concept, moment: kaal }),
    m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'x', moment: kaal }, 'mgr')]) {
    assert.equal(r.status, 400); assert.match(r.error, /laad de pagina opnieuw/);
  }
  assert.deepEqual([nu(v.id).status, nu(v.id).moment], ['wacht', null]);
  assert.deepEqual(gezien, []);
  const straks = over(3600000);
  assert.equal(beslis(v.id, 'goedkeuren', { moment: straks }).ok, true);
  assert.deepEqual(gezien, [straks]);
});

test('8. alleen De Salon plaatst op een moment; elders is een moment een fout en geen stille wens', () => {
  const { m, leg, beslis } = wereld({ website: () => ({ ok: true, uitkomst: 'x' }) });
  const straks = new Date(Date.now() + 3600000).toISOString();
  const r = m.balie.voorstel('ZAAK', { soort: 'pagina', uitgang: 'website', concept: 'x', moment: straks }, 'mgr');
  assert.equal(r.status, 400);
  assert.match(r.error, /De Salon/);
  const v = leg('website');
  assert.equal(beslis(v.id, 'goedkeuren', { moment: straks }).status, 400);
  assert.equal(beslis(v.id, 'goedkeuren').ok, true);
  assert.deepEqual(m.balie.lijst('ZAAK').planbaar, ['salon']);
});

test('9. een geplande post is terug te nemen, en de planning gaat mee weg', () => {
  const planning = new Map();
  const salon = Object.assign((code, v) => { planning.set(v.id, { op: v.moment, stand: 'gepland' }); return { ok: true, gepland: { op: v.moment }, uitkomst: 'ingepland' }; },
    { stand: (code, v) => planning.get(v.id) || null, terug: (code, v) => { planning.delete(v.id); return { ok: true }; } });
  const { leg, beslis, nu } = wereld({ salon });
  const v = leg('salon', 'Vanavond open.', new Date(Date.now() + 86400000).toISOString());
  beslis(v.id, 'goedkeuren');
  assert.equal(nu(v.id).uitgevoerd, false, 'ingepland is nog niet geplaatst');
  assert.equal(nu(v.id).gepland.stand, 'gepland');
  assert.equal(beslis(v.id, 'terugnemen').ok, true);
  assert.equal(planning.size, 0);
  assert.equal(nu(v.id).status, 'wacht');
  /* En weer goedkeuren plant hem een keer, niet twee. */
  beslis(v.id, 'goedkeuren');
  assert.equal(planning.size, 1);
  planning.set(v.id, { op: v.moment, stand: 'geplaatst', id: 77, geplaatstOp: '2026-12-22T10:00:00Z' });
  const buiten = beslis(v.id, 'terugnemen');
  assert.equal(buiten.status, 409);
  assert.match(buiten.error, /al naar buiten/);
  assert.equal(nu(v.id).verwijzing.id, '77');
});

test('10. wat de klok tegenhield zegt waarom en kan terug; wat verstuurd is niet', () => {
  const salon = Object.assign((code, v) => ({ ok: true, gepland: { op: v.moment }, uitkomst: 'ingepland' }),
    { stand: () => ({ op: '2026-12-23T10:00:00Z', stand: 'tegengehouden', reden: 'de foto bestaat niet meer' }), terug: () => ({ ok: true }) });
  const { leg, beslis, nu } = wereld({ salon, rtmail: () => ({ ok: true, uitkomst: 'verstuurd' }) });
  const v = leg('salon', 'x', new Date(Date.now() + 86400000).toISOString());
  beslis(v.id, 'goedkeuren');
  assert.equal(nu(v.id).uitgevoerd, false);
  assert.match(nu(v.id).uitgangReden, /niet geplaatst: de foto bestaat niet meer/);
  assert.equal(beslis(v.id, 'terugnemen').ok, true);
  const mail = leg('rtmail', 'Onderwerp: x\n\ny');
  beslis(mail.id, 'goedkeuren');
  assert.equal(beslis(mail.id, 'terugnemen').status, 409);
  const extern = leg('extern', 'Zelf te plaatsen.');
  beslis(extern.id, 'goedkeuren');
  assert.equal(beslis(extern.id, 'terugnemen').ok, true, 'een concept om zelf te plaatsen is nog nergens');
});

test('11. te lang voor De Salon is 422 met het getal, en er wordt niets afgeknipt', () => {
  let keer = 0;
  const { leg, beslis, nu } = wereld({ salon: () => { keer++; return { ok: true, uitkomst: 'x' }; } });
  const v = leg('salon', 'a'.repeat(601));
  assert.equal(nu(v.id).treffers[0].bron, 'uitgang');
  const r = beslis(v.id, 'goedkeuren');
  assert.equal(r.status, 422);
  assert.equal(r.error, 'Zo past dit niet. Pas het aan.');
  assert.match(r.treffers[0].regel, /601/);
  assert.equal(nu(v.id).concept.length, 601);
  const regel = leg('salon', 'Een goedkoop menu.');
  assert.match(beslis(regel.id, 'goedkeuren').error, /tegen een regel in/);
  assert.equal(keer, 0);
  beslis(v.id, 'aanpassen', { concept: 'a'.repeat(600), versie: 1 });
  assert.equal(beslis(v.id, 'goedkeuren', { versie: 2 }).ok, true);
  assert.equal(keer, 1);
});

test('12. een geslaagd besluit is een eindpunt; een onbekende actie verandert niets', () => {
  let keer = 0;
  const { leg, beslis, nu } = wereld({ website: () => { keer++; return { ok: true, uitkomst: 'x' }; } });
  const v = leg('website');
  assert.equal(beslis(v.id, 'publiceren').status, 400);
  assert.equal(beslis('bestaat-niet', 'goedkeuren').status, 404);
  beslis(v.id, 'goedkeuren');
  for (const actie of ['goedkeuren', 'aanpassen', 'afwijzen']) assert.equal(beslis(v.id, actie, { concept: 'y', versie: 1 }).status, 409, actie);
  assert.equal(keer, 1);
  assert.equal(nu(v.id).besluit.door, 'Mevrouw Tan');
  assert.equal(beslis(v.id, 'terugnemen').status, 409, 'klaargezet of uitgevoerd staat bij een ander');
});

test('13. een voorstel van meer dan 4000 tekens wordt geweigerd met het getal, niet afgeknipt', () => {
  const { m, leg, beslis, nu } = wereld({});
  const lang = 'a'.repeat(4001);
  const r = m.balie.voorstel('ZAAK', { soort: 'pagina', uitgang: 'website', concept: lang }, 'mgr');
  assert.equal(r.status, 400);
  assert.equal(r.error, 'Een voorstel is hooguit 4000 tekens; dit zijn er 4001. Er is niets bewaard.');
  assert.equal(m.balie.lijst('ZAAK').voorstellen.length, 0);
  const v = leg('website', lang.slice(1));
  assert.equal(v.concept.length, 4000, 'precies op de grens past');
  assert.equal(beslis(v.id, 'aanpassen', { concept: lang }).status, 400);
  assert.deepEqual([nu(v.id).concept.length, nu(v.id).versie], [4000, 1]);
});

test('14. een aanpassing bewaart ook het moment, zonder nieuwe versie; een fout moment bewaart niets', () => {
  const { leg, beslis, nu } = wereld({});
  const v = leg('salon'), straks = new Date(Date.now() + 3600000).toISOString();
  const r = beslis(v.id, 'aanpassen', { concept: v.concept, moment: straks });
  assert.deepEqual([r.voorstel.moment, r.voorstel.versie], [straks, 1]);
  assert.equal(beslis(v.id, 'aanpassen', { concept: 'Acht gangen.' }).voorstel.moment, straks, 'niet genoemd is niet gewijzigd');
  const fout = beslis(v.id, 'aanpassen', { concept: 'Negen gangen.', versie: 2, moment: '2020-01-01T10:00:00Z' });
  assert.equal(fout.status, 400);
  assert.deepEqual([nu(v.id).concept, nu(v.id).moment, nu(v.id).versie], ['Acht gangen.', straks, 2]);
  assert.equal(beslis(v.id, 'aanpassen', { concept: 'Acht gangen.', versie: 2, moment: null }).voorstel.moment, null);
});

test('15. het overzicht kijkt wat wacht opnieuw na tegen het merkdossier van nu, en schrijft niets', () => {
  const { db, m, leg } = wereld({});
  const v = leg('salon', 'Een rustige avond.');
  const treffers = () => m.balie.overzicht('ZAAK').voorstellen.find((x) => x.id === v.id).treffers;
  assert.deepEqual(treffers(), []);
  m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, voice: { aanspreekvorm: 'u', nietWoorden: ['rustige'] } }, 'mgr');
  const voor = JSON.stringify(db.data);
  assert.deepEqual(treffers().map((t) => [t.bron, t.gevonden]), [['zaak', ['rustige']]]);
  assert.equal(JSON.stringify(db.data), voor);
});

test('16. het overzicht zegt waarheen een stuk nog kan, en of het terug kan naar de wachtrij', () => {
  const { m, leg, beslis } = wereld({ website: () => ({ ok: true, uitkomst: 'klaar' }) });
  const van = (id) => { const v = m.balie.overzicht('ZAAK').voorstellen.find((x) => x.id === id); return [v.herbruik, v.terug]; };
  const uit = leg('extern'), site = leg('website'), weg = leg('salon'), wacht = leg('rtmail');
  beslis(uit.id, 'goedkeuren'); beslis(site.id, 'goedkeuren'); beslis(weg.id, 'afwijzen');
  assert.deepEqual(van(uit.id), [['salon', 'website', 'rtmail'], true], 'zelf te plaatsen, dus nog niet buiten');
  assert.deepEqual(van(site.id), [['salon', 'rtmail', 'extern'], false], 'wat uitgevoerd is gaat niet terug');
  assert.deepEqual(van(weg.id), [[], false]);
  assert.deepEqual(van(wacht.id), [undefined, undefined], 'wie wacht krijgt de knoppen van een besluit');
  m.repurposer.hergebruik('ZAAK', { id: uit.id }, 'mgr');
  assert.deepEqual(van(uit.id), [[], true], 'overal ligt al een afgeleid voorstel');
  assert.deepEqual(m.balie.overzicht('ZAAK').zelf, ['extern', 'kansen', 'projecten']);
});

/* DE BALIE ZEGT HOE LAAT HIJ GING. De klok haalt een post in als de server stilstond; "zoals
   gepland" staat er alleen als het zo is. */
test('17. een post die later ging dan gepland heet niet "zoals gepland"', () => {
  let geplaatstOp = null;
  const op = new Date(Date.now() + 86400000).toISOString(), na = (minuten) => new Date(Date.parse(op) + minuten * 60000).toISOString();
  const salon = Object.assign((code, v) => ({ ok: true, gepland: v.moment, uitkomst: 'ingepland' }), { stand: () => ({ op, stand: 'geplaatst', id: 77, geplaatstOp }) });
  const { leg, beslis, nu } = wereld({ salon });
  const v = leg('salon', 'Vanavond livemuziek.', op);
  beslis(v.id, 'goedkeuren');
  for (const [minuten, zin] of [[0, ', zoals gepland'], [9.99, ', zoals gepland'], [10, ', 10 minuten later dan gepland'], [119, ', 119 minuten later dan gepland'],
    [185, ', 3 uur later dan gepland'], [3 * 1440, ', 3 dagen later dan gepland']]) {
    geplaatstOp = na(minuten);
    const x = nu(v.id);
    assert.deepEqual([x.uitkomst, x.uitgevoerd, x.buitenOp, x.verwijzing.id], ['geplaatst op De Salon' + zin, true, geplaatstOp, '77'], minuten + ' minuten');
  }
  geplaatstOp = null;
  assert.equal(nu(v.id).uitkomst, 'geplaatst op De Salon', 'staat er niet wanneer, dan beweren wij niets');
});
