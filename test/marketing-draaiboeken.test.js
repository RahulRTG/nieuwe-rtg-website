/* De draaiboeken voor nurture en win-back (server/kern/marketing/draaiboeken.js
   en ./aanmelding.js, MARKETING.md par. 3.2 en par. 4 stap 5). Vast te houden:
     - alleen wie zich aanmeldde valt in een draaiboek; kopen is geen aanmelding;
     - een regel is een vraag op het moment zelf: er wordt geen segment, label of
       score per persoon bewaard, alleen de regel op het voorstel;
     - starten verstuurt niets; goedkeuren telt de ontvangers opnieuw, zodat wie
       zich intussen afmeldde er niet meer in valt;
     - de zaak ziet een aantal, nooit namen, en het is de stand van gisteren; vallen er te
       weinig klanten uit haar eigen klantenboek binnen of buiten de regel, dan ook geen
       aantal;
     - een nieuwsbrief per zeven dagen, en een grens aan hoeveel er in een keer passen
       (./nieuwsbrief.js), dezelfde als in de PR-kamer; wie er niet in past, wordt genoemd.
   Draai: node --test test/marketing-draaiboeken.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');
const klok = require('../server/lib/klok');
const maak = require('../server/kern/marketing');
const { aantalDicht } = require('../server/kern/marketing/draaiboeken');

const vandaag = tijdzone.datumIn(klok.datum());
const DOSSIER = { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail', 'salon'] };

function wereld(klanten, echt) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const verstuurd = [];
  /* `echt`: de uitgang van de server (routes/supplier/marketing-uitgangen.js), op een nagemaakt postvak. */
  const uitgangen = echt ? require('../server/routes/supplier/marketing-uitgangen')({ db, save: () => {}, zaakKanalen: { klanten: () => klanten || [],
    zaakpost: (code, mail) => { verstuurd.push(mail); return echt.vol ? { error: 'er is geen ruimte' } : { ok: true, bezorgd: mail.codenamen.length }; } } })
    : { rtmail: (code, v, aanroep) => { verstuurd.push({ v, ontvangers: aanroep && aanroep.ontvangers }); return { ok: true, uitkomst: 'x' }; } };
  const gevraagd = [];
  const m = maak({ db, save: () => {}, uitgangen, klanten: (code, dag) => { gevraagd.push(dag); return klanten || []; } });
  m.dossier.zet('ZAAK', DOSSIER, 'manager');
  /* aangemeld, `dagen` geleden: de zaak ziet het aantal van gisteren */
  const aan = (c, dagen = 1) => {
    assert.equal(m.aanmelding.zet('ZAAK', c, true).aan, true);
    if (dagen) db.data.zaakpost.ZAAK[c].op = tijdzone.plusDagen(vandaag, -dagen) + 'T12:00:00.000Z';
  };
  return { db, m, verstuurd, aan, gevraagd };
}
const NIEMAND = 'Er was gisteren nog niemand aangemeld voor post van uw zaak.';
const DICHT = 'Wij noemen geen aantal, want er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten. ' +
  'De mail gaat naar wie zich aanmeldde en in de regel valt. Stand van gisteren: ';
const start = (m, body) => m.draaiboeken.start('ZAAK', { onderwerp: 'We missen u', kern: 'Kom eens langs.', ...body }, 'manager');

test('1. aanmelden en afmelden zijn per zaak en per lid, en afmelden bewaart wanneer', () => {
  const { db, m } = wereld();
  assert.equal(m.aanmelding.zet('ZAAK', 'Lid-A', true).aan, true);
  assert.deepEqual(m.aanmelding.aangemeld('ZAAK'), ['Lid-A']);
  assert.deepEqual(m.aanmelding.aangemeld('ANDERE'), []);
  assert.deepEqual(m.aanmelding.aanmeldingenVan('Lid-A').map((z) => z.zaak), ['ZAAK']);
  m.aanmelding.zet('ZAAK', 'Lid-A', false);
  assert.deepEqual(m.aanmelding.aangemeld('ZAAK'), []);
  const rij = db.data.zaakpost.ZAAK['Lid-A'];
  assert.equal(rij.aan, false);
  assert.ok(rij.op && rij.af, 'aanmelden en afmelden blijven allebei gedateerd');
  /* elke wijziging staat in het geketende toestemmingsjournaal van het lid; een herhaling niet */
  m.aanmelding.zet('ZAAK', 'Lid-A', false);
  assert.deepEqual(db.data.zaakpostjournaal['Lid-A'].map((r) => r.aan), [false, true], 'nieuwste eerst');
  assert.deepEqual(m.aanmelding.journaalVan('Lid-A'), { regels: 2, klopt: true });
  db.data.zaakpostjournaal['Lid-A'][1].aan = false;
  assert.equal(m.aanmelding.journaalVan('Lid-A').klopt, false, 'een stil teruggezette aanmelding breekt de keten');
});

test('2. kopen is geen aanmelding: een trouwe klant die zich niet aanmeldde valt nergens in', () => {
  const { m } = wereld([{ codenaam: 'Koper', aantal: 1, laatste: '2020-01-01' }]);
  for (const regel of [{ draaiboek: 'winback', dagen: 90 }, { draaiboek: 'nurture' }, { draaiboek: 'nieuwsbrief' }]) {
    assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', regel), []);
    const t = m.draaiboeken.tel('ZAAK', regel);
    assert.equal(t.aangemeld, 0);
    assert.equal(t.tekst, NIEMAND);
  }
});

test('3. win-back: aangemeld en langer weg dan de grens; nurture: nooit of een keer gekocht', () => {
  const oud = tijdzone.plusDagen(vandaag, -120), recent = tijdzone.plusDagen(vandaag, -10);
  const { m, aan } = wereld([
    { codenaam: 'Weg', aantal: 3, laatste: oud },
    { codenaam: 'Vaste', aantal: 5, laatste: recent },
    { codenaam: 'Eenmalig', aantal: 1, laatste: recent }
  ]);
  for (const c of ['Weg', 'Vaste', 'Eenmalig', 'Nieuw']) aan(c);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'winback', dagen: 90 }), ['Weg']);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'winback', dagen: 180 }), []);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'nurture' }), ['Eenmalig', 'Nieuw']);
  const t = m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' });
  assert.deepEqual([t.aantal, t.aangemeld], [null, null], 'onder de vijf geen getal');
  assert.equal(t.tekst, DICHT + 'minder dan 5 aangemeld in totaal.');
  assert.equal(JSON.stringify(t).includes('Nieuw'), false, 'de telling noemt geen codenamen');
  for (const c of ['Nieuw2', 'Nieuw3', 'Nieuw4']) aan(c);
  const ruim = m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' });
  assert.deepEqual([ruim.aantal, ruim.aangemeld], [null, 7], 'drie klanten: het totaal mag, het aantal van de regel niet');
  assert.equal(m.draaiboeken.tel('ANDERE', { draaiboek: 'nurture' }).tekst, NIEMAND);
});

test('3b. de nieuwsbrief: iedereen die zich aanmeldde, en niemand die alleen kocht', () => {
  const { m } = wereld([{ codenaam: 'Koper', aantal: 4, laatste: vandaag }, { codenaam: 'Vaste', aantal: 5, laatste: vandaag }]);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'nieuwsbrief' }), []);
  for (const c of ['Vaste', 'Nieuw']) m.aanmelding.zet('ZAAK', c, true);
  assert.deepEqual(m.draaiboeken.ontvangers('ZAAK', { draaiboek: 'nieuwsbrief' }).sort(), ['Nieuw', 'Vaste']);
  assert.deepEqual(m.draaiboeken.tel('ZAAK', { draaiboek: 'nieuwsbrief' }).regel, { draaiboek: 'nieuwsbrief' });
});

/* EEN KLEIN GETAL IS EEN NAAM (MARKETING.md par. 3.3). De zaak kent haar klanten uit
   haar eigen klantenboek. Staat er een klant binnen of juist buiten de regel, dan zegt
   het aantal van de regel naast het totaal of die ene zich aanmeldde. */
const groep = (naam, n, aantal, laatste) => Array.from({ length: n }, (_, i) => ({ codenaam: naam + i, aantal, laatste }));
const lezers = (n) => Array.from({ length: n }, (_, i) => 'Lezer' + i);
const lang = tijdzone.plusDagen(vandaag, -200);

test('3c. een klant binnen of buiten de regel: het antwoord blijft gelijk, of hij aangemeld is of niet', () => {
  const zie = (klanten, wie, regel) => {
    const { m, aan } = wereld(klanten);
    for (const c of wie) aan(c);
    const s = start(m, regel);
    return { tel: m.draaiboeken.tel('ZAAK', regel), start: [s.aantal, s.tekst] };
  };
  // buiten de regel: een vaste klant, naast leden die nooit kochten (op de oude telling 5 naast 6, of 6 naast 6)
  const vast = groep('Vast', 1, 2, vandaag), nurture = { draaiboek: 'nurture' };
  const met = zie(vast, ['Vast0', ...lezers(5)], nurture);
  assert.deepEqual(met, zie(vast, lezers(6), nurture));
  assert.deepEqual([met.tel.aantal, met.tel.aangemeld], [null, 6], 'het totaal blijft staan');
  assert.equal(met.tel.tekst, DICHT + '6 aangemeld in totaal.');
  assert.deepEqual(met.start, [null, met.tel.tekst], 'starten zegt hetzelfde als tellen');
  // binnen de regel: een klant die lang wegbleef (op de oude telling 0, of minder dan 5)
  const weg = groep('Weg', 1, 3, lang), winback = { draaiboek: 'winback', dagen: 180 };
  const wegMet = zie(weg, ['Weg0', ...lezers(5)], winback);
  assert.deepEqual(wegMet, zie(weg, lezers(6), winback));
  assert.equal(/minder dan|\b0\b/.test(JSON.stringify(wegMet)), false, 'ook geen nul en geen "minder dan 5"');
});

test('3d. 1 tot en met 4 klanten aan een van beide kanten houdt het aantal dicht; 0 of 5 en meer niet', () => {
  const regel = { draaiboek: 'winback', dagen: 180 };
  for (const [binnen, buiten, dicht] of [[0, 0, false], [0, 5, false], [5, 0, false], [5, 5, false], [12, 40, false],
    [1, 0, true], [0, 1, true], [4, 9, true], [9, 4, true], [3, 3, true]]) {
    const klanten = [...groep('Weg', binnen, 2, lang), ...groep('Hier', buiten, 2, vandaag)];
    assert.equal(aantalDicht(regel, klanten, vandaag), dicht, binnen + ' binnen en ' + buiten + ' buiten de regel');
    assert.equal(aantalDicht(regel, klanten), dicht, 'zonder dag geldt de huisklok');
  }
  // niet na te kijken is dicht: geen klantenboek, of een regel die wij niet kennen
  for (const klanten of [undefined, null]) assert.equal(aantalDicht(regel, klanten, vandaag), true);
  for (const x of [{ draaiboek: 'iedereen' }, { draaiboek: 'constructor' }, undefined]) assert.equal(aantalDicht(x, [], vandaag), true);
  const zonderBoek = maak({ db: { data: { suppliers: [{ code: 'ZAAK' }] } }, save: () => {} });
  assert.equal(zonderBoek.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' }).aantal, null);
  // de nieuwsbrief laat niemand weg: haar aantal is het totaal, en dat staat er al
  assert.equal(aantalDicht({ draaiboek: 'nieuwsbrief' }, groep('Een', 1, 1, vandaag), vandaag), false);
});

/* Aanmelden vraagt een pas. Vijf klanten met een gratis account en Anna zijn zes klanten,
   maar elk aantal gaat dan over Anna. De groep zelf moet ook vijf zijn: een gast kan na
   zijn laatste bon een pas hebben genomen. */
test('3d-2. een klant zonder pas maakt een groep niet groot genoeg om een aantal te noemen', () => {
  const regel = { draaiboek: 'winback', dagen: 180 }, gast = (rij) => rij.map((k) => ({ ...k, gast: true }));
  for (const [gasten, leden, dicht] of [[5, 1, true], [40, 4, true], [1, 0, true], [4, 0, true], [40, 5, false], [5, 0, false], [0, 5, false]]) {
    const klein = [...gast(groep('Gast', gasten, 2, lang)), ...groep('Lid', leden, 2, lang)];
    const groot = groep('Hier', 9, 2, vandaag), wat = gasten + ' zonder pas en ' + leden + ' met';
    assert.equal(aantalDicht(regel, [...klein, ...groot], vandaag), dicht, wat + ' binnen de regel');
    const buiten = klein.map((k) => ({ ...k, laatste: vandaag })), weg = groep('Weg', 9, 2, lang);
    assert.equal(aantalDicht(regel, [...buiten, ...weg], vandaag), dicht, wat + ' buiten de regel');
  }
  const zie = (wie) => {
    const { m, aan } = wereld([...gast(groep('Gast', 5, 2, lang)), ...groep('Anna', 1, 2, lang)]);
    for (const c of wie) aan(c);
    return m.draaiboeken.tel('ZAAK', regel);
  };
  assert.deepEqual(zie(['Anna0', ...lezers(5)]), zie(lezers(6)), 'niet 0 zonder Anna en minder dan 5 met haar');
});

/* De zaak ziet elke bon met codenaam binnenkomen. Verspringt het aantal op dat moment, dan
   zegt het of die ene klant zich aanmeldde. */
test('3d-3. het aantal is de stand van gisteren; de mail volgt de toestemming van nu', () => {
  const nurture = { draaiboek: 'nurture' }, brief = { draaiboek: 'nieuwsbrief' };
  const { m, aan, gevraagd, verstuurd } = wereld([]);
  for (const c of lezers(6)) aan(c);
  const voor = m.draaiboeken.tel('ZAAK', nurture);
  assert.equal(voor.tekst, 'Stand van gisteren: 6 aangemelde klanten in deze regel; 6 aangemeld in totaal.');
  const gisteren = tijdzone.plusDagen(vandaag, -1);
  assert.deepEqual([...new Set(gevraagd)], [gisteren], 'het klantenboek wordt gevraagd zoals het gisteravond was');

  aan('Verse', 0);
  assert.deepEqual(m.draaiboeken.tel('ZAAK', nurture), voor, 'een aanmelding van vandaag verandert geen getal');
  m.aanmelding.zet('ZAAK', 'Lezer0', false);
  assert.deepEqual(m.draaiboeken.tel('ZAAK', nurture), voor, 'en een afmelding van vandaag ook niet');
  assert.equal(m.draaiboeken.lijst('ZAAK').aangemeld, 6);
  assert.deepEqual([m.aanmelding.stand('ZAAK').length, m.aanmelding.aangemeld('ZAAK').length], [6, 6]);
  assert.equal(m.aanmelding.stand('ZAAK').includes('Verse'), false);

  for (const regel of [nurture, brief]) {
    const id = start(m, regel).voorstel.id;
    m.balie.beslis('ZAAK', { id, actie: 'goedkeuren' }, 'manager', {});
    assert.deepEqual(verstuurd.pop().ontvangers, ['Lezer1', 'Lezer2', 'Lezer3', 'Lezer4', 'Lezer5', 'Verse'], 'wie zich net afmeldde krijgt niets, wie zich net aanmeldde wel');
  }
  assert.deepEqual([...new Set(gevraagd)], [gisteren], 'ook bij het versturen: anders zegt het verschil met de telling het alsnog');

  // wie er gisteren al af was telt niet, ook niet als hij vandaag weer aan is; een oude rij zonder datum telt gewoon
  const w = wereld([]);
  w.aan('Terug', 3); w.m.aanmelding.zet('ZAAK', 'Terug', false);
  w.db.data.zaakpost.ZAAK.Terug.af = gisteren + 'T12:00:00.000Z';
  assert.deepEqual(w.m.aanmelding.stand('ZAAK'), []);
  w.aan('Terug', 0);
  assert.deepEqual(w.m.aanmelding.stand('ZAAK'), []);
  w.db.data.zaakpost.ZAAK.Oud = { aan: true };
  w.db.data.zaakpost.ZAAK.OudAf = { aan: false };
  assert.deepEqual(w.m.aanmelding.stand('ZAAK'), ['Oud']);
});

/* Aan de balie van de zaak de knop uit en meteen weer aan: gisteravond was dit lid gewoon
   aangemeld. Zakte het aantal op dat moment, dan wist de zaak om wie het ging. */
test('3d-4. uit en weer aan op een dag, hoe vaak ook, verandert de stand van gisteren niet', () => {
  const { db, m, aan } = wereld([]);
  for (const c of [...lezers(5), 'Vast']) aan(c, 30);
  const wissel = (c, standen, erin) => {
    for (const st of standen) {
      assert.equal(m.aanmelding.zet('ZAAK', c, st).aan, st);
      assert.equal(m.aanmelding.stand('ZAAK').includes(c), erin, c + ' ' + st);
      assert.equal(m.aanmelding.aangemeld('ZAAK').includes(c), st, 'de post volgt de toestemming van nu');
    }
  };
  const voor = m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' });
  wissel('Vast', [false, true, false, true], true);
  assert.deepEqual(m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' }), voor);
  wissel('Verse', [true, false, true], false); // vandaag voor het eerst
  // gisteren of eerder afgemeld: die stond er gisteravond niet in, wat hij vandaag ook doet
  aan('Weg', 9); m.aanmelding.zet('ZAAK', 'Weg', false);
  db.data.zaakpost.ZAAK.Weg.af = tijdzone.plusDagen(vandaag, -1) + 'T12:00:00.000Z';
  wissel('Weg', [true, false, true, false], false);
  // een rij van voor deze regel, zonder `voor`
  db.data.zaakpost.ZAAK.Oud = { aan: true, op: '2026-12-01T12:00:00.000Z', af: null };
  wissel('Oud', [false, true], true);

  // het lid leest in zijn eigen gegevens alles wat hier over hem staat, dit ook
  const inzage = (c) => m.aanmelding.inzageVan(c).aanmeldingen.map((a) => [a.zaak, a.aan, a.wasAlAan]);
  assert.deepEqual([inzage('Vast'), inzage('Verse'), inzage('Lezer0')], [[['ZAAK', true, true]], [['ZAAK', true, false]], [['ZAAK', true, false]]]);

  /* Een dag later telt hoe het vandaag eindigde: een rij die vandaag niet meer wijzigde, is wat zij is. */
  const eerder = (t) => t && new Date(Date.parse(t) - 25 * 3600000).toISOString();
  for (const rij of Object.values(db.data.zaakpost.ZAAK)) Object.assign(rij, { op: eerder(rij.op), af: eerder(rij.af) });
  assert.deepEqual(m.aanmelding.stand('ZAAK'), [...lezers(5), 'Oud', 'Vast', 'Verse'].sort());
  assert.deepEqual(m.aanmelding.stand('ZAAK'), m.aanmelding.aangemeld('ZAAK'));
  wissel('Verse', [false, true, false], true);
  wissel('Weg', [true, false], false);
});

test('3e. vallen er genoeg klanten aan beide kanten, dan staat het aantal er gewoon', () => {
  const { m, aan, db } = wereld([...groep('Vast', 5, 4, vandaag), ...groep('Een', 5, 1, vandaag)]);
  const nurture = { draaiboek: 'nurture' };
  for (const c of ['Vast0', 'Vast1', 'Een0', 'Een1', 'Een2', 'Een3', 'Een4']) aan(c);
  const t = m.draaiboeken.tel('ZAAK', nurture);
  assert.deepEqual([t.aantal, t.aangemeld, t.tekst], [5, 7, 'Stand van gisteren: 5 aangemelde klanten in deze regel; 7 aangemeld in totaal.']);
  assert.deepEqual([start(m, nurture).aantal, start(m, nurture).tekst], [5, t.tekst]);
  m.aanmelding.zet('ZAAK', 'Een4', false);
  assert.deepEqual(m.draaiboeken.tel('ZAAK', nurture), t, 'een afmelding van vandaag staat er morgen in');
  db.data.zaakpost.ZAAK.Een4.af = tijdzone.plusDagen(vandaag, -1) + 'T12:00:00.000Z';
  assert.equal(m.draaiboeken.tel('ZAAK', nurture).tekst, 'Stand van gisteren: minder dan 5 aangemelde klanten in deze regel; 6 aangemeld in totaal.');
  const leeg = { draaiboek: 'winback', dagen: 90 };
  assert.deepEqual([m.draaiboeken.tel('ZAAK', leeg).aantal, start(m, leeg).tekst], [0, 'Stand van gisteren: 0 aangemelde klanten in deze regel; 6 aangemeld in totaal.']);
});

test('3f. is er niemand aangemeld, dan staat dat er, ook als het aantal van de regel dicht is', () => {
  for (const klanten of [groep('Een', 1, 1, vandaag), []]) {
    const { m } = wereld(klanten);
    assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'nurture' }).tekst, NIEMAND);
    assert.equal(start(m, { draaiboek: 'nurture' }).tekst, NIEMAND);
  }
});

test('4. alleen de vaste draaiboeken en dagen', () => {
  const { m } = wereld();
  assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'iedereen' }).status, 400);
  assert.equal(m.draaiboeken.tel('ZAAK', { draaiboek: 'winback', dagen: 7 }).status, 400);
  assert.equal(start(m, { draaiboek: 'winback' }).status, 400);
});

test('5. starten legt alleen een voorstel met de regel op de balie en verstuurt niets', () => {
  const { db, m, verstuurd, aan } = wereld();
  aan('Nieuw');
  const r = start(m, { draaiboek: 'nurture' });
  assert.equal(r.ok, true);
  assert.deepEqual([r.aantal, r.tekst], [null, 'Stand van gisteren: minder dan 5 aangemelde klanten in deze regel; minder dan 5 aangemeld in totaal.']);
  assert.deepEqual(r.voorstel.regel, { draaiboek: 'nurture' });
  assert.equal(r.voorstel.uitgang, 'rtmail');
  assert.equal(r.voorstel.status, 'wacht');
  assert.equal(verstuurd.length, 0);
  assert.equal(JSON.stringify(db.data.marketingbalie).includes('Nieuw'), false, 'geen codenaam op de balie');
});

test('6. goedkeuren telt opnieuw: wie zich intussen afmeldde valt eruit', () => {
  const { m, verstuurd } = wereld();
  m.aanmelding.zet('ZAAK', 'A', true);
  m.aanmelding.zet('ZAAK', 'B', true);
  const voorstel = start(m, { draaiboek: 'nurture' }).voorstel;
  m.aanmelding.zet('ZAAK', 'B', false);
  assert.equal(m.balie.beslis('ZAAK', { id: voorstel.id, actie: 'goedkeuren', gezienConcept: voorstel.concept }, 'manager', {}).ok, true);
  assert.deepEqual(verstuurd[0].ontvangers, ['A']);
});

test('7. een regel komt alleen van een draaiboek, niet uit een gewoon voorstel', () => {
  const { m, verstuurd } = wereld();
  m.aanmelding.zet('ZAAK', 'A', true);
  const v = m.balie.voorstel('ZAAK', { soort: 'mail', uitgang: 'rtmail', concept: 'Hallo', regel: { draaiboek: 'nurture' } }, 'manager').voorstel;
  assert.equal(v.regel, undefined);
  m.balie.beslis('ZAAK', { id: v.id, actie: 'goedkeuren', gezienConcept: v.concept }, 'manager', {});
  assert.equal(verstuurd[0].ontvangers, undefined, 'een gewoon mailvoorstel krijgt geen ontvangers mee');
});

test('8. zonder RTMAIL als uitgang of zonder dossier start er geen draaiboek', () => {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const m = maak({ db, save: () => {}, klanten: () => [] });
  assert.equal(start(m, { draaiboek: 'nurture' }).status, 409);
  m.dossier.zet('ZAAK', { ...DOSSIER, uitgangen: ['salon'] }, 'manager');
  assert.equal(start(m, { draaiboek: 'nurture' }).status, 400);
});

test('9. een te lang onderwerp of een te lange boodschap wordt geweigerd, niet afgeknipt', () => {
  const { m } = wereld();
  m.aanmelding.zet('ZAAK', 'A', true);
  for (const [b, zin] of [[{ onderwerp: 'a'.repeat(121) }, /^Het onderwerp is hooguit 120 tekens; dit zijn er 121\./], [{ kern: 'a'.repeat(1501) }, /^De kern van de boodschap is hooguit 1500 tekens; dit zijn er 1501\./]]) {
    const r = start(m, { draaiboek: 'nurture', ...b });
    assert.equal(r.status, 400);
    assert.match(r.error, zin);
  }
  assert.equal(m.balie.lijst('ZAAK').voorstellen.length, 0);
  assert.ok(start(m, { draaiboek: 'nurture', kern: 'a'.repeat(1500) }).voorstel.concept.includes('a'.repeat(1500)));
});

/* EEN NIEUWSBRIEF PER ZEVEN DAGEN, langs welke weg hij ook gaat (server/kern/marketing/nieuwsbrief.js).
   De PR-kamer had die rem al; via de balie kreeg iedereen er drie op een dag. */
const BRIEF = { draaiboek: 'nieuwsbrief' };
const keur = (m, id) => m.balie.beslis('ZAAK', { id, actie: 'goedkeuren' }, 'manager', { actor: { name: 'Mateo' } }).voorstel;
const REM = /^Hoogstens 1 nieuwsbrief per 7 dagen: zo blijft de brief welkom\. De volgende kan over (\d+ (?:dagen|uur))\.$/;

test('10. een nieuwsbrief per zeven dagen: bij het klaarzetten en bij het goedkeuren', () => {
  const echt = {}, { db, m, verstuurd, aan } = wereld([], echt);
  for (const c of lezers(6)) aan(c);
  // twee liggen er klaar; er is nog niets verstuurd, dus dat mag
  const [een, twee] = [start(m, { ...BRIEF, onderwerp: 'Lente' }), start(m, { ...BRIEF, onderwerp: 'Zomer' })].map((r) => r.voorstel.id);
  // wat niet weggaat, zet de rem niet
  echt.vol = true;
  assert.deepEqual([keur(m, een).status, verstuurd.length], ['wacht', 1]);
  assert.equal(db.data.nieuwsbrieven, undefined, 'er ging niets weg');
  echt.vol = false;
  assert.equal(keur(m, een).uitkomst, 'verstuurd via RTMAIL aan 6 aangemelde klanten');
  assert.deepEqual({ ...db.data.nieuwsbrieven.ZAAK, at: 0 }, { onderwerp: 'Lente', at: 0, verstuurd: 6, door: 'Mateo' });

  const na = keur(m, twee);
  assert.deepEqual([na.status, na.uitgevoerd, verstuurd.length], ['wacht', false, 2], 'de tweede gaat niet weg en blijft wachten');
  assert.equal(REM.exec(na.uitgangReden)[1], '7 dagen');
  const nee = start(m, { ...BRIEF, onderwerp: 'Herfst' });
  assert.equal(nee.status, 429); assert.match(nee.error, REM);
  assert.equal(m.draaiboeken.tel('ZAAK', BRIEF).tekst, 'Stand van gisteren: 6 aangemelde klanten in deze regel; 6 aangemeld in totaal. ' + nee.error, 'de manager leest het voor hij gaat typen');

  // een ander draaiboek is geen nieuwsbrief, en een andere zaak heeft haar eigen rem
  const nurture = start(m, { draaiboek: 'nurture' }).voorstel.id;
  assert.equal(keur(m, nurture).uitgevoerd, true);
  assert.equal(db.data.nieuwsbrieven.ZAAK.onderwerp, 'Lente', 'een ander draaiboek zet de rem ook niet');
  m.dossier.zet('ANDERE', DOSSIER, 'manager');
  assert.equal(m.draaiboeken.start('ANDERE', { ...BRIEF, onderwerp: 'x', kern: 'y' }, 'manager').ok, true);

  // de laatste dag in uren, en na zeven dagen mag het weer
  const geleden = (ms) => { db.data.nieuwsbrieven.ZAAK.at = new Date(klok.nu() - ms).toISOString(); };
  geleden(6.5 * 86400e3);
  assert.equal(REM.exec(keur(m, twee).uitgangReden)[1], '12 uur');
  geleden(7 * 86400e3);
  assert.equal(m.draaiboeken.tel('ZAAK', BRIEF).tekst, 'Stand van gisteren: 6 aangemelde klanten in deze regel; 6 aangemeld in totaal.');
  assert.equal(keur(m, twee).uitgevoerd, true);
  assert.equal(db.data.nieuwsbrieven.ZAAK.onderwerp, 'Zomer');
});

test('10b. is er niemand om de brief aan te sturen, dan gaat de rem niet lopen', () => {
  const { db, m, verstuurd } = wereld([], {});
  assert.match(keur(m, start(m, BRIEF).voorstel.id).uitgangReden, /niemand om deze mail aan te sturen/);
  assert.deepEqual([verstuurd.length, db.data.nieuwsbrieven], [0, undefined]);
});

/* NIET IEDEREEN PAST IN EEN KEER. Wie na de eerste duizend kwam viel er stil af, ook bij de
   nieuwsbrief, terwijl de PR-kamer er vijfduizend aankan en het zegt als het er meer zijn. */
const velen = (db, n, wie = []) => {
  const rij = { aan: true, op: tijdzone.plusDagen(vandaag, -2) + 'T12:00:00.000Z', af: null };
  db.data.zaakpost = { ZAAK: Object.fromEntries([...Array.from({ length: n }, (_, i) => 'Lid' + String(i).padStart(4, '0')), ...wie].map((c) => [c, { ...rij }])) };
};
test('11. meer aangemelden dan er in een keer passen: de telling en de uitkomst zeggen het', () => {
  const nurture = { draaiboek: 'nurture' };
  for (const [regel, n, weg, rest] of [[nurture, 1000, 1000], [nurture, 1500, 1000, '500'], [nurture, 1003, 1000, 'minder dan 5'],
    [BRIEF, 1500, 1500], [BRIEF, 5000, 5000], [BRIEF, 5003, 5000, 'minder dan 5'], [BRIEF, 5200, 5000, '200']]) {
    const { db, m, verstuurd } = wereld([], {}), wat = regel.draaiboek + ' met ' + n;
    velen(db, n);
    const vol = rest ? 'er passen er hooguit ' + weg + ' in een keer, dus ' + rest + ' aangemelde klanten krijgen deze mail niet' : '';
    const tekst = 'Stand van gisteren: ' + n + ' aangemelde klanten in deze regel; ' + n + ' aangemeld in totaal.' + (vol && ' E' + vol.slice(1) + '.');
    assert.equal(m.draaiboeken.tel('ZAAK', regel).tekst, tekst, wat);
    const s = start(m, regel);
    assert.deepEqual([s.aantal, s.tekst], [n, tekst], wat);
    assert.equal(keur(m, s.voorstel.id).uitkomst, 'verstuurd via RTMAIL aan ' + weg + ' aangemelde klanten' + (vol && '; ' + vol), wat);
    assert.equal(verstuurd[0].codenamen.length, weg, wat);
  }
});

test('11b. is het aantal dicht, dan zegt ook deze grens niets over die ene klant', () => {
  const anna = (aantal, laatste) => [{ codenaam: 'Anna', aantal, laatste }];
  const zie = (klanten, regel, n, wie) => {
    const { db, m } = wereld(klanten, {});
    velen(db, n, wie);
    const s = start(m, regel);
    return [m.draaiboeken.tel('ZAAK', regel).tekst, s.tekst, keur(m, s.voorstel.id).uitkomst];
  };
  // Anna is een vaste klant en valt buiten nurture: met haar 1000 in de regel, zonder haar 1001
  const nurture = { draaiboek: 'nurture' }, vast = anna(2, vandaag);
  const met = zie(vast, nurture, 1000, ['Anna']);
  assert.deepEqual(met, zie(vast, nurture, 1001));
  assert.equal(met[0], DICHT + '1001 aangemeld in totaal. Er passen er hooguit 1000 in een keer.');
  assert.match(met[2], /^verstuurd via RTMAIL aan aangemelde klanten; wij noemen geen aantal, want .*; er passen er hooguit 1000 in een keer$/, 'heel, en niet afgeknipt');
  assert.equal(zie(vast, nurture, 1000)[0], DICHT + '1000 aangemeld in totaal.', 'past iedereen, dan staat het er niet');
  // win-back gaat over klanten uit het eigen klantenboek: met een klant in de regel past het altijd
  const weg = zie(anna(3, lang), { draaiboek: 'winback', dagen: 180 }, 1200, ['Anna']);
  assert.equal(weg[0], DICHT + '1201 aangemeld in totaal.');
  assert.equal(/in een keer/.test(weg.join()), false);
});
