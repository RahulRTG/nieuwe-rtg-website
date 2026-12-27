/* EEN LINK BINNEN HET HUIS (public/shared/huislink.js).

   Een aanmeldlink of campagnelink van een zaak wordt klikbaar op haar site, op De
   Salon en in RTMAIL. De tekst eromheen is van een ander. Deze toets houdt daarom
   vooral vast wat NIET klikbaar wordt:
     1.   alleen de vormen die het huis zelf maakt, en dat zijn ze ook echt;
     2.   geen ander scherm, geen ander adres, niets erachter geplakt;
     3-4. in een tekst: alle opmaak van een ander blijft tekst, en er gaat geen
          teken verloren;
     5.   voor wie buiten RTG leest staat het hele adres erbij;
     6.   de schermen gebruiken deze module.
   Draai: node --test test/huislink.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../public/shared/huislink');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const POST = '/apps/mijnmall.html?postvan=KIKUNOI';
const CAMPAGNE = '/apps/mall.html?zaak=KIKUNOI&campagne=ab12cd34';
const bron = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('1. de links die het huis maakt, zijn huislinks', () => {
  /* Niet een voorbeeld, maar wat de campagnemodule en de Lead Magnet echt uitgeven. */
  const db = { data: { suppliers: [{ code: 'KIKUNOI' }] } };
  const campagnes = require('../server/kern/marketing/campagnes')({ db, save: () => {} });
  for (const waar of ['mall', 'foodcourt']) for (let i = 0; i < 20; i++) {
    const { link } = campagnes.campagneMaak('KIKUNOI', 'Winter ' + i, waar, 'mgr').campagne;
    assert.equal(L.is(link), true, link);
  }
  const m = require('../server/kern/marketing')({ db, save: () => {}, uitgangen: {} });
  m.dossier.zet('KIKUNOI', { versie: 0, voice: { aanspreekvorm: 'u' }, publiek: 'Gasten.', uitgangen: ['website'] }, 'mgr');
  const lead = require('../server/kern/marketing/studio')({ dossier: m.dossier, balie: m.balie, bron: {} }).leadMagneet('KIKUNOI');
  assert.equal(lead.link, POST);
  assert.equal(L.is(lead.link), true);
  assert.deepEqual(L.alle(lead.voorstel.concept), [POST], 'ook zoals hij in de tekst staat');
});

test('2. niets anders is een huislink', () => {
  for (const v of ['', null, undefined, 'https://rtg.example' + POST, '//evil.nl' + POST, 'javascript:alert(1)', POST + '"onclick=x', POST + '\n', ' ' + POST,
    POST + '&terug=//evil.nl', '/apps/mijnmall.html?postvan=', '/apps/mijnmall.html?postvan=A B', '/apps/app.html?postvan=KIKUNOI', '/apps/mijnmall.html?postvan=K&postvan=L',
    CAMPAGNE + 'x', CAMPAGNE.replace('ab12cd34', 'AB12CD34'), CAMPAGNE.replace('&campagne=ab12cd34', ''), '/apps/office.html?zaak=K&campagne=ab12cd34', POST + '#x', POST.replace('apps', 'APPS')
  ]) assert.equal(L.is(v), false, String(v));
});

test('3. in een tekst: alleen de link wordt een link, de rest blijft precies wat er stond', () => {
  const t = 'Meld u aan: ' + POST + '.\nOf boek (' + CAMPAGNE + ') <b>nu</b>\n' + CAMPAGNE;
  assert.deepEqual(L.alle(t), [POST, CAMPAGNE], 'direct na een haakje is het geen los woord');
  const uit = L.html(t, esc, 'huis');
  assert.equal((uit.match(/<a /g) || []).length, 2);
  assert.ok(uit.includes('<a data-huislink class="ds-huislink huis" href="' + esc(POST) + '">' + esc(POST) + '</a>.'));
  assert.ok(uit.includes('&lt;b&gt;nu&lt;/b&gt;'));
  assert.equal(uit.replace(/<a [^>]*>|<\/a>/g, ''), esc(t), 'er gaat niets af en er komt niets bij');
});

test('4. twee links achter elkaar, een link als hele tekst, en geen link', () => {
  assert.equal((L.html(POST + ' ' + CAMPAGNE, esc).match(/<a /g) || []).length, 2);
  assert.equal(L.html(POST, esc), '<a data-huislink class="ds-huislink" href="' + POST + '">' + POST + '</a>');
  assert.equal(L.html('Kijk op https://voorbeeld.nl' + POST, esc), 'Kijk op https://voorbeeld.nl' + POST);
  assert.equal(L.html(null, esc), '');
  assert.equal(L.html('<img src=x onerror=alert(1)>', esc), '&lt;img src=x onerror=alert(1)&gt;');
});

test('5. voor wie buiten RTG leest krijgt elke huislink het hele adres, en verder verandert er niets', () => {
  const t = 'Meld u aan: ' + POST + '.\nOf boek: ' + CAMPAGNE + '\nZie ook https://voorbeeld.nl' + POST + ' en /apps/app.html';
  assert.equal(L.voluit(t, 'https://rtg.voorbeeld'), 'Meld u aan: https://rtg.voorbeeld' + POST + '.\nOf boek: https://rtg.voorbeeld' + CAMPAGNE + '\nZie ook https://voorbeeld.nl' + POST + ' en /apps/app.html');
  assert.equal(L.voluit(null, 'https://rtg.voorbeeld'), '');
});

test('6. de drie schermen laden de module en gebruiken hem', () => {
  for (const p of ['public/apps/browser.html', 'public/apps/salon.html', 'public/apps/rtmail.html']) {
    const s = bron(p);
    assert.match(s, /<script src="\/shared\/huislink\.js(\?[^"]*)?"/, p + ' laadt de module');
    assert.match(s, /RTGHuislink\.(html|is|alle)\(/, p + ' gebruikt hem');
  }
});
