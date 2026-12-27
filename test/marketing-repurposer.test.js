/* De Repurposer van het marketingteam (server/kern/marketing/hergebruik.js,
   MARKETING.md par. 4 stap 6). Deze toets houdt vast:
     - alleen een GOEDGEKEURD stuk wordt hergebruikt;
     - het wordt voorstellen voor de ANDERE uitgangen van het dossier, en
       verder niets: er gaat niets de deur uit en niets wordt vanzelf
       goedgekeurd;
     - extern krijgt twee varianten binnen hun lengte, zonder koppeling;
     - een stuk wordt per uitgang één keer hergebruikt, tenzij dat voorstel
       werd afgewezen;
     - de huisregels gelden voor elk afgeleid concept opnieuw.
   Draai: node --test test/marketing-repurposer.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const H = require('../server/kern/marketing/hergebruik');

const DOSSIER = {
  versie: 0,
  voice: { aanspreekvorm: 'u', welWoorden: [], nietWoorden: ['goedkoop'], voorbeelden: [] },
  regels: [], publiek: 'Gasten.', uitgangen: ['salon', 'website', 'rtmail', 'extern']
};

function wereld() {
  const db = { data: { suppliers: [{ code: 'ZAAK' }], posts: [], rtmail: { berichten: [] } } };
  const gedaan = [];
  const uit = (naam) => (code, v) => { gedaan.push([naam, v.id]); return { ok: true, uitkomst: naam }; };
  const m = maak({ db, save: () => {}, uitgangen: { salon: uit('salon'), website: uit('website'), rtmail: uit('rtmail') } });
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  return { db, m, gedaan };
}

async function goedgekeurdePost(m, kern, uitgang = 'salon') {
  const r = await m.agents.schrijf('ZAAK', { agent: uitgang === 'salon' ? 'post' : 'pagina', uitgang, onderwerp: 'Het najaarsmenu', kern: kern || 'Vanaf vrijdag serveren wij wild uit de streek.' }, 'mgr');
  assert.equal(m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren' }, 'mgr').ok, true);
  return r.voorstel.id;
}

test('1. een stuk dat nog wacht of is afgewezen wordt niet hergebruikt', async () => {
  const { m } = wereld();
  const r = await m.agents.schrijf('ZAAK', { agent: 'post', uitgang: 'salon', onderwerp: 'A', kern: 'B' }, 'mgr');
  assert.equal(m.repurposer.hergebruik('ZAAK', { id: r.voorstel.id }, 'mgr').status, 409);
  m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'afwijzen' }, 'mgr');
  assert.equal(m.repurposer.hergebruik('ZAAK', { id: r.voorstel.id }, 'mgr').status, 409);
  assert.equal(m.repurposer.hergebruik('ZAAK', { id: 'bestaat-niet' }, 'mgr').status, 404);
});

test('2. een goedgekeurde post wordt voorstellen voor de andere uitgangen, en er gaat niets de deur uit', async () => {
  const { m, gedaan } = wereld();
  const id = await goedgekeurdePost(m);
  const voor = gedaan.length;
  const r = m.repurposer.hergebruik('ZAAK', { id }, 'mgr');
  assert.equal(r.ok, true);
  assert.equal(r.werkwijze, 'opzet');
  assert.deepEqual(r.voorstellen.map((v) => v.uitgang).sort(), ['extern', 'extern', 'rtmail', 'website']);
  assert.ok(r.voorstellen.every((v) => v.status === 'wacht' && v.afgeleidVan === id && v.bron.agent === 'Repurposer'));
  assert.equal(gedaan.length, voor, 'hergebruiken voert niets uit');
  const mail = r.voorstellen.find((v) => v.uitgang === 'rtmail');
  assert.match(mail.concept, /^Onderwerp: Het najaarsmenu\n\nBeste gast,\n\nVanaf vrijdag serveren wij wild uit de streek\.\n\nMet vriendelijke groet,$/);
  assert.equal(r.voorstellen.find((v) => v.uitgang === 'website').concept, '# Het najaarsmenu\n\nVanaf vrijdag serveren wij wild uit de streek.');
  /* Een afgeleid stuk, ook goedgekeurd, wordt niet opnieuw hergebruikt. */
  const web = r.voorstellen.find((v) => v.uitgang === 'website');
  m.balie.beslis('ZAAK', { id: web.id, actie: 'goedkeuren' }, 'mgr');
  assert.equal(m.repurposer.hergebruik('ZAAK', { id: web.id }, 'mgr').status, 409);
});

test('3. extern krijgt een kort bericht en een lang bijschrift, elk binnen zijn lengte', async () => {
  const { m } = wereld();
  /* Uit een pagina: een post op De Salon draagt hoogstens 600 tekens. */
  const lang = Array.from({ length: 60 }, (_, i) => 'Zin ' + i + ' over het menu.').join(' ');
  const id = await goedgekeurdePost(m, lang, 'website');
  const ext = m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['extern'] }, 'mgr').voorstellen;
  assert.equal(ext.length, 2);
  for (const f of H({ dossier: null, balie: null, agents: null }).EXTERN_FORMATEN) {
    const v = ext.find((x) => x.formaat === f.naam + ', tot ' + f.max + ' tekens');
    assert.ok(v, f.naam);
    assert.ok(v.concept.length <= f.max, f.naam + ' is ' + v.concept.length + ' tekens');
    assert.doesNotMatch(v.concept, /Formaat/, 'wie hem kopieert, krijgt alleen wat er geplaatst wordt');
  }
  assert.ok(ext[0].concept.endsWith('…'), 'een ingekorte tekst zegt dat er iets af ging');
});

test('4. per uitgang één keer; na afwijzen mag het opnieuw', async () => {
  const { m } = wereld();
  const id = await goedgekeurdePost(m);
  const eerst = m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['website'] }, 'mgr');
  const nog = m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['website', 'rtmail'] }, 'mgr');
  assert.deepEqual(nog.voorstellen.map((v) => v.uitgang), ['rtmail']);
  assert.deepEqual(nog.overgeslagen.map((o) => o.uitgang), ['website']);
  m.balie.beslis('ZAAK', { id: eerst.voorstellen[0].id, actie: 'afwijzen' }, 'mgr');
  assert.deepEqual(m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['website'] }, 'mgr').voorstellen.map((v) => v.uitgang), ['website']);
});

test('5. alleen uitgangen uit het dossier, en nooit dezelfde als de bron', async () => {
  const { m } = wereld();
  const id = await goedgekeurdePost(m);
  assert.equal(m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['salon'] }, 'mgr').status, 400);
  assert.equal(m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['fax'] }, 'mgr').status, 400);
});

test('6. de huisregels gelden voor het afgeleide concept opnieuw', async () => {
  const { m } = wereld();
  const id = await goedgekeurdePost(m);
  /* Het dossier verbiedt nu een woord dat in het stuk staat: het afgeleide voorstel draagt de treffer en is niet goed te keuren. */
  m.dossier.zet('ZAAK', { ...DOSSIER, versie: 1, voice: { ...DOSSIER.voice, nietWoorden: ['wild'] } }, 'mgr');
  const v = m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['website'] }, 'mgr').voorstellen[0];
  assert.ok(v.treffers.length > 0);
  assert.equal(m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren' }, 'mgr').status, 422);
});

test('7. een mail wordt een post zonder groet en slot', async () => {
  const { m } = wereld();
  const r = await m.agents.schrijf('ZAAK', { agent: 'mail', uitgang: 'rtmail', onderwerp: 'Uitnodiging', kern: 'Proef de nieuwe kaart.', oproep: 'Reserveer aan de bar.' }, 'mgr');
  m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren' }, 'mgr');
  const post = m.repurposer.hergebruik('ZAAK', { id: r.voorstel.id, uitgangen: ['salon'] }, 'mgr').voorstellen[0];
  assert.equal(post.concept, 'Uitnodiging\n\nProef de nieuwe kaart.\n\nReserveer aan de bar.');
});

test('8. een stuk van één regel wordt de kern, met zijn begin als onderwerp', () => {
  assert.deepEqual(H.ontleedConcept('Nieuw wintermenu: zeven gangen rond de winterbiet.'),
    { onderwerp: 'Nieuw wintermenu', kern: 'Nieuw wintermenu: zeven gangen rond de winterbiet.' });
  assert.deepEqual(H.ontleedConcept(''), { onderwerp: '', kern: '' });
});

test('9. inkorten breekt op een woordgrens', () => {
  assert.equal(H.inkortenTot('kort', 10), 'kort');
  assert.equal(H.inkortenTot('een twee drie vier vijf', 12), 'een twee…');
});
