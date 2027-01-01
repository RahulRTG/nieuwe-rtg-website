'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const lees = bestand => fs.readFileSync(path.join(ROOT, bestand), 'utf8');
const LIBRARY = lees('public/shared/rtg-edge-library.js');
const LOADER = lees('public/shared/rtg-edge-2-loader.js');
const APPBAR = lees('public/shared/rtg-edge-appbar.js');
const SMART = lees('public/shared/rtg-edge-smart-menu.js');
const COMMAND = lees('public/shared/rtg-edge-command.js');
const CSS = lees('public/shared/rtg-edge-2.css');
const SIMPLE = lees('public/shared/rtg-simple.css');
const ACCESS = lees('public/apps/access/portal.css');

test('Edge heeft één centraal slot voor functies van het huidige scherm', () => {
  assert.equal((LIBRARY.match(/class="rtg-edge-appslot"/g) || []).length, 1);
  assert.match(LIBRARY, /aria-label="Functies van dit scherm"/);
  assert.equal((LOADER.match(/\/shared\/rtg-edge-appbar\.js/g) || []).length, 1);
  assert.equal((LOADER.match(/\/shared\/rtg-edge-2-reveal\.js/g) || []).length, 1);
  assert.match(LOADER, /RTGEdge2Reveal\.start\(d, w\)/);
  assert.match(LOADER, /RTGEdgeAppBar\.start\(d\)/);
  assert.equal((LOADER.match(/\/shared\/rtg-edge-smart-menu\.js/g) || []).length, 1);
  assert.match(LOADER, /RTGEdgeSmartMenu\.start\(d\)/);
});

test('de hamburger heeft de twee toegankelijke gezichten Hier en Heel RTG', () => {
  assert.match(SMART, /role="tablist" aria-label="Menuweergave"/);
  assert.match(SMART, /data-edge-face="here">Hier</);
  assert.match(SMART, /data-edge-face="all">Heel RTG</);
  assert.match(SMART, /<h2>Dit scherm<\/h2>/);
  assert.match(SMART, /<h2>Uw vier werelden<\/h2>/);
  assert.match(SMART, /ArrowLeft/);
  assert.match(SMART, /ArrowRight/);
  assert.match(SMART, /wereldHome\(\) \? 'all' : 'here'/,
    'een wereldhome opent breed en een dieper scherm lokaal');
});

test('Heel RTG heeft echte deuren en Hier bedient de echte bronknoppen', () => {
  for (const tekst of ['Alle apps', 'Zoeken', 'Profiel &amp; veiligheid']) assert.ok(SMART.includes(tekst), tekst);
  for (const route of ['/apps/app.html', '/apps/mijn-gegevens.html']) assert.ok(SMART.includes(route), route);
  assert.match(SMART, /bron\.click\(\)/);
  assert.doesNotMatch(SMART, /cloneNode/);
  assert.match(SMART, /setAttention/);
  assert.match(CSS, /\.rtg-edge-index:has\(\.rtg-edge-faces\)\[aria-hidden="false"\]/);
  assert.match(CSS, /\.rtg-edge-menu\[aria-expanded="true"\]::before/);
  assert.match(COMMAND, /function slimMenu\(\)/,
    'de Command-brug herkent het slimme menu');
  assert.match(COMMAND, /slimMenu\(\) \|\| !media\.matches/,
    'ook op mobiel blijft de ene hamburger eigenaar van het slimme menu');
});

test('Slim menu begrenst catalogus, wereldtools en recent bezocht tot interne app-routes', () => {
  assert.match(SMART, /function intern\(pad\)/);
  assert.match(SMART, /vorige = intern\(vorige\)/);
  assert.match(SMART, /var doel = intern\(t\[3\]\)/);
  assert.match(SMART, /var appPad = app && intern\(app\.url\)/);
  assert.match(SMART, /location\.href = '\/apps\/' \+ doel\.slice/);
  for (const onveilig of ['javascript:alert(1)', 'https://example.test/apps/x.html', '//example.test/x.html', '/apps/../x.html'])
    assert.doesNotMatch(onveilig, /^\/apps\/(?!\.{1,2}(?:\/|[?#]|$))(?!.*\/\.{1,2}(?:\/|[?#]|$))[A-Za-z0-9_.\/-]+(?:[?#][^\s]*)?$/);
});

test('vaste appbediening verhuist intact en wordt niet gekloond', () => {
  assert.match(APPBAR, /rt\.slot\.appendChild\(el\)/);
  assert.doesNotMatch(APPBAR, /cloneNode|outerHTML|innerHTML/);
  assert.match(APPBAR, /querySelectorAll\('\[data-rtg-edge-bar\],nav,footer'\)/);
  assert.match(APPBAR, /stijl\.position === 'fixed'/);
  assert.match(APPBAR, /\.wos-dock,\.cmd-balk,nav\.balk/,
    'bestaande gespecialiseerde Edge-bruggen blijven één eigenaar houden');
});

test('zelfstandige apps houden de normale vijf Edge-ankers', () => {
  assert.match(APPBAR, /setAttribute\('data-rtg-edge-appbar', 'actions'\)/);
  assert.doesNotMatch(APPBAR, /setAttribute\('data-rtg-edge-appbar', 'true'\)/);
  assert.match(CSS, /\.rtg-edge-appslot\{display:none/,
    'de oorspronkelijke appbalk blijft alleen als verborgen handelingsbron bestaan');
  assert.match(SIMPLE, /grid-template-columns:minmax\(44px,.85fr\) minmax\(44px,.85fr\) 64px minmax\(72px,1.4fr\) minmax\(44px,.85fr\)/);
  assert.match(SIMPLE, /not\(\[data-rtg-edge-appbar="true"\]\)/,
    'de nieuwe actions-stand valt onder de normale Edge en niet onder de oude vervangingsstand');
  /* Sinds de www-stijl (#534, #549) blijft de compacte Adaptive Edge voor taal en hulp
     ook vóór de aanmelding staan; wat er pas na de beveiligde toegang bij komt, is
     de grote app-chrome met de productnavigatie. Dat is wat hier bewaakt wordt. */
  assert.ok(ACCESS.includes('body:has(#gate[data-rtg-access]:not([style*="display: none"])) > .rtg-edge-chrome > :not(.rtg-adaptive-edge),\nbody:has(#onbGate'),
    'de productnavigatie van de Edge begint pas na de beveiligde toegang');
  assert.ok(ACCESS.includes('body:has(#onbGate:not([hidden])) > .rtg-edge-chrome > :not(.rtg-adaptive-edge){display:none!important}'),
    'ook onboarding blijft één rustige toegangstaak zonder productnavigatie');
});

test('ervaringsschermen openen weer met de herkenbare Edge', () => {
  for (const bestand of [
    'public/apps/muziek.html', 'public/apps/geld.html',
    'public/apps/magnaat.html', 'public/apps/foundation/school.html'
  ]) {
    const html = lees(bestand);
    if (require('../scripts/ontwerpsysteem').dsBereik(html, []).ds) {
      assert.equal((html.match(/src="\/ds\/shell\.js"/g) || []).length, 1, bestand);
      assert.equal((html.match(/href="\/ds\/rtg-ds\.css"/g) || []).length, 1, bestand);
      const bewijs = JSON.parse(lees('public/ds/contract.json')).bewijs[bestand];
      assert.ok(bewijs && fs.existsSync(path.join(ROOT, bewijs)), bestand + ': native Edge heeft een browsercontract');
    } else assert.match(html, /data-rtg-edge-2-state="overview"/, bestand);
    assert.doesNotMatch(html, /data-rtg-edge-2-state="focus"/, bestand);
  }
});
