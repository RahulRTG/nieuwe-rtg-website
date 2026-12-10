/* DE WEBSITE VERTELT DE APPWAARHEID. Deze toets bewaakt de hele verbinding:
   de gegenereerde momentopname moet exact uit de wereld- en pasbronnen komen,
   iedere openbare pagina moet haar laden en alle pagina's moeten dezelfde
   centrale publieke LivingOS-stijl gebruiken zonder domeinidentiteit te verliezen. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const waarheid = require('../scripts/websitewaarheid');

const ROOT = path.join(__dirname, '..');
const lees = (bestand) => fs.readFileSync(path.join(ROOT, bestand), 'utf8');
const WERELDEN = ['living', 'travel', 'work', 'foundation'];
const PAGINAS = [
  ...fs.readdirSync(path.join(ROOT, 'public/site/werelden')).filter((naam) => naam.endsWith('.html')).map((naam) => 'public/site/werelden/' + naam),
  ...fs.readdirSync(path.join(ROOT, 'public/site/passen')).filter((naam) => naam.endsWith('.html')).map((naam) => 'public/site/passen/' + naam)
];

test('de openbare momentopname is exact uit de huidige appbronnen opgebouwd', () => {
  assert.deepEqual(JSON.parse(lees('public/site/website-truth.json')), waarheid.maak());
  assert.doesNotThrow(() => waarheid.controle());
});

test('alle vier wereldkaarten krijgen actuele namen, onderdelen en app-routes', () => {
  const html = lees('index.html');
  const runtime = lees('public/site/website-truth.js');
  assert.match(html, /public\/site\/website-truth\.js/);
  for (const wereld of WERELDEN) {
    assert.match(html, new RegExp('data-app-truth-world="' + wereld + '"'));
    assert.match(html, new RegExp('data-app-truth-world="' + wereld + '" data-rtg-world="' + wereld + '"'));
  }
  assert.match(runtime, /website-truth\.json/);
  assert.match(runtime, /featureCount/);
  assert.match(runtime, /publicRoute/);
  assert.match(runtime, /textContent/);
  assert.doesNotMatch(runtime, /innerHTML/);
});

test('www gebruikt per wereld rechtstreeks het actuele app-thema', () => {
  const data = waarheid.maak();
  const runtime = lees('public/site/website-truth.js');
  assert.match(lees('index.html'), /public\/ds\/rtg-ds\.css/);
  for (const wereld of WERELDEN) {
    const thema = data.worlds[wereld].theme;
    assert.equal(data.worlds[wereld].id, wereld);
    assert.equal(thema.source, 'public/ds/thema/' + wereld + '.css');
    assert.equal(thema.selector, '[data-rtg-world="' + wereld + '"]');
    assert.equal(thema.sourceHash.length, 64);
    assert.match(thema.image, /^\/images\/world-homes\//);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', thema.image.slice(1))));
  }
  assert.match(runtime, /dataset\.rtgWorld = wereld\.id/);
  assert.match(runtime, /dataset\.appTruthTheme = wereld\.theme\.source/);
  assert.match(runtime, /naarBeeld\(wereld\.theme\.image\)/);
});

test('iedere wereld publiceert alle actuele apps uit dezelfde bron', () => {
  const data = waarheid.maak();
  for (const wereld of WERELDEN) {
    const groepen = data.worlds[wereld].groups;
    assert.equal(groepen.reduce((som, groep) => som + groep.apps.length, 0), data.worlds[wereld].featureCount,
      wereld + ' schrijft iedere app precies één keer uit');
    for (const groep of groepen) {
      assert.equal(groep.apps.length, groep.count, groep.name + ' heeft het actuele aantal');
      for (const app of groep.apps) {
        assert.ok(app.id && app.name && app.kind && app.route, wereld + ' bevat een volledige openbare appverwijzing');
        assert.ok(app.summary && app.actions.length && app.note,
          wereld + ' geeft ' + app.name + ' een uitleg, handelingen en een grens of tip');
      }
    }
  }
  const runtime = lees('public/site/website-truth.js');
  assert.match(runtime, /maakAppgroepen/);
  assert.match(runtime, /dataset\.appPath = app\.route/);
  assert.match(runtime, /app-truth-app-summary/);
  assert.match(runtime, /app-truth-actions/);
  assert.match(runtime, /app-truth-note/);
});

test('de B2B2C-schermen komen uit bestaande app-routes en een gecontroleerd echt beeld', () => {
  const data = waarheid.maak();
  const html = lees('index.html');
  assert.deepEqual(data.platform.map((scherm) => scherm.id), ['organisatie', 'partner', 'gebruiker']);
  assert.deepEqual(data.platform.map((scherm) => scherm.route),
    ['/apps/werk.html', '/apps/leverancier.html', '/apps/app.html']);
  assert.doesNotMatch(JSON.stringify(data.platform), /\bAI\b/i,
    'de openbare productuitleg gebruikt geen AI-labels');
  for (const scherm of data.platform) {
    assert.match(html, new RegExp('data-app-truth-screen="' + scherm.id + '"'));
    assert.ok(fs.existsSync(path.join(ROOT, 'public', scherm.image)), scherm.image + ' bestaat');
    assert.equal(scherm.sourceHash, waarheid.schermBronHash(scherm.route));
    assert.ok(scherm.summary && scherm.actions.length && scherm.note,
      scherm.id + ' neemt zijn uitleg uit de app-gids over');
  }
  assert.match(lees('public/site/website-truth.js'), /bindPlatformScreen/);
});

test('alle openbare verhaalpagina’s gebruiken uitsluitend de centrale publieke LivingOS-stijl', () => {
  for (const bestand of PAGINAS) {
    const html = lees(bestand);
    const bladen = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)]
      .map(match => match[1]);
    assert.deepEqual(bladen, ['../../fonts/fonts.css', '../../ds/rtg-ds.css'],
      bestand + ' gebruikt geen legacy-stijllaag naast de DS-root');
    assert.match(html, /<html\b[^>]*\bdata-ds(?:\s|>)/, bestand + ' activeert de DS-poort');
    assert.match(html, /<body\b[^>]*class="[^"]*\bds-public-story\b/, bestand + ' gebruikt de publieke presentatie');
    const wereld = html.match(/data-(?:world|public-world)="([^"]+)"/)?.[1] || 'living';
    assert.match(html, new RegExp('<body\\b[^>]*data-rtg-world="' + wereld + '"'), bestand + ' koppelt publieke identiteit aan de eigen wereld');
    assert.doesNotMatch(html, /<style\b|\sstyle="/i, bestand + ' heeft geen inline stijllaag');
    assert.match(html, /data-rtg-skin="heritage"/, bestand + ' activeert de vaste publieke skin');
  }
});

test('wereld- en paspagina’s lezen de actuele appwaarheid bij het openen', () => {
  for (const bestand of PAGINAS) {
    assert.match(lees(bestand), /src="\.\.\/website-truth\.js"/, bestand + ' mist de actuele appbron');
  }
  for (const wereld of WERELDEN) {
    const bestand = 'public/site/werelden/' + (wereld === 'foundation' ? 'foundationos' : wereld + 'os') + '.html';
    const html = lees(bestand);
    assert.match(html, new RegExp('data-world="' + wereld + '"'));
    assert.match(html, new RegExp('<body\\b[^>]*data-rtg-world="' + wereld + '"'),
      wereld + ' koppelt domeinwaarheid aan de eigen publieke kleur');
  }
});

test('fototekst gebruikt de gedeelde leeslaag en geen wereld-eigen kleurkopieën', () => {
  const beleving = lees('public/ds/componenten/beleving.css');
  const landing = lees('public/site/start/experience.css');
  const wereldstijl = lees('public/site/werelden/world.css');
  assert.match(beleving, /--ds-beleving-sluier-tekst/);
  assert.match(beleving, /--ds-beleving-sluier-mobiel/);
  assert.match(landing, /var\(--ds-beleving-sluier-tekst\)/);
  assert.match(wereldstijl, /--world:var\(--ds-accent\)/);
  assert.match(wereldstijl, /var\(--ds-beleving-sluier-mobiel\)/);
  assert.doesNotMatch(wereldstijl, /--world:#/);
});

test('productidentiteit blijft appwaarheid; nieuwe beleidsprijzen zijn geen oude runtime-prijzen', () => {
  const html = lees('index.html');
  for (const pas of ['community', 'rtg', 'business-lite', 'business', 'lifestyle']) {
    assert.match(html, new RegExp('data-app-truth-pass="' + pas + '"'));
  }
  for (const bestand of PAGINAS.filter((naam) => naam.includes('/passen/'))) {
    const pagina = lees(bestand);
    assert.match(pagina, /data-commercial-policy="2026-11-12\.1"/, bestand + ' mist de beleidsversie');
    assert.match(pagina, /data-policy-price/, bestand + ' mist de afzonderlijk gepubliceerde beleidsprijs');
    assert.match(pagina, /data-policy-billing/, bestand + ' mist de bijbehorende btw-/looptijduitleg');
    assert.doesNotMatch(pagina, /data-app-truth-(?:price|billing)/,
      bestand + ' laat de oude runtime-ladder niet over nieuw commercieel beleid schrijven');
  }
});
