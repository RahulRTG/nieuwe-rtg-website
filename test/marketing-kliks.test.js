/* De Email Analyst (server/kern/marketing/kliks.js, MARKETING.md par. 6.6a):
   kliks per mail en per link, nooit wie. Draai: node --test test/marketing-kliks.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = () => { const db = { data: {} }; let n = 0; return { db, saves: () => n, k: require('../server/kern/marketing/kliks')({ db, save: () => { n++; } }) }; };

test('registreren en klikken tellen per mail en per link', () => {
  const { k, saves } = maak();
  assert.deepEqual(k.registreer('ZAAK', 'v1', ['m1', 'm2'], 'Winterkaart'), { ok: true, geregistreerd: 2 });
  assert.equal(k.klik('m1', 'https://a.example/').geteld, true);
  assert.equal(k.klik('m2', 'https://a.example/').geteld, true);
  assert.equal(k.klik('m2', 'https://b.example/').geteld, true);
  const r = k.perMail('ZAAK');
  assert.equal(r.mails.length, 1);
  assert.equal(r.mails[0].kliks, 3);
  assert.equal(r.mails[0].ontvangers, 2);
  assert.equal(r.mails[0].titel, 'Winterkaart');
  assert.deepEqual(r.mails[0].perLink, [{ url: 'https://a.example/', kliks: 2 }, { url: 'https://b.example/', kliks: 1 }]);
  assert.match(r.nietGemeten, /Wie klikte/);
  assert.equal(saves(), 4);
});

test('een onbekend bericht of een lege registratie telt niets en schrijft niets', () => {
  const { k, saves } = maak();
  assert.equal(k.registreer('ZAAK', 'v1', [], 'x').geregistreerd, 0);
  assert.equal(k.registreer('', 'v1', ['m1'], 'x').geregistreerd, 0);
  assert.equal(k.registreer('ZAAK', '', ['m1'], 'x').geregistreerd, 0);
  assert.equal(k.klik('onbekend', 'https://a.example/').geteld, false);
  assert.equal(saves(), 0);
  assert.deepEqual(k.perMail('ZAAK').mails, []);
});

test('een zaak ziet alleen haar eigen mails, zonder bericht-ids', () => {
  const { k } = maak();
  k.registreer('A', 'v1', ['m1'], 'Van A');
  k.registreer('B', 'v2', ['m2'], 'Van B');
  k.klik('m2', 'https://b.example/');
  const a = k.perMail('A');
  assert.deepEqual(a.mails.map((m) => m.titel), ['Van A']);
  assert.equal(a.mails[0].kliks, 0);
  assert.equal(JSON.stringify(a).includes('m1'), false);
  assert.equal(JSON.stringify(k.perMail('B')).includes('m2'), false);
});

test('lezen schrijft niets', () => {
  const { k, saves } = maak();
  k.registreer('A', 'v1', ['m1'], 'x');
  const voor = saves();
  k.perMail('A'); k.perMail('B');
  assert.equal(saves(), voor);
});

test('de oudste mails vallen weg, en hun berichten tellen dan niet meer', () => {
  const { k, db } = maak();
  for (let i = 0; i < 201; i++) {
    k.registreer('A', 'v' + i, ['m' + i], 't' + i);
    db.data.marketingkliks.A['v' + i].op = new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString();
  }
  const r = k.perMail('A');
  assert.equal(r.mails.length, 200);
  assert.equal(r.mails.some((m) => m.ref === 'v0'), false);
  assert.equal(k.klik('m0', 'https://a.example/').geteld, false);
  assert.equal(db.data.marketingklikindex.m0, undefined);
  assert.equal(k.klik('m200', 'https://a.example/').geteld, true);
});

test('het aantal links per mail is begrensd; bestaande links tellen door', () => {
  const { k } = maak();
  k.registreer('A', 'v1', ['m1'], 'x');
  for (let i = 0; i < 45; i++) k.klik('m1', 'https://l' + i + '.example/');
  k.klik('m1', 'https://l0.example/');
  const m = k.perMail('A').mails[0];
  assert.equal(m.perLink.length, 40);
  assert.equal(m.kliks, 46);
  assert.equal(m.perLink[0].url, 'https://l0.example/');
  assert.equal(m.perLink[0].kliks, 2);
});
