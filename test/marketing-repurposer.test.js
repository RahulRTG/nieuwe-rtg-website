/* De Repurposer van het marketingteam (server/kern/marketing/hergebruik.js,
   MARKETING.md par. 4 stap 6). Deze toets houdt vast:
     - alleen een GOEDGEKEURD stuk wordt hergebruikt;
     - het wordt voorstellen voor de ANDERE uitgangen van het dossier, en
       verder niets: er gaat niets de deur uit en niets wordt vanzelf
       goedgekeurd;
     - extern krijgt twee varianten binnen hun lengte, zonder koppeling;
     - een stuk wordt per uitgang één keer hergebruikt, tenzij dat voorstel
       werd afgewezen;
     - de huisregels gelden voor elk afgeleid concept opnieuw;
     - wat te lang is wordt ingekort op een heel woord, en het antwoord zegt het;
     - passen niet alle voorstellen op de balie, dan komt er geen een;
     - buiten RTG staat het hele adres bij een link, of de link staat er niet.
   Draai: node --test test/marketing-repurposer.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const H = require('../server/kern/marketing/hergebruik');
const { GRENZEN } = require('../server/kern/marketing/vorm');
const huislink = require('../public/shared/huislink');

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

test('8. een stuk van één regel wordt de kern, met zijn begin als onderwerp; in een post staat dat begin er niet twee keer', () => {
  const zin = 'Nieuw wintermenu: zeven gangen rond de winterbiet.';
  assert.deepEqual(H.ontleedConcept(zin), { onderwerp: 'Nieuw wintermenu', kern: zin, kop: false });
  assert.deepEqual(H.ontleedConcept(''), { onderwerp: '', kern: '', kop: false });
  const { m } = wereld();
  const r = m.repurposer.hergebruik('ZAAK', { id: eigenStuk(m, 'salon', zin) }, 'mgr');
  assert.deepEqual(r.voorstellen.map((v) => v.concept).sort(),
    [zin, zin, '# Nieuw wintermenu\n\n' + zin, 'Onderwerp: Nieuw wintermenu\n\nBeste gast,\n\n' + zin + '\n\nMet vriendelijke groet,'].sort());
});

test('9. inkorten breekt op een woordgrens', () => {
  assert.equal(H.inkortenTot('kort', 10), 'kort');
  assert.equal(H.inkortenTot('een twee drie vier vijf', 12), 'een twee…');
  /* Tegen een adres aan maakt het beletselteken er gewone tekst of een kapot adres van; daar staat een spatie tussen. */
  for (const adres of ['/apps/mijnmall.html?postvan=ZAAK', 'https://rtg.nl/apps/mijnmall.html?postvan=ZAAK', 'www.zaak.example', 'post@zaak.example']) {
    const t = 'Wij horen graag van u, dus meld u aan via ' + adres;
    assert.equal(H.inkortenTot(t + '. Of bel ons.', t.length + 5), t + ' …');
    assert.equal(H.inkortenTot(t + ' of bel ons.', t.length + 2), t + ' …', 'en het past');
  }
});

/* Een eigen stuk op de balie, goedgekeurd. */
function eigenStuk(m, uitgang, concept) {
  const soort = { website: 'pagina', salon: 'post', rtmail: 'mail', extern: 'post' }[uitgang];
  const r = m.balie.voorstel('ZAAK', { soort, uitgang, concept }, 'mgr');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren' }, 'mgr').ok, true);
  return r.voorstel.id;
}
const KORT = 'kort bericht, tot 280 tekens', LANG = 'lang bijschrift, tot 2200 tekens';
const stukVoor = (r, uitgang, formaat) => r.voorstellen.find((v) => v.uitgang === uitgang && (v.formaat || '').startsWith(formaat || ''));

test('10. wat past blijft heel; wat te lang is stopt na een heel woord, en het antwoord zegt het', () => {
  const { m } = wereld();
  const bron = '# Onze keuken\n' + 'Wij koken met producten van boeren uit de omgeving en veranderen de kaart elke maand. '.repeat(30) + '\nReserveren kan tot uiterlijk vrijdag.';
  const r = m.repurposer.hergebruik('ZAAK', { id: eigenStuk(m, 'website', bron) }, 'mgr');
  /* Een mail draagt dit stuk helemaal: ook de laatste zin, en dan pas de groet. */
  assert.match(stukVoor(r, 'rtmail').concept, /elke maand\. \nReserveren kan tot uiterlijk vrijdag\.\n\nMet vriendelijke groet,$/);
  for (const [v, max] of [[stukVoor(r, 'salon'), 600], [stukVoor(r, 'extern', KORT), 280], [stukVoor(r, 'extern', LANG), 2200]]) {
    assert.ok(v.concept.length <= max && v.concept.length > max - 40, v.uitgang + ' gebruikt de ruimte van zijn uitgang: ' + v.concept.length + ' van ' + max);
    assert.ok(v.concept.endsWith('…'), 'er staat dat er iets af is');
    assert.ok(bron.split(/\s+/).map((w) => w.replace(/[.,]$/, '')).includes(v.concept.slice(0, -1).split(/\s+/).pop()), 'geen half woord: ' + v.concept.slice(-30));
  }
  assert.deepEqual(r.letOp.map((o) => [o.uitgang, o.formaat]), [['salon', null], ['extern', KORT], ['extern', LANG]]);
  assert.ok(r.letOp.every((o) => /ingekort/.test(o.reden)));
  /* Valt de knip vlak na een aanmeldlink, dan blijft het op De Salon een link. */
  const link = '/apps/mijnmall.html?postvan=ZAAK', voor = 'Vanaf vrijdag koken wij met groenten uit de streek. '.repeat(20).slice(0, 540).trim();
  const kort = stukVoor(m.repurposer.hergebruik('ZAAK', { id: eigenStuk(m, 'website', '# Winter\n' + voor + '\nAanmelden: ' + link + '\nReserveren kan ook gewoon telefonisch.') }, 'mgr'), 'salon');
  assert.ok(kort.concept.endsWith('Aanmelden: ' + link + ' …') && kort.concept.length <= 600, kort.concept.slice(-60));
  assert.deepEqual(huislink.alle(kort.concept), [link]);
  /* Past alles, dan valt er niets te melden. */
  assert.deepEqual(m.repurposer.hergebruik('ZAAK', { id: eigenStuk(m, 'website', '# Kort\nEen korte tekst.') }, 'mgr').letOp, []);
});

test('11. een mail op de volle maat houdt haar groet en haar slot', () => {
  const { m } = wereld();
  const id = eigenStuk(m, 'website', ('# Onze keuken\n' + 'Elke dag een ander gerecht op tafel. '.repeat(120)).slice(0, GRENZEN.concept).trim());
  const r = m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['rtmail'] }, 'mgr');
  const mail = r.voorstellen[0].concept;
  assert.ok(mail.length <= GRENZEN.concept && mail.length > GRENZEN.concept - 40, String(mail.length));
  assert.match(mail, /^Onderwerp: Onze keuken\n\nBeste gast,\n\n[\s\S]*…\n\nMet vriendelijke groet,$/);
  assert.deepEqual(r.letOp.map((o) => o.uitgang), ['rtmail']);
});

test('12. een lange eerste regel is geen onderwerp maar tekst, en gaat er heel in', () => {
  const zin = 'Wilt u horen wat er bij Het Restaurant aan de Oude Gracht van de Familie van der Berg en Zonen nieuw is? Meld u aan voor onze post, dan hoort u het als eerste. U kunt zich altijd weer afmelden.';
  assert.ok(zin.length > 160);
  const uit = H.ontleedConcept(zin + '\n\nTot ziens aan tafel.');
  assert.equal(uit.kern, zin + '\n\nTot ziens aan tafel.');
  assert.match(uit.onderwerp, /^Wilt u horen wat er bij Het Restaurant.*…$/);
  assert.ok(uit.onderwerp.length <= 60);
  assert.match(H.ontleedConcept('... ' + zin).onderwerp, /^Wilt u horen/, 'leestekens vooraan zijn geen onderwerp');
  /* Wat een onderwerp of een kop mag zijn, blijft er een: 160 tekens (./uitgangregels.js). */
  const kop = 'Een kop van een pagina die lang is maar die een uitgang nog wel aanneemt, want er mogen er honderdzestig in staan en dit zijn er net iets minder dan dat.';
  assert.ok(kop.length > 120 && kop.length <= 160, String(kop.length));
  assert.deepEqual(H.ontleedConcept('# ' + kop + '\n\nDe tekst.'), { onderwerp: kop, kern: 'De tekst.', kop: true });
});

test('13. past niet alles op de balie, dan komt er niets op en is het later in een keer te doen', () => {
  const { m } = wereld();
  const id = eigenStuk(m, 'website', '# Kop\nTekst.');
  const open = () => m.balie.lijst('ZAAK').voorstellen.filter((v) => v.status === 'wacht');
  for (let i = 0; i < GRENZEN.open - 2; i++) assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'extern', concept: 'Stuk ' + i }, 'mgr').ok, true);
  const r = m.repurposer.hergebruik('ZAAK', { id }, 'mgr');
  assert.equal(r.status, 409);
  assert.match(r.error, /^Dit worden 4 voorstellen en op de balie is nog plaats voor 2\. Er is niets gemaakt\./);
  assert.equal(open().filter((v) => v.afgeleidVan).length, 0, 'geen half werk');
  open().slice(0, 2).forEach((v) => m.balie.beslis('ZAAK', { id: v.id, actie: 'afwijzen' }, 'mgr'));
  assert.equal(m.repurposer.hergebruik('ZAAK', { id }, 'mgr').voorstellen.length, 4);
  assert.equal(open().length, GRENZEN.open);
  /* Vol is vol, ook voor een enkel voorstel. Ligt alles er al, dan is er niets te weigeren. */
  const mail = open().find((v) => v.afgeleidVan && v.uitgang === 'rtmail');
  m.balie.beslis('ZAAK', { id: mail.id, actie: 'afwijzen' }, 'mgr');
  assert.equal(m.balie.voorstel('ZAAK', { soort: 'post', uitgang: 'extern', concept: 'De laatste plek' }, 'mgr').ok, true);
  assert.match(m.repurposer.hergebruik('ZAAK', { id }, 'mgr').error, /^Dit wordt 1 voorstel en op de balie is geen plaats meer\./);
  assert.deepEqual(m.repurposer.hergebruik('ZAAK', { id, uitgangen: ['extern'] }, 'mgr').voorstellen, []);
});

test('14. buiten RTG staat het hele adres bij een link; is dat er niet, dan gaat de regel eruit en staat dat op de kaart', () => {
  const { m } = wereld();
  const link = '/apps/mijnmall.html?postvan=ZAAK', stuk = '# Post van ons huis\nMeld u aan voor onze post.\nAanmelden: ' + link;
  const doe = (env, tekst) => H({ dossier: m.dossier, balie: m.balie, agents: m.agents, env }).hergebruik('ZAAK', { id: eigenStuk(m, 'website', tekst || stuk) }, 'mgr');

  const met = doe({ APP_URL: 'https://rtg.nl/' });
  for (const f of [KORT, LANG]) {
    assert.equal(stukVoor(met, 'extern', f).concept, 'Post van ons huis\n\nMeld u aan voor onze post.\nAanmelden: https://rtg.nl' + link);
    assert.equal(stukVoor(met, 'extern', f).formaat, f);
  }
  assert.ok(stukVoor(met, 'rtmail').concept.includes('Aanmelden: ' + link), 'binnen RTG blijft het korte adres');
  assert.ok(stukVoor(met, 'salon').concept.endsWith('Aanmelden: ' + link));
  assert.deepEqual(met.letOp, []);
  /* Ook tussen haakjes of aanhalingstekens: nooit een kort adres naar buiten zonder dat het er staat. */
  for (const [v, n] of ['()', '""', '‘’']) {
    const zin = 'Meld u aan ' + v + link + n + ' en hoor het als eerste.', tekst = '# Post\nWij schrijven u een keer per maand.\n' + zin;
    assert.equal(stukVoor(doe({ APP_URL: 'https://rtg.nl/' }, tekst), 'extern', KORT).concept, 'Post\n\nWij schrijven u een keer per maand.\n' + zin.replace(link, 'https://rtg.nl' + link));
    const weg = doe({}, tekst);
    assert.equal(stukVoor(weg, 'extern', KORT).concept, 'Post\n\nWij schrijven u een keer per maand.');
    assert.deepEqual(weg.letOp.map((o) => /link naar RTG is weggelaten/.test(o.reden)), [true, true]);
  }

  /* Geen adres, of een dat buiten dit huis niets betekent: er wordt geen domein verzonnen. */
  for (const env of [{}, { APP_URL: 'http://localhost:3000' }, { APP_URL: 'http://192.168.1.4:3000' }, { APP_URL: 'https://app.rtg.example' }, { APP_URL: 'geen adres' }, { RTG_DOMAINS: 'member,social' }]) {
    const zonder = doe(env);
    for (const f of [KORT, LANG]) {
      const v = stukVoor(zonder, 'extern', f);
      assert.equal(v.concept, 'Post van ons huis\n\nMeld u aan voor onze post.', JSON.stringify(env));
      assert.equal(v.formaat, f + ', zonder de link naar RTG', 'de kaart zegt het');
    }
    assert.deepEqual(zonder.letOp.map((o) => o.uitgang), ['extern', 'extern']);
    assert.ok(zonder.letOp.every((o) => /link naar RTG is weggelaten/.test(o.reden)));
    assert.ok(stukVoor(zonder, 'rtmail').concept.includes('Aanmelden: ' + link), 'binnen RTG verandert er niets');
  }

  /* Was de link alles wat er stond, dan is er voor Extern niets te maken. */
  const leeg = doe({}, link);
  assert.deepEqual(leeg.voorstellen.filter((v) => v.uitgang === 'extern'), []);
  assert.match(leeg.overgeslagen.find((o) => o.uitgang === 'extern').reden, /zonder de link naar RTG blijft er geen tekst over/);
});
