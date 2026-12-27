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

/* Elk stuk staat op EEN regel: wat geweigerd werd, wat klaarstaat, wat gepland is en
   wat de klok plaatste of tegenhield. De salon-uitgang speelt hier de PR-klok na. */
test('7. naar buiten, klaargezet, gepland en tegengehouden staan elk op hun eigen regel', () => {
  const stand = {};
  const salon = () => ({ ok: true, gepland: { op: '2027-01-02T09:00:00.000Z' }, uitkomst: 'gepland' });
  salon.stand = (code, v) => stand[v.concept] || null;
  const w = wereld({ salon, rtmail: () => ({ ok: true, klaargezet: true, uitkomst: 'concept in RTMAIL' }), website: () => ({ error: 'vol' }) });
  const goed = (uitgang, concept, extra) => {
    const id = w.balie.voorstel('ZAAK', { soort: uitgang === 'rtmail' ? 'mail' : 'post', uitgang, concept }, 'manager').voorstel.id;
    w.balie.beslis('ZAAK', { id, actie: 'goedkeuren', ...extra }, 'manager', {});
    return id;
  };
  const straks = new Date(klok.nu() + 3 * 86400000).toISOString();
  stand.Gepland = { stand: 'gepland', op: straks };
  stand.Tegen = { stand: 'tegengehouden', op: straks, reden: 'uw Salon staat uit' };
  stand.Geplaatst = { stand: 'geplaatst', op: straks, geplaatstOp: klok.datum().toISOString(), id: 7 };
  for (const c of ['Gepland', 'Tegen', 'Geplaatst']) goed('salon', c, { moment: straks });
  goed('rtmail', 'Onderwerp: Hallo\n\nEen mail.');
  goed('website', '# Kop\n\nTekst');

  const o = w.ochtend.lees('ZAAK');
  assert.equal(regel(o, 'gisteren').aantal, 1, 'alleen de post die de klok plaatste is naar buiten');
  assert.match(regel(o, 'gisteren').items[0].uitkomst, /zoals gepland/);
  assert.match(regel(o, 'klaargezet').tekst, /^Gisteren is 1 concept klaargezet in RTMAIL\. Versturen of publiceren doet u daar zelf\.$/);
  assert.equal(regel(o, 'gepland').aantal, 1);
  assert.ok(regel(o, 'gepland').tekst.endsWith('de eerste op ' + tijdzone.datumIn(new Date(straks)) + '.'));
  assert.deepEqual(regel(o, 'mislukt').items.map((i) => i.reden).sort(), ['niet geplaatst: uw Salon staat uit', 'vol']);
  assert.equal(regel(o, 'wacht').aantal, 0, 'een geweigerd stuk telt niet nog eens als wachtend');
});

const CIJFERS = { site: { geopend: 3, verschenen: 9, online: true }, binnen: 1, mall: 2, berichten: 1, omzet: 12.5 };
const metCijfers = (cijfers) => maakOchtend({ balie: wereld().balie, vandaag: morgen, cijfers }).lees('ZAAK');

test('8. wat er binnenkwam: vier manieren, elk met zijn eigen woord, en niets is ook een antwoord', () => {
  const gevraagd = [];
  const o = metCijfers((code, dag) => { gevraagd.push([code, dag]); return CIJFERS; });
  assert.deepEqual(gevraagd, [['ZAAK', tijdzone.datumIn(klok.datum())]], 'de cijfers van gisteren, een keer');
  assert.equal(regel(o, 'aanvragen').aantal, 4);
  assert.equal(regel(o, 'aanvragen').tekst, 'Gisteren kwam binnen: 1 boeking of bestelling, 2 vragen in de Mall en 1 bericht via uw website.');
  assert.equal(regel(o, 'omzet').tekst, 'Gisteren is er € 12,50 betaald aan boekingen en bestellingen, zonder wat werd terugbetaald.');
  const niets = metCijfers(() => ({ site: null, binnen: 0, mall: 0, berichten: 0, omzet: 0 }));
  assert.equal(regel(niets, 'aanvragen').aantal, 0);
  assert.match(regel(niets, 'aanvragen').tekst, /^Gisteren kwam er niets binnen/);
  assert.match(regel(niets, 'bereik').tekst, /nog geen website/);
});

test('9. de kop belooft niet meer dan hij nakeek: gemeten is "wat wij nakijken", een bron die stuk is blijft onbekend', () => {
  const o = metCijfers(() => CIJFERS);
  assert.equal(o.alles, true);
  assert.equal(o.kop, 'Alles wat wij nakijken, loopt.');
  assert.match(o.nietGeteld.join(' '), /bereik op De Salon/, 'en wat dit huis niet telt staat erbij');
  const stuk = metCijfers(() => { throw new Error('opslag weg'); });
  assert.equal(stuk.alles, false);
  assert.match(stuk.kop, /3 regels zijn nog niet na te kijken/);
  for (const id of ['bereik', 'aanvragen', 'omzet']) assert.match(regel(stuk, id).tekst, /nu niet te lezen\.$/, id);
});

/* Een factuur op betaald zetten gaat nergens heen: het is een regel in de eigen boeken.
   Tot 27 december 2026 stond er "Gisteren ging er 1 stuk naar buiten: uw facturen." */
test('10. een factuur die op betaald is gezet, is niet naar buiten gegaan en krijgt zijn eigen regel', () => {
  const w = wereld({ salon: () => ({ ok: true, uitkomst: 'geplaatst op De Salon' }),
    facturen: (code, v) => (v.factuur.id === 'dicht' ? { error: 'factuur F-dicht staat niet meer open; er is niets gedaan' }
      : { ok: true, uitkomst: 'factuur ' + v.factuur.nummer + ' staat op betaald; terugdraaien kan bij Facturen' }) });
  const goed = (voorstel, intern) => {
    const r = w.balie.voorstel('ZAAK', voorstel, 'manager', intern);
    assert.ok(r.ok, r.error);
    w.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren' }, 'manager', {});
  };
  const afboeking = (id) => goed({ soort: 'afboeking', uitgang: 'facturen', concept: 'Factuur F-' + id + ' op betaald zetten?' }, { factuur: id, nummer: 'F-' + id });

  assert.equal(regel(w.ochtend.lees('ZAAK'), 'afgeboekt'), undefined, 'niets afgeboekt, dan ook geen regel');
  afboeking('1');
  let o = w.ochtend.lees('ZAAK');
  assert.deepEqual([regel(o, 'gisteren').aantal, regel(o, 'gisteren').tekst, regel(o, 'gisteren').items],
    [0, 'Gisteren ging er niets via de balie naar buiten.', []]);
  assert.deepEqual([regel(o, 'afgeboekt').aantal, regel(o, 'afgeboekt').tekst], [1, 'Gisteren is 1 factuur via de balie op betaald gezet.']);

  afboeking('2');
  afboeking('dicht');
  goed({ soort: 'post', uitgang: 'salon', concept: 'Een post' });
  o = w.ochtend.lees('ZAAK');
  assert.equal(regel(o, 'gisteren').tekst, 'Gisteren ging er 1 stuk naar buiten: De Salon.');
  assert.equal(regel(o, 'afgeboekt').tekst, 'Gisteren zijn 2 facturen via de balie op betaald gezet.', 'de geweigerde afboeking telt niet mee');
  assert.equal(regel(o, 'mislukt').aantal, 1);
  assert.equal(regel(maakOchtend({ balie: w.balie }).lees('ZAAK'), 'afgeboekt'), undefined, 'wat vandaag is afgeboekt, is niet van gisteren');
});
