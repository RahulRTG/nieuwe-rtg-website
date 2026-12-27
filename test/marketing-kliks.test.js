/* De Email Analyst (server/kern/marketing/kliks.js, MARKETING.md par. 3.3 en 6.6a): kliks
   per mail, nooit wie. En de teller mag het ook niet zeggen: de zaak ziet een reservering met
   codenaam binnenkomen, dus een klik die er op dat moment bij springt, zegt wie er via haar
   mail kwam en zich dus aanmeldde. Daarom, net als bij de Call Tracker, de stand van
   gisteravond, en van 0 tot en met 4 altijd dezelfde woorden, per mail en per link.
   Draai: node --test test/marketing-kliks.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tijdzone = require('../server/kern/tijdzone');

const DAG1 = '2026-12-28', KAART = 'https://a.example/', MENU = 'https://b.example/', ACTIE = '/apps/foodcourt.html?zaak=ZAAK&campagne=ab12cd34';
function maak(data) {
  const db = { data: data || {} };
  let n = 0, dag = DAG1;
  const k = require('../server/kern/marketing/kliks')({ db, save: () => { n++; }, vandaag: () => dag });
  return { db, k, saves: () => n, naDagen: (d) => { dag = tijdzone.plusDagen(DAG1, d); } };
}

/* Wat rtmail.mailing teruggeeft, en wat de lezer daarna meldt: het nummer van de mailing
   (`z`) reist met de klik mee, het nummer van het bericht doet er niet toe. */
const mail = (zending, bezorgd) => ({ ok: true, zending, bezorgd });
const klikken = (k, zending, url, keer) => { for (let i = 0; i < keer; i++) assert.equal(k.klik('m' + i, url, zending).geteld, true, 'tellen gaat door'); };
const zie = (k, zaak = 'ZAAK') => k.perMail(zaak).mails.map((m) => [m.kliks, m.tekst, m.perLink]);

test('registreren en klikken tellen per mail en per link', () => {
  const { k, db, saves, naDagen } = maak();
  assert.deepEqual(k.telMail('ZAAK', 'v1', mail('z1', 6), 'Winterkaart'), { ok: true, geregistreerd: 6 });
  klikken(k, 'z1', KAART, 5); klikken(k, 'z1', MENU, 6); klikken(k, 'z1', ACTIE, 1);
  assert.equal(saves(), 13);
  const echt = db.data.marketingkliks.ZAAK.v1;
  assert.deepEqual([echt.kliks, echt.perLink], [12, { [KAART]: 5, [MENU]: 6, [ACTIE]: 1 }]);
  naDagen(1);
  const r = k.perMail('ZAAK');
  assert.equal(r.mails.length, 1);
  assert.deepEqual([r.mails[0].titel, r.mails[0].ontvangers, r.mails[0].kliks, r.mails[0].tekst], ['Winterkaart', 6, 12, '12 kliks bij 6 ontvangers']);
  assert.deepEqual(r.mails[0].perLink, [{ url: MENU }, { url: KAART }], 'de meest geopende voorop, en wie de vijf niet haalde staat er niet bij');
  assert.match(r.nietGemeten, /Wie klikte/);
});

/* Een lid klikt op de campagnelink en reserveert een minuut later. Naast die reservering
   met codenaam mag er op dit scherm niets verspringen. */
test('de zaak ziet de stand van gisteravond: op het moment van een klik verspringt er niets, ook de volgorde niet', () => {
  const { k, naDagen } = maak();
  k.telMail('ZAAK', 'v1', mail('z1', 9), 'Kerst');
  const leeg = k.perMail('ZAAK');
  assert.deepEqual(zie(k), [[null, 'nog geen 5 kliks bij 9 ontvangers', []]]);
  klikken(k, 'z1', ACTIE, 1);
  assert.deepEqual(k.perMail('ZAAK'), leeg, 'van 0 naar 1');
  klikken(k, 'z1', ACTIE, 5); klikken(k, 'z1', KAART, 7);
  assert.deepEqual(k.perMail('ZAAK'), leeg, 'ook niet als de vijf vandaag wordt gehaald');
  naDagen(1);
  const morgen = k.perMail('ZAAK');
  assert.deepEqual(zie(k), [[13, '13 kliks bij 9 ontvangers', [{ url: KAART }, { url: ACTIE }]]]);
  klikken(k, 'z1', ACTIE, 1);
  assert.deepEqual(k.perMail('ZAAK'), morgen, 'van 13 naar 14');
  klikken(k, 'z1', ACTIE, 4); klikken(k, 'z1', MENU, 5);
  assert.deepEqual(k.perMail('ZAAK'), morgen, 'de campagnelink staat nu voorop en er is er een bij, maar dat ziet de zaak pas morgen');
  naDagen(2);
  assert.deepEqual(zie(k), [[23, '23 kliks bij 9 ontvangers', [{ url: ACTIE }, { url: KAART }, { url: MENU }]]]);
  // een klok die teruggaat laat de stand van nu ook niet zien
  naDagen(1);
  assert.deepEqual(k.perMail('ZAAK'), morgen);
});

test('van 0 tot en met 4 staat er altijd hetzelfde, per mail en per link', () => {
  const beeld = [0, 1, 4].map((n) => {
    const { k, naDagen } = maak();
    k.telMail('ZAAK', 'v1', mail('z1', 9), 'Kerst');
    klikken(k, 'z1', ACTIE, n);
    naDagen(1);
    return zie(k);
  });
  for (const b of beeld) assert.deepEqual(b, [[null, 'nog geen 5 kliks bij 9 ontvangers', []]]);
  const { k, naDagen } = maak();
  k.telMail('ZAAK', 'v1', mail('z1', 9), 'Kerst');
  klikken(k, 'z1', KAART, 5); klikken(k, 'z1', ACTIE, 2);
  naDagen(1);
  assert.deepEqual(zie(k), [[7, '7 kliks bij 9 ontvangers', [{ url: KAART }]]]);
  /* Zeven in totaal en vijf op de kaart is twee op de campagnelink. Daarom draagt een link
     nergens een getal, en het antwoord zegt niet dat er iets ontbreekt. */
  const uit = JSON.stringify(k.perMail('ZAAK').mails);
  assert.equal(uit.includes('campagne'), false);
  assert.equal(/"(kliks|aantal)":5/.test(uit), false);
  const uitleg = k.perMail('ZAAK').nietGemeten;
  assert.match(uitleg, /stand van gisteravond/);
  assert.match(uitleg, /Onder de 5 kliks noemen wij geen aantal/);
});

test('lezen schrijft niets, ook niet op een nieuwe dag', () => {
  const { k, db, saves, naDagen } = maak();
  k.telMail('A', 'v1', mail('z1', 6), 'x');
  klikken(k, 'z1', KAART, 6);
  const voor = saves(), beeld = JSON.stringify(db.data);
  k.perMail('A'); k.perMail('B');
  naDagen(1);
  assert.deepEqual(zie(k, 'A'), [[6, '6 kliks bij 6 ontvangers', [{ url: KAART }]]], 'de lezing kiest de stand, zij zet hem niet');
  assert.equal(saves(), voor);
  assert.equal(JSON.stringify(db.data), beeld);
});

test('onder de vijf ontvangers ook geen kliks: een klik wijst dan een mens aan', () => {
  const { k, naDagen } = maak();
  k.telMail('ZAAK', 'klein', mail('zk', 4), 'Kleine kring');
  klikken(k, 'zk', KAART, 6);
  naDagen(1);
  const m = k.perMail('ZAAK').mails[0];
  assert.deepEqual([m.ontvangers, m.kliks, m.perLink], [null, null, []]);
  assert.equal(m.tekst, 'kliks blijven dicht bij minder dan 5 ontvangers');
  k.telMail('ZAAK', 'vijf', mail('zv', 5), 'Net genoeg');
  klikken(k, 'zv', KAART, 6);
  naDagen(2);
  assert.equal(k.perMail('ZAAK').mails.find((x) => x.ref === 'vijf').tekst, '6 kliks bij 5 ontvangers');
});

test('een onbekend bericht of een lege registratie telt niets en schrijft niets', () => {
  const { k, saves } = maak();
  assert.equal(k.telMail('ZAAK', 'v1', mail('z1', 0), 'x').geregistreerd, 0);
  assert.equal(k.telMail('ZAAK', 'v1', null, 'x').geregistreerd, 0);
  assert.equal(k.telMail('ZAAK', 'v1', { error: 'vol' }, 'x').geregistreerd, 0);
  assert.equal(k.telMail('', 'v1', mail('z1', 1), 'x').geregistreerd, 0);
  assert.equal(k.telMail('ZAAK', '', mail('z1', 1), 'x').geregistreerd, 0);
  assert.equal(k.klik('onbekend', 'https://a.example/').geteld, false);
  assert.equal(k.klik('onbekend', 'https://a.example/', 'z1').geteld, false);
  assert.equal(saves(), 0);
  assert.deepEqual(k.perMail('ZAAK').mails, []);
});

test('een zaak ziet alleen haar eigen mails, zonder nummer van een bericht of mailing', () => {
  const { k, naDagen } = maak();
  k.telMail('A', 'v1', mail('zending-a', 6), 'Van A');
  k.telMail('B', 'v2', mail('zending-b', 6), 'Van B');
  for (let i = 0; i < 6; i++) k.klik('m2-b', 'https://b.example/', 'zending-b');
  naDagen(1);
  const a = k.perMail('A');
  assert.deepEqual(a.mails.map((m) => [m.titel, m.kliks]), [['Van A', null]]);
  assert.equal(k.perMail('B').mails[0].kliks, 6);
  assert.doesNotMatch(JSON.stringify([a, k.perMail('B')]), /zending-|m2-b/);
});

test('de oudste mails vallen weg, en kliks daarop tellen dan niet meer', () => {
  const { k, db } = maak();
  for (let i = 0; i < 201; i++) {
    k.telMail('A', 'v' + i, mail('z' + i, 1), 't' + i);
    db.data.marketingkliks.A['v' + i].op = new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString();
  }
  const r = k.perMail('A');
  assert.equal(r.mails.length, 200);
  assert.equal(r.mails.some((m) => m.ref === 'v0'), false);
  assert.equal(k.klik('m0', 'https://a.example/', 'z0').geteld, false);
  assert.equal(db.data.marketingklikindex.z0, undefined);
  assert.equal(k.klik('m200', 'https://a.example/', 'z200').geteld, true);
});

test('het aantal links per mail is begrensd; bestaande links tellen door', () => {
  const { k, db, naDagen } = maak();
  k.telMail('A', 'v1', mail('z1', 6), 'x');
  for (let i = 0; i < 45; i++) k.klik('m1', 'https://l' + i + '.example/', 'z1');
  for (let i = 0; i < 4; i++) k.klik('m1', 'https://l39.example/', 'z1');
  const echt = db.data.marketingkliks.A.v1;
  assert.deepEqual([Object.keys(echt.perLink).length, echt.perLink['https://l39.example/']], [40, 5]);
  naDagen(1);
  assert.deepEqual(zie(k, 'A'), [[49, '49 kliks bij 6 ontvangers', [{ url: 'https://l39.example/' }]]]);
});

test('is het aantal van de mailing dicht, dan ook de kliks, hoe groot hij ook was', () => {
  const { k, naDagen } = maak();
  k.telMail('ZAAK', 'groot', mail('zg', 6), 'Winterkaart', true);
  k.telMail('ZAAK', 'klein', mail('zk', 1), 'Winterkaart', true);
  klikken(k, 'zg', KAART, 6); klikken(k, 'zk', KAART, 1);
  naDagen(1);
  const r = k.perMail('ZAAK').mails;
  assert.deepEqual(r.map((m) => [m.ontvangers, m.kliks, m.perLink, m.tekst]), Array(2).fill([null, null, [],
    'kliks blijven dicht: er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten']));
});

/* DE KLIKS VAN EEN GROTE MAILING telden tot 22 december 2026 niet verder dan de eerste
   duizend ontvangers: de index hield een regel per bericht bij, met een plafond. */
test('bij drieduizend ontvangers telt elke klik, en de index draagt een regel per mailing', () => {
  const { k, db, naDagen } = maak();
  k.telMail('ZAAK', 'groot', mail('z1', 3000), 'Winterkaart');
  for (let i = 0; i < 3000; i++) k.klik('m' + i, 'https://a.example/', 'z1');
  naDagen(1);
  assert.equal(k.perMail('ZAAK').mails[0].tekst, '3000 kliks bij 3000 ontvangers');
  assert.deepEqual(db.data.marketingklikindex, { z1: { zaak: 'ZAAK', ref: 'groot' } });
});

test('een mail van voor 22 december 2026, met een regel per bericht, telt door', () => {
  const { k, naDagen } = maak({ marketingkliks: { ZAAK: { oud: { titel: 'Herfst', op: '2026-12-01T10:00:00.000Z', ontvangers: 6, kliks: 7, perLink: { [KAART]: 7 } } } },
    marketingklikindex: { m1: { zaak: 'ZAAK', ref: 'oud' }, m2: { zaak: 'ZAAK', ref: 'oud' } } });
  assert.equal(k.klik('m2', KAART, null).geteld, true);
  naDagen(1);
  assert.deepEqual(zie(k), [[8, '8 kliks bij 6 ontvangers', [{ url: KAART }]]]);
});

/* Een mail van voor de dagstand (tot 27 december 2026) heeft geen dag. Niemand weet of haar
   getal van gisteren is of van net. Na de eerstvolgende telling van de zaak, op welke mail
   ook, is een dag later van al haar mails bekend hoe het er gisteravond voor stond. */
test('mails van voor de dagstand: eerst hooguit "5 of meer", en een dag na de volgende telling weer het getal', () => {
  const oud = (kliks, perLink) => ({ titel: 'Oud', op: '2026-12-01T10:00:00.000Z', ontvangers: 40, kliks, perLink });
  const data = () => ({ marketingkliks: { ZAAK: { weinig: oud(4, { [KAART]: 4 }), veel: oud(12, { [KAART]: 9, [ACTIE]: 3 }), stil: oud(250, { [MENU]: 250 }) } },
    marketingklikindex: { zw: { zaak: 'ZAAK', ref: 'weinig' }, zv: { zaak: 'ZAAK', ref: 'veel' } } });
  const per = (k) => Object.fromEntries(k.perMail('ZAAK').mails.filter((m) => m.titel === 'Oud').map((m) => [m.ref, [m.kliks, m.tekst, m.perLink]]));
  const WEINIG = [null, 'nog geen 5 kliks bij 40 ontvangers', []], ruim = (url) => [null, '5 of meer kliks bij 40 ontvangers', [{ url }]];

  const a = maak(data());
  const toen = per(a.k);
  assert.deepEqual(toen, { weinig: WEINIG, veel: ruim(KAART), stil: ruim(MENU) });
  klikken(a.k, 'zw', KAART, 1); klikken(a.k, 'zv', ACTIE, 2);
  assert.deepEqual(per(a.k), toen, 'dezelfde dag verandert er niets');
  a.naDagen(1);
  assert.deepEqual(per(a.k), { weinig: [5, '5 kliks bij 40 ontvangers', [{ url: KAART }]], veel: [14, '14 kliks bij 40 ontvangers', [{ url: KAART }, { url: ACTIE }]],
    stil: [250, '250 kliks bij 40 ontvangers', [{ url: MENU }]] });

  const b = maak(data());
  b.k.telMail('ZAAK', 'nieuw', mail('zn', 9), 'Nieuw');
  assert.deepEqual(per(b.k), toen, 'een nieuwe mailing laat vandaag ook niets verspringen');
  b.naDagen(1);
  assert.deepEqual(per(b.k), { weinig: WEINIG, veel: [12, '12 kliks bij 40 ontvangers', [{ url: KAART }]], stil: [250, '250 kliks bij 40 ontvangers', [{ url: MENU }]] });
});
