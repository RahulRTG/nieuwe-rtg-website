/* De marketingochtend (server/kern/marketing/ochtend.js, MARKETING.md par. 1.3).
   Deze toets houdt de drie regels uit de kop vast:
     - de ochtend schrijft niets en schept niets in de opslag;
     - "alles loopt" komt er niet zolang een regel niet gemeten is: wat nog niet
       is aangesloten staat als `onbekend`, nooit als een nul;
     - een goedgekeurd voorstel dat niet aankwam vraagt aandacht, en een
       concept voor extern is geen mislukking maar "zelf te plaatsen".
   "Gisteren" wordt vastgezet door de ochtend een dag vooruit te laten kijken:
   wat vandaag besloten wordt, is voor die ochtend gisteren.
   Draai: node --test test/marketing-ochtend.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');
const klok = require('../server/lib/klok');
const maakBalie = require('../server/kern/marketing/balie');
const maakDossier = require('../server/kern/marketing/dossier');
const maakJournaal = require('../server/kern/marketing/journaal');
const maakOchtend = require('../server/kern/marketing/ochtend');
const keten = require('../server/lib/keten');

const DOSSIER = { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon', 'website', 'rtmail', 'extern'] };
const morgen = () => tijdzone.plusDagen(tijdzone.datumIn(klok.datum()), 1);

function wereld(uitgangen) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  let saves = 0;
  const save = () => { saves++; };
  const journaal = maakJournaal({ db, keten });
  const dossier = maakDossier({ db, save, journaal });
  const balie = maakBalie({ db, save, dossier, uitgangen, journaal });
  const ochtend = maakOchtend({ balie, vandaag: morgen });
  dossier.zet('ZAAK', DOSSIER, 'manager');
  return { db, balie, ochtend, saves: () => saves };
}
const regel = (o, id) => o.regels.find((r) => r.id === id);

test('1. de ochtend schrijft niets en schept niets', () => {
  const w = wereld();
  const voor = JSON.stringify(w.db.data), s = w.saves();
  w.ochtend.lees('ZAAK');
  w.ochtend.lees('ANDERE');
  assert.equal(JSON.stringify(w.db.data), voor);
  assert.equal(w.saves(), s);
});

test('2. zonder aansluiting van bereik, aanvragen en omzet zegt hij nooit "alles loopt"', () => {
  const o = wereld().ochtend.lees('ZAAK');
  assert.equal(o.alles, false);
  assert.doesNotMatch(o.kop, /^Alles loopt/);
  assert.match(o.kop, /nog niet na te kijken/);
  for (const id of ['bereik', 'aanvragen', 'omzet']) {
    const r = regel(o, id);
    assert.equal(r.graad, 'onbekend', id);
    assert.equal(r.aantal, undefined, id + ' draagt geen getal dat niemand telde');
  }
  assert.equal(regel(o, 'wacht').aantal, 0);
  assert.equal(regel(o, 'journaal').graad, 'gemeten');
});

test('3. wat wacht vraagt aandacht, met de dag van het oudste voorstel', () => {
  const w = wereld();
  w.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Een' }, 'manager');
  w.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Twee' }, 'manager');
  const o = w.ochtend.lees('ZAAK');
  const r = regel(o, 'wacht');
  assert.equal(r.aantal, 2);
  assert.equal(r.aandacht, true);
  assert.match(r.tekst, new RegExp(tijdzone.datumIn(klok.datum())));
  assert.match(o.kop, /aandacht/);
});

test('4. gisteren: uitgevoerd telt als buiten, niet aangekomen vraagt aandacht, extern is zelf plaatsen', () => {
  const w = wereld({ salon: () => ({ ok: true, uitkomst: 'geplaatst op De Salon' }), website: () => ({ error: 'de zaak heeft nog geen site' }) });
  const neem = (uitgang, concept) => w.balie.voorstel('ZAAK', { soort: 'post', uitgang, concept }, 'manager').voorstel.id;
  for (const [u, c] of [['salon', 'Salon'], ['website', 'Site'], ['extern', 'Extern']]) w.balie.beslis('ZAAK', { id: neem(u, c), actie: 'goedkeuren' }, 'manager', {});
  w.balie.beslis('ZAAK', { id: neem('rtmail', 'Weg'), actie: 'afwijzen' }, 'manager', {});
  const o = w.ochtend.lees('ZAAK');
  assert.equal(regel(o, 'gisteren').aantal, 1);
  assert.deepEqual(regel(o, 'gisteren').items.map((i) => i.uitgang), ['salon']);
  const mis = regel(o, 'mislukt');
  assert.equal(mis.aantal, 1);
  assert.equal(mis.aandacht, true);
  assert.equal(mis.items[0].reden, 'de zaak heeft nog geen site');
  assert.equal(regel(o, 'zelf').aantal, 1);
  assert.equal(regel(o, 'afgewezen').aantal, 1);
  assert.equal(regel(o, 'wacht').aantal, 0);
});

test('5. wat vandaag besloten is, telt de ochtend van vandaag niet als gisteren', () => {
  const w = wereld({ salon: () => ({ ok: true, uitkomst: 'geplaatst' }) });
  const id = w.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Nu' }, 'manager').voorstel.id;
  w.balie.beslis('ZAAK', { id, actie: 'goedkeuren' }, 'manager', {});
  const vandaag = maakOchtend({ balie: w.balie }).lees('ZAAK');
  assert.equal(regel(vandaag, 'gisteren').aantal, 0);
});

test('6. een gebroken journaal vraagt aandacht', () => {
  const w = wereld();
  w.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Een' }, 'manager');
  const rij = w.db.data.marketingjournaal.ZAAK;
  rij[0].wat = { soort: 'vervalst' };
  const r = regel(w.ochtend.lees('ZAAK'), 'journaal');
  assert.equal(r.aandacht, true);
  assert.match(r.tekst, /klopt niet/);
});
