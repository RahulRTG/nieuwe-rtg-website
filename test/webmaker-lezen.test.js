/* BEWIJS: echte Webmaker, kanalentoegang en marketing op mutable geheugendata.
   De bovenliggende store-normalisatie moet ook bij lege/ongeldige bron weg
   blijven; alleen de losse tellermodule met een pure store testen mist dat.
   save telt aanroepen. Alleen intervaltransport en de niet-Webmaker bronnen
   boekingen/orders zijn vervangen: geen timer voert ongemerkt een veger uit.
   Geen HTTP-, autorisatie-, SQLite-, PostgreSQL- of duurzaamheidsclaim.
   Overige lezers en herstel door schrijvers vallen buiten deze leesnaad.
   Draai: node --test test/webmaker-lezen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const maakWeb = require('../server/kern/webmaker');
const maakMarketing = require('../server/kern/marketing');
const maakKanalen = require('../server/opzet/kanalentoegang');
const bronnenDb = require('../server/db');

test.beforeEach(t => {
  t.mock.method(global, 'setInterval', () => ({ unref() {} }));
  t.mock.method(bronnenDb, 'boekingenVanZaak', () => []);
  t.mock.method(bronnenDb, 'ordersVanZaak', () => []);
});

function wereld(begin = {}) {
  const db = { data: structuredClone(begin) };
  let saves = 0;
  const save = () => { saves++; };
  const web = maakWeb({ db, save, crypto });
  const { zaakKanalen } = maakKanalen({ db: () => db, webmaker: () => web });
  const marketing = maakMarketing({ db, save,
    web: { stand: code => zaakKanalen.vindbaarheid(code) },
    cijfers: (code, dag) => zaakKanalen.dagcijfers(code, dag) });
  return { db, web, zaakKanalen, marketing, saves: () => saves };
}

function ongewijzigd(w, doe) {
  const voor = structuredClone(w.db.data), bytes = JSON.stringify(w.db.data);
  const bron = w.db.data.ledenSites, lijst = bron && bron.lijst, fotos = bron && bron.fotos;
  const saves = w.saves();
  const r = doe();
  assert.deepEqual(w.db.data, voor, 'ook mutable brondata blijft inhoudelijk gelijk');
  assert.equal(JSON.stringify(w.db.data), bytes, 'lezen schrijft of normaliseert geen veld');
  assert.equal(w.db.data.ledenSites, bron, 'de bron is niet vervangen');
  if (bron && typeof bron === 'object') {
    assert.equal(bron.lijst, lijst, 'de lijst is niet vervangen');
    assert.equal(bron.fotos, fotos, 'fotos wordt niet aangemaakt of vervangen');
  }
  assert.equal(w.saves(), saves, 'geen save vanuit deze lezing');
  return r;
}

const legeBronnen = [
  ['ontbrekende bron', {}],
  ['null bron', { ledenSites: null }],
  ['ongeldige bron', { ledenSites: 'bewaarde beschadiging' }],
  ['array als bron', { ledenSites: [{ legacy: 'behouden' }] }],
  ['ontbrekende lijst', { ledenSites: { legacy: 'behouden' } }],
  ['lege lijst zonder fotos', { ledenSites: { lijst: [] } }],
  ['ongeldige lijst met legacy', { ledenSites: { lijst: 'kapot', fotos: 'ook kapot',
    vindbaar: { leeg: { sertraline: 99 }, sites: {} }, legacy: { bewaren: true } } }]
];

for (const [naam, begin] of legeBronnen) test('Webmaker: ' + naam + ' blijft bij elke lezing onaangeroerd', () => {
  const lezers = [
    w => assert.deepEqual(w.web.mijn('zaak:A'), []),
    w => assert.equal(w.web.haal('zaak:A', 'onbekend'), null),
    w => assert.equal(w.web.cijfers('zaak:A', 'onbekend').status, 404),
    w => assert.deepEqual(w.web.webOverzicht(), { sites: 0, online: 0, zakelijk: 0, bezoeken: 0, top: [] }),
    w => assert.equal(w.web.vindbaar.van('onbekend'), null),
    w => assert.deepEqual(w.web.vindbaar.verschenen('onbekend'), []),
    w => assert.deepEqual(w.zaakKanalen.vindbaarheid('A'), { site: null }),
    w => assert.deepEqual(w.zaakKanalen.dagcijfers('A', '2026-12-19'), { binnen: 0, mall: 0, berichten: 0, omzet: 0, site: null }),
    w => assert.equal(w.marketing.vindbaar.lees('A').site, null),
    w => assert.match(w.marketing.ochtend.lees('A').regels.find(r => r.id === 'bereik').tekst, /nog geen website/)
  ];
  // Elke ingang krijgt een verse bron: een eerdere lezing kan de fout niet verbergen.
  for (const lees of lezers) {
    const w = wereld(begin);
    assert.deepEqual(w.db.data, begin, 'ook de samenstelling maakt niets aan');
    ongewijzigd(w, () => lees(w));
  }
});

function tweeSites() {
  return { ledenSites: {
    lijst: [
      { id: 'a', eigenaar: 'zaak:A', zaakCode: 'A', titel: 'Zeilatelier', adres: 'zeilatelier', online: true, bezoeken: 3,
        blokken: [{ type: 'tekst', tekst: 'Zeilen repareren bij de haven.' }] },
      { id: 'b', eigenaar: 'zaak:B', zaakCode: 'B', titel: 'Pottenbakkerij', adres: 'pottenbakkerij', online: true, bezoeken: 8,
        blokken: [{ type: 'tekst', tekst: 'Keramiek glazuren in eigen oven.' }] }
    ],
    meting: { a: { paginas: { home: 3 }, dagen: { '2026-12-19': 3 }, formulieren: 1 } },
    vindbaar: { sites: { a: { beschrijving: 'Zeilen aan de haven.', trefwoorden: ['zeilen'], verschenen: { '2026-12-19': 4 } } },
      leeg: { sertraline: 99 } },
    legacy: { bewaren: true }
  } };
}

test('Webmaker: eigen rijen en echte marketingprojecties blijven puur zonder fotos', () => {
  const w = wereld(tweeSites());
  const a = w.db.data.ledenSites.lijst[0], b = w.db.data.ledenSites.lijst[1];
  ongewijzigd(w, () => {
    assert.deepEqual(w.web.mijn('zaak:A').map(x => x.id), ['a']);
    assert.equal(w.web.haal('zaak:A', 'a'), a, 'haal geeft exact de levende rij');
    assert.equal(w.web.haal('zaak:B', 'b'), b);
    assert.equal(w.web.haal('zaak:B', 'a'), null);
    assert.equal(w.web.cijfers('zaak:B', 'a').status, 404);
    assert.equal(w.web.cijfers('zaak:A', 'a').cijfers.formulieren, 1);
    const eigen = w.marketing.vindbaar.lees('A'), ander = w.marketing.vindbaar.lees('B');
    assert.equal(eigen.site.titel, 'Zeilatelier');
    assert.deepEqual(eigen.rank, { verschenen: 4, geopend: 3, dagen: [{ dag: '2026-12-19', aantal: 4 }] });
    assert.equal(ander.site.titel, 'Pottenbakkerij');
    assert.equal(ander.rank.verschenen, 0);
    assert.equal(ander.rank.geopend, 0);
    assert.ok(ander.suggesties.some(s => s.term === 'keramiek'));
    assert.equal(JSON.stringify(ander).includes('zeilen'), false);
    assert.equal(JSON.stringify([eigen, ander]).includes('sertraline'), false, 'oude vrije termen worden niet geprojecteerd');
    assert.deepEqual(w.zaakKanalen.dagcijfers('A', '2026-12-19'), { binnen: 0, mall: 0, berichten: 0, omzet: 0, site: { online: true, geopend: 3, verschenen: 4 } });
    assert.equal(w.web.webOverzicht().sites, 2);
  });
  assert.equal(Object.hasOwn(w.db.data.ledenSites, 'fotos'), false);
});

test('Webmaker: beschadigde fotos en tellerregels worden door de leesprojecties niet hersteld', () => {
  const begin = tweeSites();
  begin.ledenSites.fotos = 'niet herstellen bij lezen';
  begin.ledenSites.meting.a = { paginas: 'kapot', dagen: null, formulieren: 2 };
  begin.ledenSites.vindbaar.sites.a.verschenen = null;
  const w = wereld(begin);
  ongewijzigd(w, () => {
    const c = w.web.cijfers('zaak:A', 'a').cijfers;
    assert.deepEqual(c.paginas, []);
    assert.deepEqual(c.dagen, []);
    assert.equal(c.formulieren, 2);
    const r = w.marketing.vindbaar.lees('A');
    assert.equal(r.vindbaar.beschrijving, 'Zeilen aan de haven.');
    assert.equal(r.rank.verschenen, 0);
    assert.equal(r.rank.geopend, 0);
  });
});

test('Webmaker: lezen volgt de actuele bron na vervanging en behoudt haar levende rij', () => {
  const w = wereld();
  ongewijzigd(w, () => assert.deepEqual(w.web.mijn('zaak:A'), []));
  w.db.data.ledenSites = tweeSites().ledenSites;
  const rij = w.db.data.ledenSites.lijst[0];
  ongewijzigd(w, () => {
    assert.equal(w.web.haal('zaak:A', 'a'), rij);
    assert.equal(w.marketing.vindbaar.lees('A').site.titel, 'Zeilatelier');
  });
  rij.titel = 'Actueel Zeilatelier';
  ongewijzigd(w, () => assert.equal(w.marketing.vindbaar.lees('A').site.titel, 'Actueel Zeilatelier'));
});

test('Webmaker: bewaren en publiceren gebruiken na een pure lezing nog de echte bron', () => {
  const w = wereld();
  ongewijzigd(w, () => assert.deepEqual(w.web.mijn('lid:a'), []));
  const bewaard = w.web.bewaar('lid:a', { titel: 'Atelier', blokken: [{ type: 'tekst', tekst: 'Eerste stand.' }] });
  assert.equal(bewaard.ok, true);
  const rij = w.db.data.ledenSites.lijst[0];
  assert.equal(w.web.haal('lid:a', rij.id), rij);
  const voor = w.saves();
  assert.equal(w.web.publiceer('lid:a', rij.id, 'atelier').ok, true);
  assert.equal(w.saves(), voor + 1);
  assert.equal(w.db.data.ledenSites.lijst[0], rij);
  assert.equal(rij.online, true);
  assert.equal(rij.live.blokken[0].tekst, 'Eerste stand.');
  assert.equal(w.web.bewaar('lid:a', { id: rij.id, titel: 'Atelier', blokken: [{ type: 'tekst', tekst: 'Nieuwe stand.' }] }).ok, true);
  const actueel = w.web.haal('lid:a', rij.id);
  assert.equal(actueel, w.db.data.ledenSites.lijst[0]);
  assert.notEqual(actueel, rij, 'bewaren levert de bestaande nieuwe ontwerpstand');
  assert.equal(actueel.live.blokken[0].tekst, 'Eerste stand.', 'bewaren publiceert nog niet');
  assert.equal(w.web.zetLive('lid:a', actueel.id).ok, true);
  assert.equal(actueel.live.blokken[0].tekst, 'Nieuwe stand.');
  assert.equal(w.web.herstel('lid:a', actueel.id, 0).ok, true);
  assert.equal(w.db.data.ledenSites.lijst[0], actueel, 'ook herstel houdt de levende rij');
  assert.equal(actueel.blokken[0].tekst, 'Eerste stand.');
  assert.equal(actueel.live.blokken[0].tekst, 'Nieuwe stand.', 'herstel publiceert evenmin');
  assert.equal(w.web.offline('lid:a', actueel.id).ok, true);
  assert.equal(actueel.online, false);
});

test('Webmaker: vindbaarheid, zoeken, bezoeken en verschuldigde publicatie blijven mutaties', () => {
  const w = wereld(tweeSites());
  const rij = w.web.haal('zaak:A', 'a');
  assert.equal(w.web.vindbaar.zet('a', { beschrijving: 'Vakwerk voor zeilen.', trefwoorden: ['zeilen'] }, 'manager').ok, true);
  assert.equal(Object.hasOwn(w.db.data.ledenSites.vindbaar, 'leeg'), false, 'de echte mutatie ruimt legacy op');
  const verschenen = () => w.web.vindbaar.verschenen('a').reduce((n, d) => n + d.aantal, 0);
  const n = verschenen(), saves = w.saves();
  assert.deepEqual(w.web.zoek('zeilen').map(x => x.adres), ['zeilatelier']);
  assert.equal(verschenen(), n + 1);
  assert.equal(w.saves(), saves + 1, 'de zoekmutatie bewaart nog steeds');
  rij.live = { titel: 'Oude stand', blokken: [] };
  rij.plan = '2020-01-01T00:00:00.000Z';
  ongewijzigd(w, () => {
    w.web.mijn('zaak:A'); w.web.haal('zaak:A', 'a'); w.marketing.vindbaar.lees('A');
    assert.ok(rij.plan, 'alleen lezen voert geen geplande publicatie uit');
  });
  const voorOpen = w.saves();
  assert.equal(w.web.open('zeilatelier', '', 'zaak:A').site.titel, 'Zeilatelier');
  assert.equal(w.saves(), voorOpen + 1);
  assert.equal(rij.plan, undefined, 'open voert de bestaande geplande publicatie wel uit');
  assert.equal(rij.bezoeken, 3, 'het eigen bezoek telt niet');
  assert.equal(w.web.open('zeilatelier', 'contact', 'lid:bezoeker').ok, true);
  assert.equal(rij.bezoeken, 4);
  assert.equal(w.web.cijfers('zaak:A', 'a').cijfers.paginas.find(p => p.slug === 'contact').aantal, 1);
  assert.equal(w.db.data.ledenSites.lijst[0], rij);
});
