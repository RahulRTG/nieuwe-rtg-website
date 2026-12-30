/* DE HERITAGE-DOCTRINE IS CODE, GEEN MOODBOARD.
   Deze toets borgt de vaste wereldpaletten, centrale geometrieën, vier dieptelagen
   en de componentrollen waarmee routes gefaseerd worden opgebouwd. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
function lees(naam) { return fs.readFileSync(path.join(ROOT, naam), 'utf8'); }

const TOKENS = lees('public/shared/rtg-heritage.css');
const MATERIALEN = lees('public/shared/rtg-heritage-materials.css');
const ADAPTERS = lees('public/shared/rtg-heritage-adapters.css');
const COMPONENTEN = lees('public/shared/rtg-heritage-components.css');
const SIMPLE = lees('public/shared/rtg-simple.css');
const PALETTE = lees('public/shared/rtg-world-palette.css');
const WERELDSCHERMEN = lees('public/shared/rtg-world-screen.css');
const BEGIN = lees('public/shared/command/beginscherm.js');
const EDGE = lees('public/shared/rtg-edge-library.js');
const CHECK = lees('scripts/check.js');

test('de centrale laag blijft klein, gesplitst en laat alle delen één keer binnen', () => {
  for (const naam of ['rtg-heritage.css', 'rtg-heritage-materials.css', 'rtg-heritage-adapters.css',
    'rtg-heritage-experiences.css',
    'rtg-heritage-components.css', 'rtg-world-screen.css']) {
    const bytes = fs.statSync(path.join(ROOT, 'public/shared', naam)).size;
    assert.ok(bytes < 10 * 1024, naam + ' hoort onder de 10 KB te blijven, is ' + bytes);
  }
  assert.equal((TOKENS.match(/rtg-heritage-materials\.css/g) || []).length, 1);
  assert.equal((TOKENS.match(/rtg-heritage-adapters\.css/g) || []).length, 1);
  assert.equal((TOKENS.match(/rtg-heritage-experiences\.css/g) || []).length, 1);
  assert.equal((TOKENS.match(/rtg-heritage-components\.css/g) || []).length, 1);
  assert.equal((TOKENS.match(/rtg-world-screen\.css/g) || []).length, 1);
});

test('vier vaste werelden delen één volledige token- en dieptegrammatica', () => {
  for (const wereld of ['living', 'travel', 'work', 'foundation']) {
    const blok = new RegExp('data-rtg-world="' + wereld + '"\\][^{]*\\{([^]*?)\\n\\}').exec(PALETTE);
    assert.ok(blok, wereld + ' mist een vaste wereldidentiteit');
    for (const token of ['bg', 'card', 'card-strong', 'ink', 'muted', 'line', 'signature', 'metal']) {
      assert.match(blok[1], new RegExp('--rtg-world-' + token + ':'), wereld + ' mist ' + token);
    }
    assert.match(PALETTE, /--rtg-world-photo:none!important;/, wereld + ' mag geen foto wereldwijd herhalen');
  }
  for (const token of ['--rtg-depth-content:', '--rtg-depth-focus:', '--rtg-depth-system:',
    '--rtg-radius-content:16px', '--rtg-radius-editorial:16px', '--rtg-radius-system:24px', '--rtg-radius-capsule:999px', '--rtg-target:48px']) {
    assert.ok(TOKENS.includes(token), token + ' ontbreekt');
  }
});

test('LivingOS deelt warm onyx en champagne; routes verzinnen geen eigen thema', () => {
  assert.doesNotMatch(TOKENS, /data-rtg-eigenvlak/);
  assert.doesNotMatch(SIMPLE, /--rtg-world-bg:/);
  const living = PALETTE.match(/data-rtg-world="living"[^}]+/)[0];
  /* De door de gebruiker gekozen fotografische editorial standaard (#444). */
  assert.match(living, /--rtg-world-bg:#100d0a!important/);
  assert.match(living, /--rtg-world-ink:#f7f0e5!important/);
  assert.match(living, /--rtg-world-schema:dark!important/);
  assert.match(PALETTE, /--edge-bar-bg:var\(--rtg-world-card\)!important/);
});

test('Bodoni blijft redactioneel en Inter blijft operationeel', () => {
  assert.match(MATERIALEN, /data-rtg-type="display"/);
  assert.match(MATERIALEN, /:where\(h1,h2\)[^}]*--rtg-display/);
  assert.match(MATERIALEN, /:where\(h3,h4\)[^}]*--rtg-interface/);
  assert.doesNotMatch(MATERIALEN, /body\[data-rtg-skin="heritage"\]\s*\{[^}]*font-family:[^;}]*Bodoni/i,
    'Bodoni mag nooit de lopende bodyletter worden');
  assert.match(COMPONENTEN, /\.rtg-operational-panel[^}]*font-family:Inter/);
  assert.match(COMPONENTEN, /font-variant-numeric:tabular-nums/);
});

test('inhoud en systeemlagen houden hun eigen centrale geometrie', () => {
  assert.match(MATERIALEN, /\.rtg-groep,.kaart,.card,.paneel,.panel,.tegel,.box,.blok[^}]*border-radius:var\(--rtg-radius-content\)/);
  assert.match(MATERIALEN, /dialog,.modal,.sheet,\[role="dialog"\][^}]*border-radius:var\(--rtg-radius-system\)/);
  assert.match(MATERIALEN, /focus-visible/);
  assert.match(MATERIALEN, /prefers-reduced-motion:reduce/);
  assert.match(MATERIALEN, /forced-colors:active/);
  assert.match(CHECK, /rtg-heritage-materials\.css[^]*rtg-radius-content[^]*rtg-radius-system/,
    'de hoofdpoort hoort alleen de centrale Heritage-geometrie toe te laten');
  assert.match(CHECK, /ongeclassificeerde hoek/,
    'een route-eigen afronding hoort een harde bouwfout te blijven');
});

test('de vaste componentgrammatica bevat inhoud, focus, operatie en eerlijke staten', () => {
  for (const rol of ['rtg-world-portal', 'rtg-editorial-hero', 'rtg-context-strip',
    'rtg-moment-list', 'rtg-narrative-panel', 'rtg-operational-panel', 'rtg-side-sheet']) {
    assert.ok(COMPONENTEN.includes('.' + rol), rol + ' ontbreekt');
  }
  for (const toestand of ['loading', 'empty', 'error', 'offline', 'confirmed']) {
    assert.ok(COMPONENTEN.includes('data-state="' + toestand + '"'), toestand + ' ontbreekt');
  }
  assert.ok(COMPONENTEN.includes('.rtg-state__label'), 'een zichtbare, echte statusnaam ontbreekt');
  assert.doesNotMatch(COMPONENTEN, /\.rtg-state\[[^\]]+\]::before\s*\{\s*content:/,
    'statusbetekenis mag niet alleen uit CSS-generated content komen');
  assert.match(COMPONENTEN, /@media\(max-width:700px\)/);
  assert.match(COMPONENTEN, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(COMPONENTEN, /@media\(forced-colors:active\)/);
});

test('uitzonderingscanvassen krijgen geen decoratieve wereldachtergrond', () => {
  for (const grens of ['data-rtg-projectie', 'travel-os-map', 'rtg-edge-workspace',
    'rtg-edge-embed', 'media-werk', 'data-rtg-oppervlak', 'rtg-command-blad']) {
    assert.ok(MATERIALEN.includes(grens), grens + ' ontbreekt');
  }
  assert.doesNotMatch(MATERIALEN, /\.rtg-edge-embed,\[data-ios-uit\]/,
    'data-ios-uit betekent alleen geen iOS-chrome en is niet automatisch een canvas');
  assert.match(MATERIALEN, /video,canvas,#beeld,.zoeker,.speler,.media-studio[^}]*border-radius:0/);
});

test('bestaande echte DOM wordt geadapteerd zonder knoppen of data te kopiëren', () => {
  for (const rol of ['kantoor-intro', 'rtg-intro', 'litem', 'rtg-rij', 'leeg', 'melding', 'veld']) {
    assert.ok(ADAPTERS.includes('.' + rol), rol + ' mist de heritage-adapter');
  }
  assert.doesNotMatch(ADAPTERS, /display\s*:\s*none|visibility\s*:\s*hidden/,
    'een visuele adapter mag echte inhoud of bediening niet verbergen');
  assert.match(ADAPTERS, /@media\(pointer:coarse\)[\s\S]*min-height:var\(--rtg-target\)/);
  assert.match(ADAPTERS, /@media\(max-width:700px\)[\s\S]*min-height:var\(--rtg-target\)/);
  assert.match(ADAPTERS, /prefers-reduced-motion:reduce/);
});

test('Heritage blijft zelfstandig; basis laadt editorial v4 daarna als laatste laag', () => {
  // Na het wereldpalet volgt alleen de editoriale grondbrug voor oudere schermen.
  assert.deepEqual([...TOKENS.matchAll(/@import url\('([^']+)'\);/g)].slice(-2).map(m => m[1]),
    ['./rtg-world-palette.css', './rtg-editorial-system.css']);
  assert.doesNotMatch(TOKENS, /rtg-editorial-v4\.css/,
    'een CSS-import kan nooit na de rest van Heritage winnen');
  const basis = fs.readFileSync(path.join(ROOT,'public/shared/basis/basis-01.js'),'utf8');
  assert.match(basis, /voegBasisStijlToe\('\/shared\/rtg-editorial-v4\.css', 'rtgEditorialV4Css'\)/);
  const heritage = basis.slice(basis.indexOf('function laadHeritageBlad'), basis.indexOf('function pasWereldIdentiteitToe'));
  assert.ok(heritage.indexOf("voegBasisStijlToe('/shared/rtg-heritage.css'") < heritage.indexOf('laadEditorialBlad()'),
    'Heritage wordt eerst geplaatst en editorial v4 wint als laatste laag');
  assert.equal((TOKENS.match(/rtg-simple\.css/g) || []).length, 1);
  assert.match(WERELDSCHERMEN, /data-rtg-screen-root="content"/);
  assert.match(WERELDSCHERMEN, /data-rtg-screen-root="immersive"/);
  assert.match(WERELDSCHERMEN, /data-rtg-component="OperationalPanel"/);
  assert.match(WERELDSCHERMEN, /data-rtg-component="ContextStrip"/);
});

test('iedere wereld krijgt een rustig eigen accent zonder globale herhaalfoto', () => {
  const accents = {living:'#b59063',travel:'#b86a7e',work:'#8da99b',foundation:'#9eb69b'};
  for (const [world,accent] of Object.entries(accents)) {
    const block = PALETTE.match(new RegExp('data-rtg-world="'+world+'"[^}]+'))[0];
    assert.ok(block.includes('--rtg-world-signature:'+accent+'!important'));
  }
  assert.match(PALETTE,/--rtg-world-photo:none!important/);
});

test('het Command-beginscherm gebruikt Rahul en de vier bestaande Heritage-werelden', () => {
  assert.match(BEGIN, /Vraag Rahul om iets te regelen/);
  assert.match(BEGIN, /o\.praat/);
  assert.match(BEGIN, /o\.werelden/);
  assert.match(BEGIN, /o\.open\(x\.url,x\.naam\)/);
  for (const wereld of ['living', 'travel', 'work', 'foundation']) {
    assert.match(BEGIN, new RegExp(wereld + '-heritage-v2\\.jpg'), wereld + ' mist het bestaande filmische wereldbeeld');
  }
  assert.match(BEGIN, /beeld\.loading=index===0\?'eager':'lazy'/,
    'beelden onder de primaire wereld horen pas op aanvraag te laden');
  const VORM = lees('public/ds/componenten/begin.css');
  assert.match(VORM, /\.ds-begin__wereld:first-child \.ds-begin__beeld \{ aspect-ratio: 4 \/ 3; \}/,
    'de primaire mobiele wereld mist zijn redactionele diepte');
  /* Hoog contrast vraagt hier geen eigen regel meer: de naam staat onder de
     foto op de gewone grond, en niet meer als lichte tekst erop. */
  assert.doesNotMatch(SIMPLE + lees('public/shared/command.css'), /\.cmd-(?:leeg|groet|intentie|startwereld|wereldbeeld)\b/,
    'de oude stijlbladen geven het beginscherm weer een tweede vorm');
});

test('de vaste volgorde is Home, Werelden, AI, Acties, Menu', () => {
  const footer = EDGE.match(/<footer class="rtg-edge-bottom">([\s\S]+?)<\/footer>/);
  assert.ok(footer);
  const html = footer[1];
  const posities = [
    html.indexOf('aria-label="Naar home"'), html.indexOf('rtg-edge-worlds-trigger'),
    html.indexOf('rtg-edge-ai"'), html.indexOf('rtg-edge-actions-trigger'),
    html.indexOf('rtg-edge-menu')
  ];
  assert.ok(posities.every(positie => positie >= 0));
  assert.equal(new Set(posities).size, posities.length);
  /* DE KOLOMHELFT IS HIER WEG, EN NIET OMDAT ZIJ ZAKTE. Zij wees naar
     `/* DE ENE MOBIELE RAND`, het blok dat op telefoonbreedte de bediening van
     het scherm zelf verborg; dat blok is teruggedraaid, dus er is geen kolom
     meer om over te oordelen. Wat hier overblijft is de VOLGORDE in de HTML,
     en die staat in shared/rtg-edge-library.js -- los van de vormlaag, en
     ongewijzigd sinds voor die rand bestond. */
});

test('Heritage overschrijft geen route-eigen tekstinkt op donkere eilanden', () => {
  assert.doesNotMatch(MATERIALEN, /:where\(h1,h2\)\{color:var\(--rtg-world-ink\)\}/);
  assert.doesNotMatch(MATERIALEN,
    /:where\(\.sub,\.soft,\.stil,\.meta,\.muted,\.uitleg,small\)\{color:var\(--rtg-world-muted\)\}/);
  assert.doesNotMatch(ADAPTERS,
    /:where\(\.kaart,\.card,\.paneel,\.panel,\.tegel,\.tile,\.vak,\.rtg-groep\)\s*:where\([^}]+\)\{color:/);
  assert.match(ADAPTERS, /\.rtg-groep :where\(h3,\.kop,\.naam,strong\)\{color:var\(--rtg-world-ink\)\}/);
  assert.match(MATERIALEN,
    /body\[data-rtg-skin="heritage"\]\.rtg-stijl :is\(\.knop\.vol,\.knop\.primair,\.knop\.prim,\.knop\.hoofd\)/);
  assert.match(MATERIALEN, /color:var\(--rtg-world-action-ink\)!important/);
  assert.match(MATERIALEN,
    /body\[data-rtg-skin="heritage"\]\.rtg-stijl \.skip\{\s*background:var\(--rtg-world-action\);color:var\(--rtg-world-action-ink\)/);
});

test('de volledige Heritage-laag reist mee in beide offline schillen', () => {
  const schillen = [lees('public/sw.js'), lees('public/apps/foundation/sw.js')];
  const verplicht = [
    '/shared/basis.js',
    '/shared/rtg-world-identity.js',
    '/shared/rtg-heritage.css',
    '/shared/rtg-heritage-materials.css',
    '/shared/rtg-heritage-adapters.css',
    '/shared/rtg-heritage-experiences.css',
    '/shared/rtg-heritage-components.css',
    '/shared/rtg-simple.css',
    '/shared/rtg-world-screen.css',
    '/shared/rtg-heritage-motion.css',
    '/shared/rtg-heritage-motion.js',
    '/shared/rtg-continue-key.css',
    '/shared/rtg-continue-key-core.js',
    '/shared/rtg-continue-key.js',
    '/shared/rtg-heritage-order.js',
    '/images/worlds/heritage/living-heritage-v2.jpg',
    '/images/worlds/heritage/travel-heritage-v2.jpg',
    '/images/worlds/heritage/work-heritage-v2.jpg',
    '/images/worlds/heritage/foundation-heritage-v2.jpg',
    '/fonts/aFTQ7PxzY382XsXX63LUYJSKSKjWXFBP.woff2',
    '/fonts/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7W0Q5nw.woff2'
  ];
  for (const schil of schillen) {
    for (const pad of verplicht) {
      assert.equal((schil.match(new RegExp(pad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length, 1,
        pad + ' hoort exact één keer in iedere offline schil');
    }
  }
});


test('routevarianten en canvaskeuzes zijn volledig herleidbaar tot het centrale register', () => {
  const identity = require('../public/shared/rtg-world-identity');
  const registry = require('../public/shared/rtg-heritage-registry');
  const variants = new Set([...Object.values(registry.profiles).flatMap(p => p.rules), ...registry.common].map(r => r.variant));
  for (const file of fs.readdirSync(path.join(ROOT, 'public/apps'), { recursive: true }).filter(f => f.endsWith('.html'))) {
    const html = lees('public/apps/' + file);
    const body = (html.match(/<body\b[^>]*>/i) || [''])[0];
    const material = (body.match(/data-rtg-eigenvlak="([^"]+)"/) || [])[1];
    assert.equal(material, undefined, file + ' gebruikt nog een oude materiaalvariant');
    /* DS vervangt de oude presentatie, niet de bestaande workspace-runtime.
       Eén runtime mag blijven wanneer DS vooraf start en de route een eigen
       browserbewijs heeft. AlleenDs bewijst daar de werkelijke centrale
       presentatie, behouden domein-DOM en afwezigheid van legacy/extra Edge. */
    if (/class="[^"]*\bds-scherm\b/.test(body)) {
      assert.match(html, /href="\/ds\/rtg-ds\.css"/, file + ' draagt ds-scherm zonder het Design System');
      assert.doesNotMatch(html, /<link\b[^>]*href=["']\/shared\/[^"']+\.css/, file + ' laadt nog legacy-presentatie');
      const loaders = html.match(/<script\b[^>]*src="\/shared\/rtg-world-desktop\.js"[^>]*>/g) || [];
      assert.ok(loaders.length <= 1, file + ' start de gedeelde runtime meermaals');
      if (loaders.length) {
        assert.match(loaders[0], /\sdefer(?:\s|>)/, file + ' wacht niet op de DS-ingang');
        assert.equal(require('../scripts/ontwerpsysteem').dsVoorScript(html, '/shared/rtg-world-desktop.js'), true, file + ': DS vóór runtime');
        const bewijs = JSON.parse(lees('public/ds/contract.json')).bewijs['public/apps/' + file];
        assert.ok(bewijs && fs.existsSync(path.join(ROOT, bewijs)), file + ': route heeft geen eigen browsercontract');
      } else assert.doesNotMatch(body, /data-rtg-layout=/, file + ' claimt een workspace zonder runtime');
      continue;
    }
    if (identity.classify('/apps/'+file) !== 'redirect') {
      assert.match(body, /data-rtg-layout="standard"/, file+' mist de standaard');
      assert.equal((html.match(/src="\/shared\/rtg-world-desktop\.js"/g)||[]).length,1,file+' mist de desktoploader');
    }
    for (const match of html.matchAll(/data-rtg-component-variant="([^"]+)"/g)) assert.ok(variants.has(match[1]), file + ': onbekende componentvariant ' + match[1]);
  }
  for (const route of Object.keys(registry.canvas)) {
    const html = lees('public' + route), body = html.match(/<body\b[^>]*>/i)[0];
    /* Het register benoemt canvasDELEN. Een taak of collectie kan zo'n deel
       bevatten zonder zelf het schermtype Canvas te worden. Elk geregistreerd
       deel blijft bestaan en de DS-route houdt zijn eigen browsercontract. */
    if (/class="[^"]*\bds-scherm\b/.test(body)) {
      const bewijs = JSON.parse(lees('public/ds/contract.json')).bewijs['public' + route];
      assert.ok(bewijs && fs.existsSync(path.join(ROOT, bewijs)), route + ': DS-canvas heeft een eigen browsercontract');
      for (const selector of registry.canvas[route].split(',').map(s => s.trim())) {
        const match = selector.match(/^(\w+)?(?:([.#])([\w-]+))?$/);
        assert.ok(match, route + ': ongekende canvasselector ' + selector);
        const [, tag, soort, naam] = match;
        const elementen = html.match(new RegExp('<' + (tag || '[a-z][a-z0-9-]*') + '\\b[^>]*>', 'gi')) || [];
        assert.ok(elementen.some(el => !soort || (soort === '#'
          ? el.includes('id="' + naam + '"')
          : ((el.match(/class="([^"]*)"/) || [,''])[1].split(/\s+/).includes(naam)))),
        route + ': het geregistreerde canvasdeel bestaat: ' + selector);
      }
      continue;
    }
    assert.match(body, /data-rtg-edge-2-state="compact"/, route + ': canvas opent compact');
    assert.match(body, /data-rtg-edge-2-auto="false"/, route + ': bediening wacht op de gebruiker');
  }
});

test('Het Vooruitzicht gebruikt zijn bestaande schil als begrensd en klikbaar wereldcanvas', () => {
  const registry = require('../public/shared/rtg-heritage-registry');
  const css = lees('public/shared/rtg-world-desktop.css');
  assert.equal(registry.canvas['/apps/living-os.html'], '.lo-shell');
  assert.match(css, /\.wd-page\[data-rtg-canvas-surface\]>\[data-rtg-native-canvas\]/,
    'een native wereldcanvas krijgt binnen de desktopcompositie een eigen hit-testvlak');
  assert.match(css, /position:absolute!important;inset:0!important;[^}]*height:100%!important/,
    'het klikbare canvas vult het begrensde werkvlak');
});

test('beide offline shells bevatten de volledige gedeelde intelligentielaag', () => {
  const files = ['rtg-route-memory-core.js', 'rtg-route-memory.js', 'rtg-operation.js', 'rtg-side-sheet.js', 'rtg-edge-preferences.js', 'rtg-action-dock.js', 'rtg-heritage-registry.js', 'rtg-heritage-components.js', 'rtg-heritage-transition.js', 'rtg-intelligence.css', 'rtg-intelligence-shell.css', 'rtg-world-start.css', 'rtg-world-start.js'];
  for (const sw of ['public/sw.js','public/apps/foundation/sw.js']) for (const file of files)
    assert.ok(lees(sw).includes("'/shared/" + file + "'"), sw + ' mist offline asset ' + file);
});
