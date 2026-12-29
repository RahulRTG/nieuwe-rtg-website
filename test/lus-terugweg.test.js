'use strict';
/* Lus-doorlichting, eerste lichting: de server kende de terugweg al, het
   scherm bood hem niet aan. Deze toets houdt vast dat elk scherm de bestaande
   route werkelijk aanroept, en dat die route nog bestaat. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const lees = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const PAREN = [
  ['een concept weggooien', 'public/apps/rtmail-compose.js', "mail.api('concept/weg'", 'server/routes/rtmail-schrijf.js', "'/concept/weg'"],
  ['een website verwijderen', 'public/apps/sitemaker.html', "api('/api/site/verwijder'", 'server/routes/webmaker.js', "'/api/site/verwijder'"],
  ['een sjabloon verwijderen', 'public/apps/websitestudio.html', "api('verwijder'", 'server/routes/atelierweb.js', "'/api/office/atelierweb/verwijder'"],
  ['een map hernoemen of weghalen', 'public/apps/bestanden/app/01-overzicht.js', "api('map', wat)", 'server/routes/bestanden.js', "'/api/bestanden/map'"],
  ['antwoorden op een bericht', 'public/apps/rtmail.html', "api('antwoord',{id:m.id,tekst})", 'server/routes/rtmail-vak.js', "'/antwoord'"],
  ['een etiket zetten of weghalen', 'public/apps/rtmail.html', "api('etiket',{id:m.id,label,aan})", 'server/routes/rtmail-vak.js', "'/etiket'"],
  ['op een etiket filteren', 'public/apps/rtmail.html', '{map:MAP,label:ETIKET}', 'server/routes/rtmail-vak.js', 'label: b.label'],
  ['de cijfers van de eigen site', 'public/apps/sitemaker.html', "api('/api/site/cijfers'", 'server/routes/webmeting.js', "'/api/site/cijfers'"],
  ['een publicatie plannen', 'public/apps/sitemaker.html', "api('/api/site/plan'", 'server/routes/webmaker.js', "'/api/site/plan'"],
  ['het spoor van de eigen site', 'public/apps/sitemaker.html', "api('/api/site/spoor'", 'server/routes/webmaker.js', "'/api/site/spoor'"],
  ['bereidingsstappen vastleggen', 'public/apps/horeca/stappen.js', "K.api('/keuken/stappen', { naam: naam, stappen: lijst })", 'server/routes/supplier/horeca/keuken-regie.js', "'/api/supplier/horeca/keuken/stappen'"],
  ['een frictie afsluiten', 'public/apps/rtgone.html', "'/api/rtgone/frictie/sluit'", 'server/routes/rtgone.js', "'/api/rtgone/frictie/sluit'"],
  ['een intentie herzien', 'public/apps/rtgone.html', "'/api/rtgone/intentie/herzie'", 'server/routes/rtgone.js', "'/api/rtgone/intentie/herzie'"],
  ['een automatisering laten vervallen', 'public/apps/rtgone.html', "'/api/rtgone/automatisering/vervalt'", 'server/routes/rtgone.js', "'/api/rtgone/automatisering/vervalt'"],
  ['een eigen voorstel intrekken', 'public/apps/decision-room-besluit.js', "'/api/rtgone/goedkeuring/intrek'", 'server/routes/rtgone.js', "'/api/rtgone/goedkeuring/intrek'"],
  ['het RTG-web in cijfers voor het kantoor', 'public/apps/websitestudio.html', "fetch('/api/office/web/overzicht'", 'server/routes/webmeting.js', "'/api/office/web/overzicht'"],
  ['sollicitatiepost langer bewaren', 'public/apps/leverancier-rtmail-leiding.js', "api('leiding/verleng'", 'server/routes/rtmail-bestuur.js', "'/api/supplier/rtmail/leiding/verleng'"],
  ['een juridische hold aanvragen', 'public/apps/leverancier-rtmail-leiding.js', "api('leiding/hold'", 'server/routes/rtmail-bestuur.js', "'/api/supplier/rtmail/leiding/hold'"],
  ['de weggehaalde gesprekken openen', 'public/apps/comm.html', 'archief: !!staat.archief', 'server/routes/member/comm.js', 'archief: !!req.body.archief'],
];
for (const [wat, scherm, aanroep, route, pad] of PAREN) {
  test('het scherm biedt aan: ' + wat, () => {
    assert.ok(lees(scherm).includes(aanroep), scherm + ' roept de route niet aan');
    assert.ok(lees(route).includes(pad), route + ' kent de route niet meer');
  });
}

test('een bericht in de prullenbak kan terug naar het postvak', () => {
  const regel = lees('public/apps/rtmail.html').split('\n').find((r) => r.includes("volledig.map!=='prullenbak'"));
  assert.ok(regel && regel.includes('data-act="in"'), 'de prullenbak mist de terugknop');
});

test('de gebouwde bundel van Bestanden draagt de mapknoppen', () => {
  assert.ok(lees('public/apps/bestanden/app.js').includes('data-mapdoe'));
});

test('een bewerkt bericht laat zien wat er eerst stond, en Wijzig verdwijnt na een kwartier', () => {
  const scherm = lees('public/apps/comm.html');
  assert.ok(scherm.includes('m.gewijzigd && m.was'), 'het scherm leest de bewaarde tekst niet');
  assert.ok(scherm.includes('< 15 * 60000'), 'de kwartiergrens staat niet op het scherm');
  assert.ok(lees('server/kern/comm/deelnemer.js').includes('WIJZIG_MS = 15 * 60000'), 'de grens in de kern is veranderd');
});

test('de zaak leest dat offline de eindstand van haar site is', () => {
  assert.ok(lees('public/apps/zaakweb.html').includes('"Zet offline" is de eindstand'));
});

test('het zaakpostvak laadt de knoppen van de leidingsplek en toont ze bij een geopend bericht', () => {
  const h = lees('public/apps/leverancier-rtmail.html');
  assert.ok(h.includes('/apps/leverancier-rtmail-leiding.js') && h.includes('RTGMailLeiding.toon(api, volledig'));
});
