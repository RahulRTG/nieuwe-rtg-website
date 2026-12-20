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

test('4. gisteren: geplaatst telt als buiten, niet aangekomen vraagt aandacht, extern is zelf plaatsen', () => {
  const w = wereld({ salon: () => ({ ok: true, afhandeling: 'geplaatst', uitkomst: 'geplaatst op De Salon' }), website: () => ({ error: 'de zaak heeft nog geen site' }) });
  const neem = (uitgang, concept) => w.balie.voorstel('ZAAK', { soort: 'post', uitgang, concept }, 'manager').voorstel;
  for (const [u, c] of [['salon', 'Salon'], ['website', 'Site'], ['extern', 'Extern']]) {
    const v = neem(u, c);
    w.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager', {});
  }
  w.balie.beslis('ZAAK', { id: neem('rtmail', 'Weg').id, actie: 'afwijzen' }, 'manager', {});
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
  const w = wereld({ salon: () => ({ ok: true, afhandeling: 'geplaatst', uitkomst: 'geplaatst' }) });
  const v = w.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'salon', concept: 'Nu' }, 'manager').voorstel;
  w.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager', {});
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

test('Marketing: conceptopslag telt niet als gepubliceerde post of bezorgde draaiboekmail', () => {
  /* De echte kanaaladapter en domeineigenaren, met opslag alleen in geheugen.
     Route-montage en seintjes zijn stil; er is geen extern verzendkanaal. */
  const crypto = require('node:crypto');
  const zaak = { code: 'ZAAK', name: 'Proefzaak', city: 'Utrecht' };
  const db = { data: { suppliers: [zaak], posts: [] } };
  let saves = 0;
  const save = () => { saves++; };
  const rtmail = require('../server/kern/rtmail')({ db, save, crypto, integriteitSleutel: Buffer.alloc(32, 1) });
  const schrijf = require('../server/kern/rtmail-schrijf')({ db, save, crypto, rtmail });
  const web = require('../server/kern/webmaker')({ db, save, crypto });
  const site = web.bewaar('zaak:ZAAK', { titel: 'Proefzaak', online: false, blokken: [] }, { zaakCode: 'ZAAK' });
  assert.ok(site.ok);
  const { zaakKanalen } = require('../server/opzet/kanalentoegang')({ rtmail: () => rtmail,
    rtmailSchrijf: () => schrijf, webmaker: () => web });
  const stil = () => {};
  const salon = require('../server/routes/supplier/salon/publiceren')({ db, save,
    app: { post: stil }, express: { json: () => stil }, talen: { taalVan: () => 'nl' },
    salonZaak: { salon: { kap: stil } }, logActivity: stil, salonNaarVolgers: stil,
    broadcastSync: stil, sseToOffice: stil }, stil);
  const uitgangen = require('../server/routes/supplier/marketing-uitgangen')({ zaakKanalen },
    { salon: { klaar: () => null, plaats: salon.plaats, toetsTekst: salon.toetsTekst } });
  const m = require('../server/kern/marketing')({ db, save, uitgangen, klanten: () => [] });
  m.dossier.zet('ZAAK', DOSSIER, 'manager');
  m.aanmelding.zet('ZAAK', 'proefgenoot', true);
  const maak = (soort, uitgang, concept) => m.balie.voorstel('ZAAK', { soort, uitgang, concept }, 'manager').voorstel;
  const post = maak('post', 'salon', 'Het wintermenu is er.');
  const mail = maak('mail', 'rtmail', 'Onderwerp: Nog een concept\n\nDit staat alleen klaar.');
  const pagina = maak('pagina', 'website', '# Conceptpagina\n\nDit staat nog niet online.');
  const draaiboek = m.draaiboeken.start('ZAAK', { draaiboek: 'nurture', onderwerp: 'Een bezorgd bericht', kern: 'Onze nieuwe kaart.' }, 'manager').voorstel;
  for (const v of [post, mail, pagina, draaiboek]) {
    const r = m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager',
      { supplier: zaak, actor: { name: 'Manager' } });
    assert.ok(r.ok);
    assert.equal(r.voorstel.uitgevoerd, true, r.voorstel.uitgangReden);
  }
  assert.deepEqual(db.data.posts.map(p => p.text), ['Het wintermenu is er.']);
  assert.deepEqual(schrijf.concepten('zaak@partner.rtg').map(c => [c.tekst, c.naar]), [['Dit staat alleen klaar.', '']]);
  const bewaard = web.haal('zaak:ZAAK', site.design.id);
  assert.equal(bewaard.online, false);
  assert.deepEqual(bewaard.blokken.map(b => b.tekst), ['Conceptpagina', 'Dit staat nog niet online.']);
  assert.deepEqual(rtmail.postvak('proefgenoot').map(p => p.onderwerp), ['Een bezorgd bericht']);
  assert.deepEqual([post, mail, pagina, draaiboek].map(v => v.afhandeling), ['geplaatst', 'concept', 'concept', 'bezorgd']);
  const voor = JSON.stringify(db.data), savesVoor = saves;
  const o = maakOchtend({ balie: m.balie, vandaag: morgen }).lees('ZAAK');
  assert.equal(JSON.stringify(db.data), voor, 'de ochtend blijft een lezing');
  assert.equal(saves, savesVoor);
  assert.deepEqual(regel(o, 'gisteren').items.map(x => x.id).sort(), [post.id, draaiboek.id].sort(),
    'alleen de werkelijk geplaatste post en bezorgde mail gingen naar buiten');
  assert.equal(regel(o, 'gisteren').aantal, 2);
  assert.deepEqual(regel(o, 'klaargezet').items.map(x => x.id).sort(), [mail.id, pagina.id].sort());
  assert.equal(regel(o, 'mislukt').aantal, 0, 'een opgeslagen concept is ook geen mislukte verzending');
  const zonderWoorden = maakOchtend({ vandaag: morgen, balie: { lijst(code) {
    const lijst = m.balie.lijst(code);
    return { ...lijst, voorstellen: lijst.voorstellen.map(v => ({ ...v, uitkomst: 'Afgehandeld.' })) };
  } } }).lees('ZAAK');
  assert.deepEqual(regel(zonderWoorden, 'gisteren').items.map(x => x.id).sort(), [post.id, draaiboek.id].sort(),
    'de feitelijke afhandeling hangt niet af van woorden in de toelichting');
});

test('Marketing: oude of onbekende afhandeling bewijst geen publicatie', () => {
  const voorstellen = [
    { id: 'oud', uitgang: 'salon', status: 'goedgekeurd', uitgevoerd: true,
      uitkomst: 'geplaatst op De Salon', besluit: { op: '2026-12-19T12:00:00Z' } },
    { id: 'onbekend', uitgang: 'rtmail', status: 'goedgekeurd', uitgevoerd: true, afhandeling: 'verzonnen',
      uitkomst: 'verstuurd via RTMAIL', besluit: { op: '2026-12-19T12:00:00Z' } }
  ];
  const voor = structuredClone(voorstellen);
  const o = maakOchtend({ vandaag: () => '2026-12-20', balie: { lijst: () => ({ voorstellen }) } }).lees('ZAAK');
  assert.equal(regel(o, 'gisteren').aantal, 0);
  assert.equal(regel(o, 'gisteren').graad, 'onbekend');
  assert.match(regel(o, 'gisteren').tekst, /geen publicatie of verzending bevestigd/);
  assert.equal(regel(o, 'uitkomst-onbekend').aantal, 2);
  assert.equal(regel(o, 'uitkomst-onbekend').aandacht, true);
  assert.equal(regel(o, 'mislukt').aantal, 0, 'onbekend is ook geen bewezen mislukking');
  assert.equal(o.alles, false);
  assert.deepEqual(voorstellen, voor, 'oude records worden niet alsnog tot bewijs herschreven');
});
