/* De Email Analyst (server/kern/marketing/kliks.js, MARKETING.md par. 6.6a):
   kliks per mail en per link, nooit wie. Draai: node --test test/marketing-kliks.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = () => { const db = { data: {} }; let n = 0; return { db, saves: () => n, k: require('../server/kern/marketing/kliks')({ db, save: () => { n++; } }) }; };

/* Wat rtmail.mailing teruggeeft, en wat de lezer daarna meldt: het nummer van de mailing
   (`z`) reist met de klik mee, het nummer van het bericht doet er niet toe. */
const mail = (zending, bezorgd) => ({ ok: true, zending, bezorgd });

test('registreren en klikken tellen per mail en per link', () => {
  const { k, saves } = maak();
  assert.deepEqual(k.telMail('ZAAK', 'v1', mail('z1', 6), 'Winterkaart'), { ok: true, geregistreerd: 6 });
  assert.equal(k.klik('m1', 'https://a.example/', 'z1').geteld, true);
  assert.equal(k.klik('m2', 'https://a.example/', 'z1').geteld, true);
  assert.equal(k.klik('m2', 'https://b.example/', 'z1').geteld, true);
  const r = k.perMail('ZAAK');
  assert.equal(r.mails.length, 1);
  assert.equal(r.mails[0].kliks, 3);
  assert.equal(r.mails[0].ontvangers, 6);
  assert.equal(r.mails[0].tekst, '3 kliks bij 6 ontvangers');
  assert.equal(r.mails[0].titel, 'Winterkaart');
  assert.deepEqual(r.mails[0].perLink, [{ url: 'https://a.example/', kliks: 2 }, { url: 'https://b.example/', kliks: 1 }]);
  assert.match(r.nietGemeten, /Wie klikte/);
  assert.equal(saves(), 4);
});

test('onder de vijf ontvangers ook geen kliks: een klik wijst dan een mens aan', () => {
  const { k } = maak();
  k.telMail('ZAAK', 'klein', mail('zk', 4), 'Kleine kring');
  assert.equal(k.klik('m2', 'https://a.example/', 'zk').geteld, true, 'tellen gaat door');
  const m = k.perMail('ZAAK').mails[0];
  assert.deepEqual([m.ontvangers, m.kliks, m.perLink], [null, null, []]);
  assert.equal(m.tekst, 'kliks blijven dicht bij minder dan 5 ontvangers');
  k.telMail('ZAAK', 'vijf', mail('zv', 5), 'Net genoeg');
  k.klik('m9', 'https://a.example/', 'zv');
  assert.equal(k.perMail('ZAAK').mails.find((x) => x.ref === 'vijf').tekst, '1 klik bij 5 ontvangers');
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
  const { k } = maak();
  k.telMail('A', 'v1', mail('zending-a', 6), 'Van A');
  k.telMail('B', 'v2', mail('zending-b', 6), 'Van B');
  k.klik('m2-b', 'https://b.example/', 'zending-b');
  const a = k.perMail('A');
  assert.deepEqual(a.mails.map((m) => m.titel), ['Van A']);
  assert.equal(a.mails[0].kliks, 0);
  assert.equal(k.perMail('B').mails[0].kliks, 1);
  assert.doesNotMatch(JSON.stringify([a, k.perMail('B')]), /zending-|m2-b/);
});

test('lezen schrijft niets', () => {
  const { k, saves } = maak();
  k.telMail('A', 'v1', mail('z1', 1), 'x');
  const voor = saves();
  k.perMail('A'); k.perMail('B');
  assert.equal(saves(), voor);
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
  const { k } = maak();
  k.telMail('A', 'v1', mail('z1', 6), 'x');
  for (let i = 0; i < 45; i++) k.klik('m1', 'https://l' + i + '.example/', 'z1');
  k.klik('m1', 'https://l0.example/', 'z1');
  const m = k.perMail('A').mails[0];
  assert.equal(m.perLink.length, 40);
  assert.equal(m.kliks, 46);
  assert.equal(m.perLink[0].url, 'https://l0.example/');
  assert.equal(m.perLink[0].kliks, 2);
});

test('is het aantal van de mailing dicht, dan ook de kliks, hoe groot hij ook was', () => {
  const { k } = maak();
  k.telMail('ZAAK', 'groot', mail('zg', 6), 'Winterkaart', true);
  k.telMail('ZAAK', 'klein', mail('zk', 1), 'Winterkaart', true);
  for (const z of ['zg', 'zg', 'zk']) assert.equal(k.klik('m1', 'https://a.example/', z).geteld, true, 'tellen gaat door');
  const r = k.perMail('ZAAK').mails;
  assert.deepEqual(r.map((m) => [m.ontvangers, m.kliks, m.perLink, m.tekst]), Array(2).fill([null, null, [],
    'kliks blijven dicht: er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten']));
});

/* DE KLIKS VAN EEN GROTE MAILING telden tot 22 december 2026 niet verder dan de eerste
   duizend ontvangers: de index hield een regel per bericht bij, met een plafond. */
test('bij drieduizend ontvangers telt elke klik, en de index draagt een regel per mailing', () => {
  const { k, db } = maak();
  k.telMail('ZAAK', 'groot', mail('z1', 3000), 'Winterkaart');
  for (let i = 0; i < 3000; i++) k.klik('m' + i, 'https://a.example/', 'z1');
  assert.equal(k.perMail('ZAAK').mails[0].tekst, '3000 kliks bij 3000 ontvangers');
  assert.deepEqual(db.data.marketingklikindex, { z1: { zaak: 'ZAAK', ref: 'groot' } });
});

test('een mail van voor 22 december 2026, met een regel per bericht, telt door', () => {
  const { k, db } = maak();
  db.data.marketingkliks = { ZAAK: { oud: { titel: 'Herfst', op: '2026-12-01T10:00:00.000Z', ontvangers: 6, kliks: 2, perLink: { 'https://a.example/': 2 } } } };
  db.data.marketingklikindex = { m1: { zaak: 'ZAAK', ref: 'oud' }, m2: { zaak: 'ZAAK', ref: 'oud' } };
  assert.equal(k.klik('m2', 'https://a.example/', null).geteld, true);
  assert.equal(k.perMail('ZAAK').mails[0].tekst, '3 kliks bij 6 ontvangers');
});
