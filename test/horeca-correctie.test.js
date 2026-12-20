/* DE CORRECTIE OP EEN REKENINGREGEL (kern/horeca/correctie.js).

   Wat hier wordt vastgehouden is de reparatie van een DOOD SPOOR: wie een regel
   van de rekening haalde waar de keuken al aan begonnen was, werd verwezen naar
   "derving" -- en die bestaat alleen in de kassa, op losse items, zonder
   rekening. De melding stuurde je naar een deur die er niet was.

   De keten zelf draait in scripts/tafelproef.js (schakels 9-11 en drie
   storingen). Dit bestand toetst de rekenkern eromheen, want die is met een
   nagebootste rekening veel scherper te ondervragen dan via HTTP: wat gebeurt
   er met de totalen, wat blijft er staan, en wat wordt er NIET gedaan.

   Draai los: node --test test/horeca-correctie.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

/* De echte rekenkern, met een lege database eronder: kern/horeca.js heeft
   alleen db/save nodig voor de opslag, en regelSom/totaal rekenen zonder. */
const horecaKern = require('../server/kern/horeca');
const db = { data: {} };
const horeca = horecaKern({ db, save: () => {}, crypto: require('crypto'),
  schoon: (v, n) => String(v == null ? '' : v).slice(0, n || 200) });
const maakCorrectie = require('../server/kern/horeca/correctie');
const C = maakCorrectie({ horeca, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200) });

const regel = (id, centen, aantal = 1, stand = 'besteld') =>
  ({ id, itemId: 'm1', naam: 'Gerecht ' + id, aantal, centen, gang: 0, stand });
const rekening = (regels, betalingen = []) =>
  ({ id: 'r1', status: 'open', regels, kortingen: [], betalingen, fooiCenten: 0 });

test('1. een correctie eist een grond uit de lijst en een reden', () => {
  const r = rekening([regel('a', 1600)]);
  assert.equal(C.corrigeer(r, { regelId: 'a', reden: 'koud' }).status, 400, 'zonder grond');
  assert.equal(C.corrigeer(r, { regelId: 'a', grond: 'verzonnen', reden: 'koud' }).status, 400, 'grond buiten de lijst');
  assert.equal(C.corrigeer(r, { regelId: 'a', grond: 'breuk' }).status, 400, 'zonder reden');
  assert.equal(C.corrigeer(r, { regelId: 'zz', grond: 'breuk', reden: 'x' }).status, 404, 'onbekende regel');
  assert.equal(r.regels[0].gecorrigeerd, undefined, 'geen van de mislukte pogingen heeft iets aangeraakt');
});

test('2. de regel BLIJFT staan en telt nul -- hij verdampt niet', () => {
  const r = rekening([regel('a', 1600), regel('b', 900)]);
  assert.equal(horeca.totaal(r).bruto, 2500);
  const uit = C.corrigeer(r, { regelId: 'a', grond: 'verkeerd-bereid', reden: 'koud geserveerd', door: 'Iemand' });
  assert.ok(uit.ok);
  assert.equal(r.regels.length, 2, 'de regel is weggehaald in plaats van gemarkeerd');
  assert.ok(r.regels[0].gecorrigeerd, 'de regel draagt de correctie niet');
  assert.equal(horeca.totaal(r).bruto, 900, 'de gecorrigeerde regel telt nog mee');
});

test('3. de somcontrole blijft kloppen bij splitsen -- daarom staat de nul in regelSom', () => {
  /* Zou de correctielaag zelf bedragen aftrekken, dan zou controleerSom() bij
     het splitsen van een tafel uiteenlopen met de totalen (LAT.md regel 4). */
  const r = rekening([regel('a', 1600), regel('b', 900)]);
  C.corrigeer(r, { regelId: 'a', grond: 'breuk', reden: 'gevallen' });
  const deelA = rekening([r.regels[0]]);
  const deelB = rekening([r.regels[1]]);
  assert.equal(horeca.controleerSom([r], [deelA, deelB]), true,
    'na een correctie sluit de som van de delen niet meer op het geheel');
});

test('4. het bedrag wordt BEVROREN op het moment van corrigeren', () => {
  const r = rekening([regel('a', 1600, 2)]);
  const uit = C.corrigeer(r, { regelId: 'a', grond: 'breuk', reden: 'gevallen' });
  assert.equal(uit.correctie.centen, 3200, '2 x 1600');
  r.regels[0].centen = 9999;                       // de kaart verandert later
  assert.equal(r.regels[0].gecorrigeerd.centen, 3200, 'de correctie rekent mee met een nieuwe prijs');
});

test('5. is er nog niet betaald, dan is er geen teruggave -- alleen minder te betalen', () => {
  const r = rekening([regel('a', 1600), regel('b', 900)]);
  const uit = C.corrigeer(r, { regelId: 'a', grond: 'niet-gebracht', reden: 'nooit gekomen' });
  assert.equal(uit.correctie.teruggave, null);
  assert.equal(horeca.totaal(r).teBetalen, 900);
});

test('6. is er AL betaald, dan ontstaat een teruggaveRECHT dat niet is uitgevoerd', () => {
  const r = rekening([regel('a', 1600), regel('b', 900)], [{ wijze: 'pin', centen: 2500 }]);
  const uit = C.corrigeer(r, { regelId: 'a', grond: 'niet-gebracht', reden: 'nooit gekomen' });
  assert.equal(uit.correctie.teruggave.centen, 1600);
  assert.equal(uit.correctie.teruggave.uitgevoerd, false,
    'een klaargezet bedrag mag er nooit uitzien als een uitbetaald bedrag');
  assert.match(uit.correctie.teruggave.let, /mens|medewerker/i, 'de teruggave zegt niet dat een mens hem uitvoert');
  /* De invariant uit de kop: wat er te veel binnen is, is precies de teruggave. */
  assert.equal(horeca.openstaand(r), -uit.correctie.teruggave.centen);
});

test('7. deels betaald: de teruggave is nooit meer dan het teveel', () => {
  /* 2500 op de bon, 1000 aanbetaald, en er gaat voor 1600 mis. Er is dan niets
     te veel betaald boven wat er nog staat: 900 blijft openstaan. */
  const r = rekening([regel('a', 1600), regel('b', 900)], [{ wijze: 'pin', centen: 1000 }]);
  const uit = C.corrigeer(r, { regelId: 'a', grond: 'breuk', reden: 'gevallen' });
  assert.equal(uit.correctie.teruggave.centen, 100, '1000 betaald, 900 te betalen -> 100 te veel');
  assert.equal(horeca.openstaand(r), -100);
});

test('8. dezelfde regel twee keer corrigeren kan niet', () => {
  const r = rekening([regel('a', 1600)]);
  assert.ok(C.corrigeer(r, { regelId: 'a', grond: 'breuk', reden: 'een' }).ok);
  const twee = C.corrigeer(r, { regelId: 'a', grond: 'breuk', reden: 'twee' });
  assert.equal(twee.status, 409);
  assert.equal(horeca.totaal(r).bruto, 0, 'de rekening is twee keer gezakt voor hetzelfde gerecht');
  assert.equal(r.correcties.length, 1);
});

test('9. wat de gast leest, draagt geen medewerkersnaam', () => {
  const r = rekening([regel('a', 1600)]);
  C.corrigeer(r, { regelId: 'a', grond: 'verkeerd-bereid', reden: 'koud', door: 'Sanne' });
  const voor = C.voorGast(r);
  assert.equal(voor.length, 1);
  assert.ok(voor[0].grondLabel && voor[0].reden, 'de gast hoort te lezen wat er misging');
  assert.equal(voor[0].door, undefined, 'de naam van de medewerker gaat mee naar de gast (HORECA.md: geen ranglijst)');
  assert.doesNotMatch(JSON.stringify(voor), /Sanne/);
});

test('10. de gronden zijn een gesloten lijst, en elke grond zegt wie hem meldt', () => {
  assert.ok(C.GRONDEN.length >= 4);
  for (const g of C.GRONDEN) {
    assert.ok(['gast', 'zaak'].includes(g.wie), g.id + ': onbekende kant');
    assert.ok(g.label && g.wat && g.wat.length > 20, g.id + ': geen uitleg');
  }
  const ids = C.GRONDEN.map(g => g.id);
  assert.equal(new Set(ids).size, ids.length, 'dubbele grond-id');
});

test('11. wat deze laag NIET doet, staat in de code en niet alleen in een document', () => {
  assert.ok(C.NIET_GEBOUWD['automatisch-terugboeken'], 'de belangrijkste grens ontbreekt');
  assert.match(C.NIET_GEBOUWD['automatisch-terugboeken'], /GELD\.md/);
  for (const [k, v] of Object.entries(C.NIET_GEBOUWD))
    assert.ok(v.length > 40, k + ': de reden is te kort om een grens te zijn');
});

test('12. de correctielaag verplaatst zelf geen geld', () => {
  const bron = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'server', 'kern', 'horeca', 'correctie.js'), 'utf8');
  assert.doesNotMatch(bron, /require\(.*kern\/pay/,
    'deze laag raakt de betaalpoort aan; een uitkomst hoort te worden KLAARGEZET (GELD.md par. 3)');
  assert.doesNotMatch(bron, /betalingen\.push|betalingen\s*=\s*\[/,
    'deze laag schrijft in de betalingen van een rekening');
});

test('Diner: alleen een geslaagde correctie maakt een bewaarde afspraak ongeldig', () => {
  const r = rekening([regel('a', 1000), regel('b', 1000)]);
  const afspraak = { wijze: 'persoon', teBetalen: 2000,
    delen: [{ nr: 1, centen: 1200 }, { nr: 2, centen: 800 }], door: 'Manager' };
  r.verdeling = afspraak;
  const voor = structuredClone(r);
  assert.equal(C.corrigeer(r, { regelId: 'a', grond: 'verzonnen', reden: 'Niet geleverd' }).status, 400);
  assert.deepEqual(r, voor, 'een afgewezen correctie bewaart ook de bestaande verdeling');

  assert.ok(C.corrigeer(r, { regelId: 'a', grond: 'niet-gebracht', reden: 'Niet geleverd' }).ok);
  assert.equal(r.verdeling, null, 'de oude bedragen vragen een nieuwe afspraak');
  assert.deepEqual(afspraak, voor.verdeling, 'de oorspronkelijke afspraak wordt niet stil herberekend');
  assert.equal(horeca.totaal(r).teBetalen, 1000);
});

/* DIN-KAS: de onafhankelijke bedragen staan expliciet in de voorbeelden.
   De werkelijke rekening wordt daarna door horeca.totaal/openstaand gelezen;
   deze proef introduceert geen eigen kortings- of fooirekenaar. */
for (const geval of [
  { naam: 'procentkorting geeft het werkelijk teveel betaalde terug',
    korting: { procent: 10 }, fooi: 0, betaald: 1800, voor: 1800, na: 900, recht: 900 },
  { naam: 'vaste korting blijft meetellen bij een deelbetaling',
    korting: { centen: 500 }, fooi: 0, betaald: 1000, voor: 1500, na: 500, recht: 500 },
  { naam: 'expliciete fooi maakt een open restant niet tot teruggaverecht',
    korting: null, fooi: 600, betaald: 1500, voor: 2600, na: 1600, recht: 0 }
]) {
  test('Diner: ' + geval.naam, () => {
    const r = rekening([regel('a', 1000), regel('b', 1000)],
      [{ id: 'p1', wijze: 'pin', centen: geval.betaald }]);
    r.kortingen = geval.korting ? [{ ...geval.korting, reden: 'Afgesproken korting' }] : [];
    r.fooiCenten = geval.fooi;
    if (geval.betaald === geval.voor) r.status = 'betaald';
    assert.equal(horeca.totaal(r).teBetalen, geval.voor, 'de opstelling heeft de afgesproken horecasom');
    const betalingen = structuredClone(r.betalingen);
    const uit = C.corrigeer(r, { regelId: 'a', grond: 'niet-gebracht', reden: 'Gerecht niet ontvangen', door: 'Manager' });
    assert.ok(uit.ok);
    assert.equal(horeca.totaal(r).teBetalen, geval.na);
    assert.equal(horeca.openstaand(r), geval.na - geval.betaald);
    assert.equal(uit.correctie.teruggave?.centen || 0, geval.recht,
      'het recht volgt het teveel ontvangen na korting en fooi');
    if (geval.recht) assert.equal(uit.correctie.teruggave.uitgevoerd, false);
    else assert.equal(uit.correctie.teruggave, null);
    assert.deepEqual(r.betalingen, betalingen, 'corrigeren voert geen betaling of terugbetaling uit');
    assert.equal(r.terugbetalingen, undefined);
    assert.equal(r.fooiCenten, geval.fooi, 'de expliciete fooi blijft staan');
    assert.deepEqual(r.regels.map(x => x.id), ['a', 'b'], 'de oorspronkelijke regels blijven vindbaar');
  });
}

for (const uitgevoerd of [0, 300, 900]) {
  test('Diner: een volgend recht telt eerdere rechten met ' + uitgevoerd + ' cent uitgevoerd niet opnieuw', () => {
    /* Geldige bewaarde voorgeschiedenis: drie gerechten van 1000, 10% korting,
       2700 betaald. Het eerste gerecht is al gecorrigeerd: 1800 te betalen en
       een recht van 900. Dit is invoerhistorie, geen achteraf aangepast resultaat
       van de correctie die we hier toetsen. */
    const oud = { id: 'c-oud', regelId: 'a', centen: 1000,
      teruggave: { centen: 900, uitgevoerd: uitgevoerd === 900 } };
    const r = rekening([Object.assign(regel('a', 1000), { gecorrigeerd: oud }),
      regel('b', 1000), regel('c', 1000)], [{ id: 'p1', wijze: 'online', waarheidId: 'W-oud', centen: 2700 }]);
    r.status = 'betaald';
    r.kortingen = [{ procent: 10, reden: 'Afgesproken korting' }];
    r.correcties = [oud];
    r.terugbetalingen = uitgevoerd ? [{ id: 't-oud', correctieId: oud.id,
      betalingId: 'p1', wijze: 'online', waarheidId: 'W-oud', centen: uitgevoerd, stand: 'uitgevoerd' }] : [];
    if (uitgevoerd === 300) r.terugbetalingen.push({ id: 't-wacht', correctieId: oud.id,
      betalingId: 'p1', wijze: 'online', waarheidId: 'W-oud', centen: 200, stand: 'bij-provider' });
    assert.equal(horeca.totaal(r).teBetalen, 1800);
    assert.equal(horeca.totaal(r).betaald, 2700 - uitgevoerd);
    assert.equal(horeca.openstaand(r), uitgevoerd - 900, 'alleen uitgevoerde delen verlagen het teveel');
    const historie = structuredClone({ oud, betalingen: r.betalingen, terugbetalingen: r.terugbetalingen });

    const uit = C.corrigeer(r, { regelId: 'b', grond: 'niet-gebracht', reden: 'Ook het tweede gerecht ontbreekt' });
    assert.ok(uit.ok);
    assert.equal(horeca.totaal(r).teBetalen, 900);
    assert.equal(uit.correctie.teruggave?.centen, 900, 'alleen het extra teveel van deze correctie wordt nieuw recht');
    assert.equal(uit.correctie.teruggave.uitgevoerd, false);
    const openRechten = r.correcties.reduce((som, c) => som + (c.teruggave?.centen || 0) -
      r.terugbetalingen.filter(t => t.correctieId === c.id && t.stand === 'uitgevoerd')
        .reduce((n, t) => n + t.centen, 0), 0);
    assert.equal(openRechten, 1800 - uitgevoerd);
    assert.equal(openRechten, -horeca.openstaand(r), 'oude open delen en het nieuwe recht sluiten samen op de rekening');
    assert.deepEqual({ oud, betalingen: r.betalingen, terugbetalingen: r.terugbetalingen }, historie,
      'de nieuwe correctie herschrijft eerdere rechten of retouruitkomsten niet');
    assert.deepEqual(r.correcties[0], historie.oud, 'het eerdere recht blijft ongewijzigd in de correctielijst');
    assert.deepEqual(r.regels.find(x => x.id === 'a').gecorrigeerd, historie.oud,
      'de bewaarde correctiemarkering op de oorspronkelijke regel blijft ongewijzigd');
    assert.deepEqual(r.regels.map(x => x.id), ['a', 'b', 'c']);
    assert.equal(r.correcties.length, 2);
  });
}
