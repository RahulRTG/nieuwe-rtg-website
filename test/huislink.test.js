/* EEN LINK BINNEN HET HUIS (public/shared/huislink.js).

   Een aanmeldlink of campagnelink van een zaak wordt klikbaar op haar site, op De
   Salon en in RTMAIL. De tekst eromheen is van een ander. Deze toets houdt daarom
   vooral vast wat NIET klikbaar wordt:
     1.   alleen de vormen die het huis zelf maakt, en dat zijn ze ook echt;
     2.   geen ander scherm, geen ander adres, niets erachter geplakt;
     3-4. in een tekst: alle opmaak van een ander blijft tekst, en er gaat geen
          teken verloren; tussen haakjes of aanhalingstekens is het ook een link;
     5.   voor wie buiten RTG leest staat het hele adres erbij;
     6.   de schermen gebruiken deze module;
     7-8. op een scherm telt alleen het eigen domein ervoor mee, en de link gaat altijd
          naar het korte adres; een domein dat erop lijkt blijft tekst.
   Draai: node --test test/huislink.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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
  assert.deepEqual(L.alle(t), [POST, CAMPAGNE, CAMPAGNE], 'ook tussen haakjes');
  const uit = L.html(t, esc, 'huis');
  assert.equal((uit.match(/<a /g) || []).length, 3);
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

/* Wie "(/apps/...)" las, kon er niet op tikken, en voor Extern bleef het korte adres staan zonder dat iemand het zei. */
test('4b. tussen haakjes en aanhalingstekens is het ook een link; tegen een ander teken aan niet', () => {
  for (const [voor, na] of ['()', '[]', '""', "''", '“”', '„”', '‘’', '«»'].map((x) => x.split(''))) {
    const t = 'Meld u aan ' + voor + POST + na + ' en hoor het als eerste.';
    assert.deepEqual(L.alle(t), [POST], voor + na);
    assert.equal(L.voluit(t, 'https://rtg.voorbeeld'), t.replace(POST, 'https://rtg.voorbeeld' + POST), voor + na);
    assert.equal(L.html(t, esc), esc('Meld u aan ' + voor) + '<a data-huislink class="ds-huislink" href="' + POST + '">' + POST + '</a>' + esc(na + ' en hoor het als eerste.'), voor + na);
  }
  /* Een afgekapte link wijst naar een andere zaak: met een beletselteken eraan blijft het tekst. */
  for (const t of [POST + '…', 'x' + POST, 'https://voorbeeld.nl/' + POST, '=' + POST, ':' + POST, POST + '/', POST + '&x', POST + '#x']) assert.deepEqual(L.alle(t), [], t);
});

test('5. voor wie buiten RTG leest krijgt elke huislink het hele adres, en verder verandert er niets', () => {
  const t = 'Meld u aan: ' + POST + '.\nOf boek: ' + CAMPAGNE + '\nZie ook https://voorbeeld.nl' + POST + ' en /apps/app.html';
  assert.equal(L.voluit(t, 'https://rtg.voorbeeld'), 'Meld u aan: https://rtg.voorbeeld' + POST + '.\nOf boek: https://rtg.voorbeeld' + CAMPAGNE + '\nZie ook https://voorbeeld.nl' + POST + ' en /apps/app.html');
  assert.equal(L.voluit(null, 'https://rtg.voorbeeld'), '');
});

test('6. de vier schermen laden de module en gebruiken hem', () => {
  for (const p of ['public/apps/browser.html', 'public/apps/salon.html', 'public/apps/rtmail.html', 'public/apps/leverancier-rtmail.html']) {
    const s = bron(p);
    assert.match(s, /<script src="\/shared\/huislink\.js(\?[^"]*)?"/, p + ' laadt de module');
    /* De twee postvakken gebruiken hem via de gedeelde lezer (shared/postlezer.js). */
    if (/rtmail/.test(p)) assert.match(s, /RTGPostlezer\(\{/, p + ' leest door de gedeelde lezer');
    else assert.match(s, /RTGHuislink\.(html|vul)\(/, p + ' gebruikt hem');
  }
  assert.match(bron('public/shared/postlezer.js'), /RTGHuislink\.html\(/, 'de lezer gebruikt hem');
});

/* Dezelfde module zoals een scherm haar laadt: met het adres van die pagina. */
function opScherm(origin) {
  const self = { location: { origin } };
  vm.runInNewContext(bron('public/shared/huislink.js'), { self });
  return self.RTGHuislink;
}
const HIER = 'https://app.rtg.example';

test('7. op een scherm is een link met het eigen domein ervoor ook een huislink, naar het korte adres', () => {
  const S = opScherm(HIER);
  for (const link of [POST, CAMPAGNE]) {
    assert.equal(S.is(link), true);
    assert.equal(S.is(HIER + link), true, link);
    assert.equal(S.pad(HIER + link), link);
    assert.equal(S.pad(link), link);
    assert.deepEqual(Array.from(S.alle('Zie ' + HIER + link + ', of ' + link)), [link, link]);
    assert.equal(S.html('Zie ' + HIER + link + '.', esc, 'huis'), 'Zie <a data-huislink class="ds-huislink huis" href="' + esc(link) + '">' + esc(HIER + link) + '</a>.', 'de tekst blijft wat er stond');
  }
  /* Wat er tussen de links staat, mag een scherm zelf nog bekijken; de link niet. */
  const stukken = [];
  S.html('Eerst ' + HIER + POST + ' en dan.', esc, '', (t) => { stukken.push(t); return esc(t); });
  assert.deepEqual(stukken, ['Eerst ', ' en dan.']);
  /* Op de server is er geen pagina, dus geen eigen domein. */
  assert.equal(L.is(HIER + POST), false);
  assert.equal(L.pad(POST), POST);
  assert.equal(L.pad(HIER + POST), '');
});

test('8. een ander domein telt nooit, ook niet een dat erop lijkt', () => {
  const S = opScherm(HIER);
  for (const voor of ['http://app.rtg.example', '//app.rtg.example', 'app.rtg.example', 'https://app.rtg.example:8443', 'https://app.rtg.example.elders.nl', 'https://app.rtg.example@elders.nl', 'https://elders.nl@app.rtg.example',
    'https://appxrtg.example', 'https://x.app.rtg.example', 'https://xapp.rtg.example', 'https://rtg.example', 'https://elders.nl/' + HIER, 'https://elders.nl', HIER + '/', HIER + HIER, HIER.toUpperCase(), HIER + '\\', 'javascript:' + HIER]) {
    for (const link of [POST, CAMPAGNE]) {
      assert.equal(S.is(voor + link), false, voor);
      assert.equal(S.pad(voor + link), '', voor);
      assert.deepEqual(Array.from(S.alle('Zie ' + voor + link)), [], voor);
      assert.equal(S.html('Zie ' + voor + link, esc), esc('Zie ' + voor + link), voor);
    }
  }
  for (const v of [HIER, HIER + '/', HIER + '/apps/app.html', HIER + POST + '&terug=//elders.nl', HIER + POST + '#x', ' ' + HIER + POST]) assert.equal(S.is(v), false, v);
  /* Een pagina zonder echte herkomst (een bestand, een afgesloten kader) heeft geen eigen domein. */
  for (const origin of ['null', '', undefined]) {
    assert.equal(opScherm(origin).is(POST), true);
    for (const voor of ['null', 'undefined', HIER]) assert.equal(opScherm(origin).is(voor + POST), false, origin + ' en ' + voor);
  }
});
