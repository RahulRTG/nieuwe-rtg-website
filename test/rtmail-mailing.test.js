/* Een mailing van een zaak (server/kern/rtmail-bezorg.js) en een vol postsysteem
   (server/kern/rtmail-ruimte.js).

   Tot 22 december 2026 wiste een nieuwsbrief stil de oudste post van andere leden, ook onder
   juridische bewaring, en liep hij bij elke ontvanger de hele opslag door: bij duizend
   ontvangers stond de site anderhalve minuut stil. Hier staat wat ervoor in de plaats kwam.
   Draai: node --test test/rtmail-mailing.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { VOL, REDEN } = require('../server/kern/rtmail-ruimte');

const DAG = 86400e3, geleden = (dagen) => new Date(Date.now() - dagen * DAG).toISOString();
const ZAAK = 'kikunoi@partner.rtg';
const lid = (i) => 'lid-' + i + '@rtgpass.rtg';

function huis(max, berichten = [], vakken = {}) {
  const db = { data: { rtmail: { berichten }, rtmailBewaar: { vakken, vernietigingen: [] } } };
  let n = 0; const perSleutel = [];
  const save = () => { n++; }; save.sleutels = (k) => { perSleutel.push(k); };
  const rtmail = require('../server/kern/rtmail')({ db, save, crypto, integriteitSleutel: Buffer.alloc(32, 1), max });
  const bewaar = require('../server/kern/rtmail-bewaar')({ db, save, rtmail, recht: { poort: () => ({ ok: true }), mag: () => ({ ok: true }), log() {} } });
  return { db, rtmail, bewaar, saves: () => n, perSleutel, post: () => db.data.rtmail.berichten, sporen: () => db.data.rtmailBewaar.vernietigingen };
}
const gewoon = (id, dagen, van = lid(900), naar = lid(901), meer = {}) => ({ id, draad: id, van, naar, onderwerp: 'Gewone post', tekst: 'Tot zaterdag.', soort: 'bericht', bron: 'lid', at: geleden(dagen), ...meer });
const brief = (id, dagen, naar = lid(902), meer = {}) => ({ id, draad: id, van: 'hoshi@partner.rtg', naar, onderwerp: 'Nieuws', tekst: 'De kaart.', soort: 'nieuwsbrief', bron: 'zaak', at: geleden(dagen), ...meer });
const stuur = (h, aantal, meer = {}) => h.rtmail.mailing({ van: ZAAK, onderwerp: 'Winterkaart', tekst: 'Zie https://a.example/kaart', soort: 'nieuwsbrief', bron: 'zaak', ...meer }, Array.from({ length: aantal }, (_, i) => lid(i)));

/* EEN HANDELING. Hoe vaak de oude post gelezen wordt mag niet van het aantal ontvangers
   afhangen; daarom telt de voorraad zelf mee hoe vaak iemand haar leest. */
test('een mailing loopt de opslag niet per ontvanger door, en bewaart een keer', () => {
  let gelezen = 0;
  const voorraad = Array.from({ length: 300 }, (_, i) => {
    const m = gewoon('oud' + i, 1), soort = m.soort;
    Object.defineProperty(m, 'soort', { enumerable: true, get() { gelezen++; return soort; } });
    return m;
  });
  const h = huis(5000, voorraad), r = stuur(h, 1200);
  assert.deepEqual([r.ok, r.bezorgd, h.saves()], [true, 1200, 1]);
  assert.ok(gelezen <= 300 * 5, 'de voorraad van 300 berichten is ' + gelezen + ' keer gelezen bij 1200 ontvangers');
  assert.equal(h.post().length, 1500);
});

test('elke ontvanger krijgt zijn eigen gezegelde brief, en ziet niet hoeveel anderen hem kregen', () => {
  const h = huis(5000), r = stuur(h, 40), brieven = h.post();
  assert.equal(new Set(brieven.map((m) => m.id)).size, 40);
  assert.equal(new Set(brieven.map((m) => m.naar)).size, 40);
  assert.ok(brieven.every((m) => h.rtmail.controleerIntegriteit(m) === 'ongeschonden' && m.draad === m.id));
  const [b] = h.rtmail.postvak(lid(7));
  assert.deepEqual([b.onderwerp, b.bron, b.vertrouwd, b.links.externeLinks], ['Winterkaart', 'zaak', true, ['https://a.example/kaart']]);
  assert.ok(!('zending' in b) && !JSON.stringify(b).includes(r.zending), 'het nummer en de omvang zijn niet voor de ontvanger');
  assert.equal(h.rtmail.zendingVan(lid(7), b.id), r.zending);
  assert.equal(h.rtmail.zendingVan(lid(8), b.id), null, 'alleen voor het eigen postvak');
  assert.equal(h.rtmail.zendingVan(lid(7), 'onbekend'), null);
});

test('zonder geldige ontvanger gaat er niets weg; een onbruikbaar adres telt niet mee', () => {
  const h = huis(100);
  assert.match(h.rtmail.mailing({ van: ZAAK, onderwerp: 'x', tekst: 'y', soort: 'nieuwsbrief', bron: 'zaak' }, ['', null]).error, /niemand/);
  assert.match(h.rtmail.mailing({ van: ZAAK, onderwerp: 'x', tekst: 'y', soort: 'nieuwsbrief', bron: 'zaak' }, undefined).error, /niemand/);
  assert.match(h.rtmail.mailing({ van: ZAAK, onderwerp: 'x', tekst: 'y', soort: 'bericht', bron: 'zaak' }, [lid(1)]).error, /geen mailing/);
  assert.deepEqual([h.post().length, h.saves()], [0, 0]);
  assert.equal(h.rtmail.mailing({ van: ZAAK, onderwerp: 'x', tekst: 'y', soort: 'nieuwsbrief', bron: 'zaak' }, ['', lid(1)]).bezorgd, 1);
});

/* TWEE KEER HETZELFDE BINNEN EEN MINUUT. De verzonden post plakte twee mailings met dezelfde
   tekst aan elkaar: twee keer drie ontvangers werd "6 ontvangers", en zo verried de
   lijst een aantal dat nergens anders getoond werd. */
test('twee gelijke mailings kort na elkaar zijn twee regels, elk met haar eigen aantal', () => {
  const h = huis(100);
  stuur(h, 3); stuur(h, 3);
  const v = h.rtmail.verzonden(ZAAK);
  assert.equal(v.length, 2);
  assert.deepEqual(v.map((r) => r.massa.aantal), [null, null], 'drie en drie blijven allebei onder de vijf');
  assert.doesNotMatch(JSON.stringify(v), /"aantal":6|zending/);
  stuur(h, 8);
  assert.deepEqual(h.rtmail.verzonden(ZAAK).map((r) => r.massa.aantal), [8, null, null]);
});

test('het aantal van een mailing verschuift niet als een ontvanger zijn brief laat wissen', () => {
  const h = huis(100); stuur(h, 8);
  h.db.data.rtmail.berichten = h.post().filter((m) => m.naar !== lid(3));
  assert.equal(h.rtmail.verzonden(ZAAK)[0].massa.aantal, 8);
});

/* VOL. */
test('een mailing verdringt nooit gewone post: zij gaat dan niet weg, ook niet voor een deel', () => {
  const h = huis(10, Array.from({ length: 8 }, (_, i) => gewoon('oud' + i, 400)));
  const voor = JSON.stringify(h.db.data);
  assert.equal(stuur(h, 3).error, VOL.massa);
  assert.deepEqual([JSON.stringify(h.db.data), h.saves()], [voor, 0], 'er is niets veranderd en niets bewaard');
  assert.equal(stuur(h, 2).bezorgd, 2, 'wat wel past gaat gewoon weg');
});

test('een mailing krijgt de plaats van mailings van langer dan dertig dagen geleden, niet van een verse', () => {
  const oud = [brief('vers', 2), brief('jong', 29), brief('o1', 31, lid(910)), brief('o2', 60, lid(911)), gewoon('g', 300)];
  const h = huis(5, oud);
  assert.equal(stuur(h, 3).error, VOL.massa, 'er zijn er maar twee oud genoeg');
  assert.equal(stuur(h, 1).ok, true);
  assert.deepEqual(h.post().slice(1).map((m) => m.id), ['vers', 'jong', 'o1', 'g'], 'de oudste mailing ging het eerst');
  const [regel] = h.sporen();
  assert.deepEqual([regel.postvak, regel.plek, regel.aantal, regel.reden, regel.door], ['*', 'vol', 1, REDEN.massa, 'rtg']);
  assert.doesNotMatch(JSON.stringify(regel), /hoshi|911|Nieuws|kaart/i, 'geen zaak, geen ontvanger, geen inhoud');
  assert.equal(stuur(h, 1).ok, true);
  assert.deepEqual(h.sporen().map((v) => v.aantal), [2], 'dezelfde dag telt door in dezelfde regel');
  assert.deepEqual(h.bewaar.bewijs(lid(1)).map((v) => v.aantal), [2], 'en elk postvak leest hem mee');
});

test('wat een ontvanger bewaarde of beantwoordde, verdringt een mailing niet', () => {
  const vak = (v) => ({ vak: { lid902: { map: 'in', labels: [], favoriet: false, sluimert: null, ...v } } });
  const h = huis(6, [brief('ster', 90, lid(902), vak({ favoriet: true })), brief('etiket', 90, lid(902), vak({ labels: ['reis'] })),
    brief('archief', 90, lid(902), vak({ map: 'archief' })), brief('sluimer', 90, lid(902), vak({ sluimert: 1 })), brief('vraag', 90, lid(903))]);
  h.post().push(gewoon('antwoord', 80, lid(903), 'hoshi@partner.rtg', { antwoordOp: 'vraag', draad: 'vraag' })); // nu zes, en zo is het vol
  assert.equal(stuur(h, 1).error, VOL.massa, 'er hoeft er maar een weg, en geen enkele mag');
  assert.equal(h.post().length, 6);
});

test('gewone post krijgt eerst de plaats van een mailing, hoe vers ook, en daarna van de oudste gewone post', () => {
  const h = huis(3, [brief('m', 1), gewoon('jong', 5, lid(1), lid(2)), gewoon('oud', 50, lid(3), lid(4))]);
  const een = h.rtmail.stuur({ van: lid(5), naar: lid(6), onderwerp: 'Hoi', tekst: 'Een', bron: 'lid' });
  assert.deepEqual(h.post().map((m) => m.id), [een.id, 'jong', 'oud']);
  h.rtmail.stuur({ van: lid(5), naar: lid(6), onderwerp: 'Hoi', tekst: 'Twee', bron: 'lid' });
  assert.deepEqual(h.post().map((m) => m.id).slice(1), [een.id, 'jong']);
  // de afzender en de ontvanger lezen allebei dat er iets verdween; een ander leest alleen de huisregel
  for (const a of [lid(3), lid(4)]) assert.deepEqual(h.bewaar.bewijs(a).map((v) => [v.postvak, v.aantal]).sort(), [['*', 1], [a.split('@')[0].replace('-', ''), 1]]);
  assert.deepEqual(h.bewaar.bewijs(lid(1)).map((v) => v.postvak), ['*']);
  assert.doesNotMatch(JSON.stringify(h.sporen()), /Gewone post|zaterdag/, 'het feit, niet de inhoud');
});

test('uit een postvak onder juridische bewaring verdwijnt niets, ook niet als alles vol is', () => {
  const vast = { lid4: { dagen: 0, bewaring: { zaak: 'Geschil 12' } }, lid902: { dagen: 0, bewaring: { zaak: 'Geschil 13' } } };
  const h = huis(4, [gewoon('vrij', 1, lid(7), lid(8)), gewoon('ontvangen', 400, lid(3), lid(4)), gewoon('verstuurd', 500, lid(4), lid(3)), brief('reclame', 90)], vast);
  assert.equal(stuur(h, 1).error, VOL.massa, 'de brief ligt in een postvak onder bewaring');
  const een = h.rtmail.stuur({ van: lid(5), naar: lid(6), onderwerp: 'Hoi', tekst: 'Een', bron: 'lid' });
  assert.deepEqual(h.post().map((m) => m.id), [een.id, 'ontvangen', 'verstuurd', 'reclame'], 'het jongste maar vrije bericht ging, de rest bleef');
  // ligt alles onder bewaring, dan is vol een weigering
  h.db.data.rtmailBewaar.vakken.lid5 = { dagen: 0, bewaring: { zaak: 'Geschil 14' } };
  const saves = h.saves();
  assert.equal(h.rtmail.stuur({ van: lid(9), naar: lid(10), onderwerp: 'Hoi', tekst: 'Twee', bron: 'lid' }).error, VOL.los);
  assert.deepEqual([h.post().length, h.saves()], [4, saves]);
});

test('een systeemseintje bewaart alleen de post, tenzij er iets plaats maakte: dan ook de regel daarover', () => {
  const h = huis(2, [gewoon('a', 3)]);
  h.rtmail.systeemStuur(lid(1), 'Uw afspraak', 'Morgen om tien uur.');
  assert.deepEqual([h.perSleutel, h.saves()], [[['rtmail']], 0]);
  h.rtmail.systeemStuur(lid(1), 'Uw afspraak', 'Verzet naar elf uur.');
  assert.deepEqual([h.perSleutel.length, h.saves(), h.sporen().length], [1, 1, 2]);
});

test('de regels van een postvak draaien bij elke brief, en een fout daarin houdt de rest niet tegen', () => {
  const h = huis(100), gezien = [];
  h.rtmail.zetNaBezorging((m) => { gezien.push(m.naar); if (m.naar === lid(1)) throw new Error('kapotte regel'); });
  const fout = console.warn; console.warn = () => {};
  try { assert.equal(stuur(h, 4).bezorgd, 4); } finally { console.warn = fout; }
  assert.equal(gezien.length, 4);
});
