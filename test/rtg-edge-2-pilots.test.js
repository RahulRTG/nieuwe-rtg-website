/* De eerste acht Vandaag-routes sluiten declaratief aan op Edge 2, terwijl
   het bestaande Edge-casco de enige eigenaar van top, side en bottom blijft.
   Deze toets bewaakt de routecontexten, de centrale loaderhandshake en de
   twee dynamische surface-deuren zonder auth- of datalogica na te bootsen. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const edge = require('../public/shared/rtg-edge-2.js');

const ROOT = path.join(__dirname, '..');
const lees = bestand => fs.readFileSync(path.join(ROOT, bestand), 'utf8');
const SYSTEM = lees('public/shared/rtg-edge-system.js');
const SYSTEM_CSS = lees('public/shared/rtg-edge-system.css');
const LIBRARY = lees('public/shared/rtg-edge-library.js');
const LOADER = lees('public/shared/rtg-edge-2-loader.js');
const CSS = lees('public/shared/rtg-edge-2.css');
const RANDEN = lees('public/shared/randen.js');
const BLADHAAK = lees('public/shared/command/bladhaak.js');
const WORK_ENTRY = lees('public/apps/werk/command-entry.js');
const FOUNDATION = lees('public/apps/foundation/os-publiek.html');

const PAGINAS = [
  { bestand: 'public/apps/rtg.html', context: 'living-bank,living-top', stand: 'overview', auto: 'true' },
  { bestand: 'public/apps/kantoor.html', context: 'wereldtabs,wereldapps', stand: 'overview', auto: 'true' },
  { bestand: 'public/apps/foundation/os-publiek.html', context: 'wereldtabs,wereldapps', stand: 'overview', auto: 'true' },
  { bestand: 'public/apps/agenda.html', context: 'native-header,duimbalk', stand: 'overview', auto: 'true' },
  { bestand: 'public/apps/reisboek.html', context: 'native-header', stand: 'overview', auto: 'true' },
  { bestand: 'public/apps/werk.html', context: 'work-bank,work-top', stand: 'overview', auto: 'true' }
];

const ROUTES = [
  '/apps/rtg.html', '/apps/kantoor.html', '/apps/reizen.html',
  '/apps/foundation/os-publiek.html', '/apps/agenda.html', '/apps/reisboek.html',
  '/apps/werk.html#projecten', '/apps/foundation/os-publiek.html?stad=amsterdam'
];

function bodyVan(html) {
  const match = html.match(/<body\b[^>]*>/i);
  assert.ok(match, 'body ontbreekt');
  return match[0];
}

test('acht pilots gebruiken hun route-entrypagina\'s met de gesloten contextmatrix', () => {
  assert.equal(ROUTES.length, 8);
  for (const pagina of PAGINAS) {
    const html = lees(pagina.bestand);
    const body = bodyVan(html);
    /* Een route op het RTG Design System (TRAVELOS-MIGRATIE.md) heeft ook
       precies één Edge, maar dan die van /ds/shell.js: geen randen.js en
       geen Edge 2 ernaast, want twee randen is wat deze toets tegenhoudt. */
    if (html.includes('/ds/shell.js')) {
      assert.equal((html.match(/\/ds\/shell\.js/g) || []).length, 1, pagina.bestand + ' houdt één Edge-ingang (ds)');
      assert.match(RANDEN, /function startPlatformEdge\(\) \{\s*if \(document\.documentElement\.hasAttribute\('data-ds'\)\) return false;/, 'de gedeelde gebareningang start op DS geen tweede Edge');
      assert.doesNotMatch(html, /rtg-edge-2-(?:loader|context)\.js|rtg-edge-2\.js|rtg-edge-2\.css/,
        pagina.bestand + ' laadt naast de ds-Edge geen tweede rand');
      continue;
    }
    assert.ok(body.includes('data-rtg-edge-2-context="' + pagina.context + '"'), pagina.bestand);
    assert.ok(body.includes('data-rtg-edge-2-state="' + pagina.stand + '"'), pagina.bestand);
    assert.ok(body.includes('data-rtg-edge-2-auto="' + pagina.auto + '"'), pagina.bestand);
    assert.equal((html.match(/(?:\.\.\/|\/)shared\/randen\.js/g) || []).length, 1,
      pagina.bestand + ' houdt één bestaande Edge-ingang');
    assert.doesNotMatch(html, /rtg-edge-2-(?:loader|context)\.js|rtg-edge-2\.js|rtg-edge-2\.css/,
      pagina.bestand + ' mag de centrale Edge2-loader niet dupliceren');
  }
  /* TravelOS staat sinds de migratie op het RTG Design System (TRAVELOS-
     MIGRATIE.md). Daar is /ds/shell.js de ene Edge-ingang; de oude randen.js
     en de Edge2-loader horen er dan juist NIET te staan, anders tekent het
     scherm twee randen over elkaar. */
  const reizen = lees('public/apps/reizen.html');
  assert.equal((reizen.match(/\/ds\/shell\.js/g) || []).length, 1, 'reizen houdt één Edge-ingang: /ds/shell.js');
  assert.doesNotMatch(reizen, /shared\/randen\.js|rtg-edge-2-(?:loader|context)\.js|rtg-edge-2\.js|rtg-edge-2\.css/,
    'reizen laadt naast de ds-Edge geen tweede Edge');
});

test('vier homes zijn native dashboards; drie subroutes houden alleen hun wereldpalet', () => {
  for (const [bestand, wereld] of [
    ['public/apps/foundation/os-publiek.html', 'foundation']
  ]) {
    assert.match(bodyVan(lees(bestand)),
      new RegExp('data-rtg-world-dashboard="' + wereld + '"[^>]+data-rtg-vandaag-luxe(?:\\s|>)'), bestand);
  }
  assert.match(lees('public/apps/kantoor.html'), /data-ds="1"/);
  assert.match(bodyVan(lees('public/apps/kantoor.html')), /ds-work-home/);
  const living = lees('public/apps/rtg.html');
  assert.match(living, /data-ds="1"/);
  assert.match(bodyVan(living), /ds-living-home/);
  assert.match(living, /living-dining\.webp/);
  assert.equal((living.match(/data-paneel=/g) || []).length, 3);
  /* Het huis van TravelOS is sinds de migratie een Cover op het Design System:
     de wereld draagt zijn eigen beeld en wereldnaam, niet de dashboardlaag. */
  assert.match(bodyVan(lees('public/apps/reizen.html')), /class="ds-scherm" data-rtg-world="travel"[^>]*data-ds-schermtype="cover"/);
  assert.match(lees('public/apps/reizen.html'), /class="ds-cover"[\s\S]*travel-heritage-v2\.jpg[\s\S]*ds-cover__wereld[^>]*>TravelOS</);
  assert.match(bodyVan(lees('public/apps/agenda.html')),
    /data-rtg-world="living"[^>]*data-rtg-daily="agenda"[^>]*data-rtg-editorial-room="agenda"/);
  /* Reisboek staat op het Design System: zijn palet is het TravelOS-thema. */
  assert.match(bodyVan(lees('public/apps/reisboek.html')), /data-rtg-world="travel"/);
  assert.ok(lees('public/apps/reisboek.html').includes('/ds/rtg-ds.css'));
  assert.match(bodyVan(lees('public/apps/werk.html')), /data-rtg-vandaag-surface="projecten"/);
});

test('alle Edge2-assets komen één keer via de centrale gereedbarrière', () => {
  assert.equal((SYSTEM.match(/\/shared\/rtg-edge-2-loader\.js/g) || []).length, 1);
  assert.match(SYSTEM, /getElementById\('rtg-edge-2-loader-js'\)/);
  assert.match(SYSTEM, /v2\.id='rtg-edge-2-loader-js'/);
  assert.ok(SYSTEM.indexOf("data-rtg-edge-ready', 'true") < SYSTEM.indexOf('/shared/rtg-edge-2-loader.js'),
    'de loader mag pas na het commitpunt van de bestaande Edge starten');
  for (const direct of ['/shared/rtg-edge-2.css', '/shared/rtg-edge-2-context.js',
    '/shared/rtg-edge-command.js', '/shared/rtg-edge-2-reveal.js', '/shared/rtg-edge-2.js']) {
    assert.ok(!SYSTEM.includes(direct), 'rtg-edge-system laadt alleen de loader, niet ' + direct);
    assert.equal((LOADER.split(direct).length - 1), 1, direct + ' wordt centraal exact één keer genoemd');
  }
  assert.match(LOADER, /w\.__RTGEdge2Loader/);
  assert.match(LOADER, /var over = 4, mislukt = false/,
    'vorm, context, de Command-brug en reveal delen één parallelle gereedbarrière');
  assert.ok(LOADER.indexOf('/shared/rtg-edge-2.css') < LOADER.indexOf('/shared/rtg-edge-2-context.js'));
  assert.match(LOADER, /if \(--over \|\| mislukt\) return;\s*script\('\/shared\/rtg-edge-2\.js'/,
    'de uitvoerder wordt pas na beide geslaagde parallelle bronnen aangelegd');
});

test('de onderrand gebruikt per pilot een expliciete veilige hoofdactie', () => {
  const contracten = [
    ["'/apps/rtg.html'", "'Bekijk uw dag'", "klik('.rtg-dashboard-hero-cta')"],
    ["'/apps/kantoor.html'", "'Open werkbank'", "klik('.wereldtab-plus')"],
    ["'/apps/reizen.html'", "'Open reizen'", "klik('[data-tab=\"reizen\"]')"],
    ["'/apps/foundation/os-publiek.html'", "'Bekijk uw stad'", "focus('#steden')"],
    ["'/apps/agenda.html'", "'Nieuwe afspraak'", "klik('#nieuwBtn')"],
    ["'/apps/reisboek.html'", "'Naar reisinhoud'", "focus('#main')"],
    ["'/apps/werk.html'", "'Nieuw project'", "focus('#a_h0_naam, #mKeuze, #main')"]
  ];
  for (const [route, label, actie] of contracten) {
    assert.ok(LOADER.includes(route), route);
    assert.ok(LOADER.includes(label), label);
    assert.ok(LOADER.includes(actie), actie);
  }
  assert.doesNotMatch(LOADER, /main\s+\.knop|\.click\(\).*reisWeg|fetch\s*\(/,
    'de Edge-hoofdactie mag geen willekeurige of destructieve actie kiezen');
  assert.ok(Buffer.byteLength(LOADER) < 10 * 1024, 'de centrale loader blijft onder 10 KiB');
});

test('de ene Edge volgt ook de echte geneste WorkOS-scrollstroom', () => {
  assert.match(LOADER, /function koppelWerkScroll\(\)/);
  assert.match(LOADER, /vind\('\.wk-stage'\)/);
  assert.match(LOADER, /setState\('compact', \{ source: 'auto' \}\)/);
  assert.match(LOADER, /setState\('overview', \{ source: 'auto' \}\)/);
  assert.match(LOADER, /koppelWerkRahul\(\);\s*koppelWerkScroll\(\)/);
});

test('Edge2 verbetert exact één bestaand casco en maakt zelf geen tweede rand', () => {
  for (const klas of ['rtg-edge-top', 'rtg-edge-side', 'rtg-edge-bottom']) {
    assert.equal((LIBRARY.match(new RegExp('class="' + klas + '"', 'g')) || []).length, 1, klas);
  }
  assert.equal((SYSTEM.match(/className\s*=\s*['"]rtg-edge-chrome['"]/g) || []).length, 1);
  assert.match(SYSTEM, /if\s*\(A\)\s*return api/);
  assert.doesNotMatch(LOADER, /createElement\(['"](?:header|aside|footer)['"]\)/);
  assert.match(CSS, /@media\(max-width:767px\)[\s\S]*\.rtg-edge-side\{display:none!important\}/);
});

test('de gereedverklaring van Edge 1 verwijdert meteen de oude tweede menudeur', () => {
  assert.match(SYSTEM_CSS, /body\.rtg-edge-host #osMenuBtn\{display:none!important\}/);
  assert.match(SYSTEM, /classList\.add\('rtg-edge-host'\)/);
  assert.ok(SYSTEM.indexOf("classList.add('rtg-edge-host')") > SYSTEM.indexOf('teken(); bind();'),
    'de oude deur verdwijnt pas nadat tekenen en binden zijn geslaagd');
});

test('een zichtbaar appvenster laat hetzelfde Edge-casco tijdelijk wijken', () => {
  assert.match(LOADER, /data-rtg-edge-venster-open/);
  assert.match(LOADER, /dialog\[open\],\[role="dialog"\]\[aria-modal="true"\]/);
  assert.match(LOADER, /getClientRects\(\)\.length/,
    'een gesloten dialoog in de DOM mag de rand niet laten wijken');
  assert.match(LOADER, /MutationObserver\(stemVensterAf\)/,
    'openen en sluiten worden zonder app-specifieke koppeling gevolgd');
  for (const rand of ['top', 'side', 'bottom']) {
    assert.match(CSS, new RegExp('data-rtg-edge-venster-open="true"\\] \\.rtg-edge-' + rand +
      '\\{[^}]*visibility:hidden!important[^}]*pointer-events:none!important'));
  }
  assert.doesNotMatch(LOADER, /createElement\(['"](?:header|aside|footer)['"]\)/,
    'wijken mag geen tweede casco bouwen');
});

test('Clips draagt zijn hoofdhandeling over zonder een tweede duimbalk', () => {
  assert.match(LOADER, /pad === '\/apps\/clips\.html'\) neemHoofdactie\('Maak een clip', '#studioOpen'\)/);
  assert.match(LOADER, /data-rtg-edge-2-hoofdactie/);
  /* Sinds de desktopstandaard (#413) staat de duimbalk ook in het schermvlak
     (.wd-page), dus de regel draagt de body-plek EN de vlak-plek. */
  assert.match(CSS, /\[data-rtg-edge-2-hoofdactie="edge"\]>\.rtg-duimbalk,\s*[^{]*\[data-rtg-edge-2-hoofdactie="edge"\] \[data-rtg-screen-surface\]>\.rtg-duimbalk\{display:none!important\}/);
});

test('TravelOS biedt op mobiel en bureau zijn reisbladen aan de gedeelde Edge aan', () => {
  assert.ok(BLADHAAK.includes('html.rtg-command-mobiel body[data-rtg-world="travel"] .hoofdtabs'),
    'mobiel wijken de lokale tabs voor de gedeelde bediening');
  assert.ok(BLADHAAK.includes('html.rtg-command-blad body[data-rtg-world="travel"] .hoofdtabs{display:none!important}'),
    'ook ingebed op bureau verschijnt geen eigen appbalk');
  assert.equal((BLADHAAK.match(/body\[data-rtg-world="travel"\] \.hoofdtabs/g) || []).length, 2,
    'alleen de mobiele en gedeelde inbeddingsregels bezitten de tabs');
});

test('opt-in zonder ready-commit kan geen legacy bediening onderdrukken', () => {
  const attrs = new Map([['data-rtg-edge-2', '']]);
  const body = {
    hasAttribute: naam => attrs.has(naam),
    getAttribute: naam => attrs.has(naam) ? attrs.get(naam) : null,
    setAttribute: (naam, waarde) => attrs.set(naam, waarde),
    removeAttribute: naam => attrs.delete(naam),
    classList: { contains: () => false }
  };
  const root = { contains: () => true };
  const doc = {
    body,
    documentElement: null,
    querySelectorAll: selector => selector === '.rtg-edge-chrome' ? [root] : [{}]
  };
  const win = { location: { search: '' } };
  win.self = win;
  win.top = win;
  assert.equal(edge.inspectChrome(doc), null, 'zonder data-rtg-edge-ready is het casco niet committed');
  assert.equal(edge.start(doc, win), null);
  assert.equal(attrs.has('data-rtg-edge-2-rendered'), false);
  edge.destroy();
  for (const token of ['wereldtabs', 'wereldapps', 'hoofdtabs', 'world-shell', 'native-header',
    'travel-header', 'duimbalk', 'living-bank', 'work-bank']) {
    assert.ok(CSS.includes('data-rtg-edge-2-rendered="true"][data-rtg-edge-2-context*="' + token + '"]'),
      token + ' wordt alleen na de rendermarker onderdrukt');
  }
});

test('een iframe zonder embed-query krijgt evenmin een geneste Edge of Edge2', () => {
  const win = { location: { search: '' }, self: {}, top: {} };
  const element = {
    classList: { contains: () => false },
    getAttribute: () => null,
    hasAttribute: () => false
  };
  const doc = { body: element, documentElement: element };
  assert.equal(edge.isEmbedded(doc, win), true);
  assert.equal(edge.start(doc, win), null);
  assert.match(RANDEN, /w\.self\s*!==\s*w\.top/);
  assert.match(SYSTEM, /w\.self\s*!==\s*w\.top/);
  assert.ok(SYSTEM.indexOf('if(inKader ||') < SYSTEM.indexOf("className = 'rtg-edge-chrome'"));
});

function werkRoute(hash, opties = {}) {
  const attrs = new Map(opties.begin || [
    ['data-rtg-vandaag-surface', 'projecten'],
    ['data-rtg-edge-2-state', 'overview'],
    ['data-rtg-edge-2-auto', 'true']
  ]);
  let geklikt = null, wissel = null;
  const location = { hash };
  const window = { addEventListener: (soort, f) => { if (soort === 'hashchange') wissel = f; } };
  if (opties.edge2) window.RTGEdge2 = opties.edge2;
  const document = {
    body: {
      getAttribute: naam => attrs.has(naam) ? attrs.get(naam) : null,
      setAttribute: (naam, waarde) => attrs.set(naam, waarde),
      removeAttribute: naam => attrs.delete(naam)
    },
    getElementById: id => id === 'inhoud' ? { hidden: false } : null,
    querySelector: selector => ({ click: () => { geklikt = selector; } })
  };
  vm.runInNewContext(WORK_ENTRY, { document, location, window, decodeURIComponent, Object, String });
  return {
    attrs, get geklikt() { return geklikt; },
    wissel: nieuw => { location.hash = nieuw; wissel({ type: 'hashchange' }); }
  };
}

test('alleen de whitelisted Work-projectenroute wordt een surface met zichtbare autorand', () => {
  const project = werkRoute('#projecten');
  assert.equal(project.attrs.get('data-rtg-edge-2-state'), 'overview');
  assert.equal(project.attrs.get('data-rtg-edge-2-auto'), 'true');
  assert.equal(project.attrs.get('data-rtg-vandaag-luxe'), 'surface');
  assert.equal(project.geklikt, '[data-wk="projecten"]');

  for (const hash of ['#people', '#onbekend', '#projecten%22%5D%5Bautofocus']) {
    const ander = werkRoute(hash);
    assert.equal(ander.attrs.get('data-rtg-edge-2-state'), 'overview', hash);
    assert.equal(ander.attrs.get('data-rtg-edge-2-auto'), 'true', hash);
  }
});

/* EEN HASHWISSEL IS GEEN START (EDGE.md, ronde 2). Bij een wissel draait Edge 2
   al, en dezelfde attributen die bij het laden de verklaring zijn, las Edge 2
   daar als een nieuwe start: een handmatige keuze Compact werd stil 'auto'. De
   wissel gaat daarom langs de poort van de eigenaar, als automatiek; die poort
   laat een keuze van de mens staan (de e2e in rtg-edge-2.e2e.js bewijst dat).
   Deze toets houdt de VORM vast: laden schrijft de verklaring, een wissel met
   Edge 2 vraagt de poort en raakt de stand op body niet, een wissel zonder
   Edge 2 blijft de verklaring.

   DE MUTATIES, elk nagetrokken: zet de twee attribuutregels terug in het pad
   van de wissel (de stand op body springt terug naar overview), laat `source`
   weg bij setState (de poort krijgt een keuze van de mens in plaats van
   automatiek), en schrijf bij het laden niets (de verklaring ontbreekt). */
test('een hashwissel in Work vraagt de Edge 2-poort als automatiek en laat de stand op body staan', () => {
  const vragen = [];
  const edge2 = { setState: (stand, opties) => { vragen.push([stand, Object.assign({}, opties)]); return true; } };
  const begin = [['data-rtg-vandaag-surface', 'projecten'], ['data-rtg-edge-2-state', 'compact']];

  const werk = werkRoute('#projecten', { begin, edge2 });
  assert.equal(werk.attrs.get('data-rtg-edge-2-state'), 'overview', 'het laden schrijft de verklaring');
  assert.equal(werk.attrs.get('data-rtg-edge-2-auto'), 'true', 'het laden schrijft de verklaring');
  assert.deepEqual(vragen, [], 'het laden is geen wissel en vraagt de poort niet');

  /* De mens koos Compact; Edge 2 zette dat zelf op body en haalde auto weg. */
  werk.attrs.set('data-rtg-edge-2-state', 'compact');
  werk.attrs.delete('data-rtg-edge-2-auto');
  werk.wissel('#people');
  assert.deepEqual(vragen, [['overview', { source: 'auto' }]], 'de wissel vraagt de poort als automatiek');
  assert.equal(werk.attrs.get('data-rtg-edge-2-state'), 'compact', 'de wissel schrijft de stand niet zelf');
  assert.equal(werk.attrs.has('data-rtg-edge-2-auto'), false, 'de wissel zet de automatiek niet terug');
  assert.equal(werk.attrs.has('data-rtg-vandaag-luxe'), false, 'de wereldkop volgt de route nog wel');
  assert.equal(werk.geklikt, '[data-wk="people"]', 'het paneel volgt de route nog wel');

  const zonder = werkRoute('#projecten', { begin });
  zonder.attrs.set('data-rtg-edge-2-state', 'compact');
  zonder.attrs.delete('data-rtg-edge-2-auto');
  zonder.wissel('#people');
  assert.equal(zonder.attrs.get('data-rtg-edge-2-state'), 'overview', 'zonder Edge 2 blijft een wissel de verklaring');
  assert.equal(zonder.attrs.get('data-rtg-edge-2-auto'), 'true', 'zonder Edge 2 blijft een wissel de verklaring');
});

function foundationModus(modus) {
  const attrs = new Map([
    ['data-rtg-vandaag-luxe', ''],
    ['data-rtg-edge-2-state', 'overview'],
    ['data-rtg-edge-2-auto', 'true']
  ]);
  const document = { body: {
    setAttribute: (naam, waarde) => attrs.set(naam, waarde),
    removeAttribute: naam => attrs.delete(naam)
  } };
  const begin = FOUNDATION.indexOf('function zetVandaagModus');
  const einde = FOUNDATION.indexOf('\n}\n\nfunction meldStad', begin) + 2;
  assert.ok(begin >= 0 && einde > begin, 'Foundation-modusfunctie ontbreekt');
  const functie = FOUNDATION.slice(begin, einde);
  vm.runInNewContext("const VANDAAG_ATTR='data-rtg-vandaag-luxe';\n" + functie +
    '\nzetVandaagModus(' + JSON.stringify(modus) + ", 'RTF Amsterdam');", { document });
  return attrs;
}

test('een veilig opgeloste Foundation-stad blijft dashboard met zichtbare autorand', () => {
  const stad = foundationModus('surface');
  assert.equal(stad.get('data-rtg-vandaag-luxe'), 'home');
  assert.equal(stad.get('data-rtg-foundation-city'), 'true');
  assert.equal(stad.get('data-rtg-edge-2-state'), 'overview');
  assert.equal(stad.get('data-rtg-edge-2-auto'), 'true');

  const home = foundationModus('home');
  assert.equal(home.get('data-rtg-vandaag-luxe'), 'home');
  assert.equal(home.has('data-rtg-foundation-city'), false);
  assert.equal(home.get('data-rtg-edge-2-state'), 'overview');
  assert.equal(home.get('data-rtg-edge-2-auto'), 'true');
  assert.match(FOUNDATION, /r\.steden\.find\(s => stadSlug\(s\.naam\) === STADSAANVRAAG\)/);
});
