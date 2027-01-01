const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const realityRuntime = require('../public/shared/social-intelligence-runtime.js');

const ROOT = path.join(__dirname, '..');
const lees = bestand => fs.readFileSync(path.join(ROOT, bestand), 'utf8');

test('de gedeelde commandotoets vraagt altijd een bewuste sneltoets', () => {
  assert.equal(realityRuntime.isCommandKey(null), false);
  assert.equal(realityRuntime.isCommandKey({ ctrlKey:true, metaKey:false, key:'k' }), true);
  assert.equal(realityRuntime.isCommandKey({ ctrlKey:false, metaKey:true, key:'K' }), true);
  assert.equal(realityRuntime.isCommandKey({ ctrlKey:false, metaKey:false, key:'k' }), false);
});

test('Sociaal en de editorial Salon houden hun eigen inhoud en de gedeelde Edge', () => {
  const sociaal = lees('public/apps/sociaal.html');
  const salon = lees('public/apps/salon.html');

  assert.match(sociaal, /class="ds-scherm ds-sociaal/);
  assert.match(sociaal, /\/ds\/rtg-ds\.css/);
  assert.doesNotMatch(sociaal, /<style|\/shared\/(?:social-elite|sociaal-elite|sociaal-command)\.css/);
  assert.match(sociaal, /Mensen maken uw wereld\./);
  assert.match(sociaal, /class="sociaal-stage"/);
  assert.match(salon, /class="salon-werkveld"/);
  assert.match(salon, /class="salon-stage"/);
  assert.match(salon, /\/ds\/rtg-ds\.css/);
  assert.doesNotMatch(salon, /\/shared\/randen\.js/);
  assert.doesNotMatch(salon, /\/shared\/(?:salon-elite|social-elite)\.css/);
  assert.match(salon, /const TABS=\[\['feed','Feed'\].*\['ik','Mijn profiel'\]\]/);
});

test('de elite-schil houdt mobiele bediening op een menselijke maat', () => {
  const sociaal = lees('public/shared/sociaal-elite.css');
  const salon = lees('public/shared/salon-elite.css');
  assert.match(salon, /\.rtg-salon-elite \.rij button[\s\S]*min-height:44px/);
  assert.match(salon, /\.rtg-salon-elite \.knop[\s\S]*min-height:48px/);
  assert.match(salon, /body\.rtg-stijl\.rtg-salon-elite \.kaart[\s\S]*background-image:none/,
    'Salon-kaarten winnen ook van het gedeelde donkere oppervlak');
  assert.match(salon, /body\.rtg-stijl\.rtg-salon-elite input:not\(\[type=range\]\)[\s\S]*background:#fff/,
    'velden blijven op het lichte Salon-oppervlak leesbaar');
  assert.match(sociaal, /\.sociaal-ruimtes a[\s\S]*min-height:(?:6[4-9]|[7-9]\d)px/);
});

test('Social OS heeft overal dezelfde vijf primaire ruimtes', () => {
  const suite = lees('public/shared/social-suite.js');
  const salon = lees('public/apps/salon.html');
  const sociaal = lees('public/apps/sociaal.html');
  const routes = ['/apps/sociaal.html', '/apps/comm.html', '/apps/salon.html',
    '/apps/genootschap.html', '/apps/sociaal-prive.html'];
  for (const route of routes) {
    assert.ok(suite.includes(route), route + ' staat in de gedeelde schil');
    assert.ok(salon.includes(route), route + ' staat in De Salon');
    assert.ok(sociaal.includes(route) || route === '/apps/sociaal.html', route + ' staat in Vandaag');
  }
  for (const app of ['comm', 'genootschap', 'pulse', 'meet', 'vonk', 'rendezvous', 'cercle', 'entourage', 'attenties']) {
    const html = lees('public/apps/' + app + '.html');
    if (html.includes('data-ds="1"')) {
      assert.match(html, /\/ds\/rtg-ds\.css/);
      assert.doesNotMatch(html, /\/shared\/social-suite\.(?:css|js)/);
    } else if (['genootschap', 'pulse'].includes(app)) {
      assert.match(html, /\/shared\/randen\.js/);
      assert.doesNotMatch(html, /\/shared\/social-suite\.(?:css|js)/,
        app + ' krijgt geen tweede suitebalk naast de gedeelde Edge');
    } else {
      assert.match(html, /\/shared\/social-suite\.css/);
      assert.match(html, /\/shared\/social-suite\.js/);
    }
  }
});

test('de suiteschil gebruikt echte routes en laat appbediening voorgaan op beschrijvende tekst', () => {
  const suite = lees('public/shared/social-suite.js');
  const salon = lees('public/apps/salon.html');
  const genootschap = lees('public/apps/genootschap.html');

  assert.match(suite, /persoon\.setAttribute\('href', '\/apps\/salon\.html#ik'\)/,
    'de profielzegel opent de bestaande Salon-profielruimte');
  assert.doesNotMatch(suite, /\/apps\/profiel\.html/,
    'de schil verzint geen profielpagina die niet bestaat');
  assert.match(salon, /BEGIN_TAB=.*inzicht\|ik.*location\.hash/,
    'de Salon kan de profielruimte rechtstreeks openen');
  assert.doesNotMatch(suite, /Mensen, voorkeuren en reisgereedheid rond uw gezelschap/,
    'de hero kaapt de bestaande tabnaam Uw gezelschap niet');
  assert.match(genootschap, /<script id="rtgAppMenuJs" src="\/shared\/appmenu\.js" defer><\/script>/,
    'Genootschap wacht niet op een laat dynamisch appmenu');
  assert.match(suite, /plaatsKringmenu[\s\S]*kop\.insertBefore\(knop, kop\.firstChild\)/,
    'de Kringen-kop houdt het appmenu buiten de ingeklapte mobiele titelrij');
});

test('de privéwereld ontsluit bestaande capabilities zonder een tweede gegevenslaag', () => {
  const privé = lees('public/apps/sociaal-prive.html');
  for (const route of ['/apps/meet.html', '/apps/vonk.html', '/apps/rendezvous.html',
    '/apps/cercle.html', '/apps/entourage.html', '/apps/attenties.html']) {
    assert.ok(privé.includes(route), route + ' heeft een volwaardige ingang');
  }
  assert.doesNotMatch(privé, /fetch\(|localStorage|<form/i,
    'de hub navigeert alleen; de bestaande apps blijven eigenaar van hun gegevens');
  assert.match(privé, /Niets gaat weg zonder uw bevestiging|pas na uw bevestiging/);
});

test('de nieuwe suiteschil bewaakt bruikbare bediening en responsieve panelen', () => {
  const css = lees('public/shared/social-suite.css');
  assert.match(css, /body\.rtg-suite-page button,[\s\S]*min-height:44px/);
  assert.match(css, /@media\(min-width:1280px\)[\s\S]*rtg-message-context/);
  assert.match(css, /@media\(max-width:900px\)[\s\S]*rtg-suitenav[\s\S]*bottom:0/);
  assert.match(css, /rtg-social-circles:not\(\.rtg-edge-host\)>header\.ios-nav>#osMenuBtn\{display:flex!important;\}/,
    'de mobiele Kringen-schil houdt zijn systeemdeur alleen zichtbaar zolang Edge geen eigenaar is');
  assert.doesNotMatch(css, /rtg-social-circles[^}]*#osMenuBtn\{[^}]*display:none/,
    'geen responsieve regel mag het appmenu verbergen');
});

test('de Social-filter bedient echte serverregels en is volledig met toetsenbord te gebruiken', () => {
  const html = lees('public/apps/sociaal.html');
  assert.match(html, /id="sociaalFilterMenu" role="menu"/);
  assert.equal((html.match(/role="menuitemradio"/g) || []).length, 5);
  assert.match(html, /const FILTERS = \{/);
  assert.match(html, /const filterRegels = regels =>/);
  assert.match(html, /if \(WERELD_DATA\) teken\(WERELD_DATA\)/);
  assert.match(html, /if \(LIJN_DATA\) tekenLijn\(LIJN_DATA\)/);
  assert.match(html, /\['ArrowDown', 'ArrowUp', 'Home', 'End'\]/);
  assert.match(html, /e\.key === 'Escape'/);
});

test('alle zichtbare Salon-acties zijn aan hun bestaande productroutes gekoppeld', () => {
  const html = lees('public/apps/salon.html');
  for (const route of ['/api/like', '/api/salon/bewaar', '/api/salon/verberg',
    '/api/salon/meld', '/api/salon/archiveer', '/api/salon/weg', '/api/salon/plaats',
    '/api/salon/volg-lid', '/api/salon/bio', '/api/salon/reacties',
    '/api/salon/reageer', '/api/salon/reactie-weg', '/api/salon/ai/bijschrift',
    '/api/salon/ai/reacties', '/api/chat/send']) {
    assert.ok(html.includes(route), route + ' is aangesloten');
  }
  assert.match(html, /id="salonMelding" role="status" aria-live="polite"/);
  assert.match(html, /async function werk\(knop,taak\)/);
  assert.match(html, /postId:Number\(b\.dataset\.like\),liked:b\.getAttribute\('aria-pressed'\)!=='true'/);
  assert.match(html, /id="wisZoek"/);
  assert.match(html, /#zoekveld'\)\.onkeydown/);
  assert.match(html, /TERUG_PROFIEL/);
});

test('de uitgebreide Social- en Salon-scripts blijven syntactisch geldig', () => {
  for (const bestand of ['public/apps/sociaal.html', 'public/apps/salon.html']) {
    const html = lees(bestand);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    assert.ok(scripts.length, bestand + ' heeft een inline productscript');
    for (const script of scripts) assert.doesNotThrow(() => new Function(script));
  }
});

test('Reality Engine is in elke Social-ruimte dezelfde werkende systeemlaag', () => {
  const apps = ['sociaal', 'salon', 'comm', 'genootschap', 'sociaal-prive', 'pulse',
    'meet', 'vonk', 'rendezvous', 'cercle', 'entourage', 'attenties'];
  for (const app of apps) {
    const bron = lees('public/apps/' + app + '.html');
    if (bron.includes('data-ds="1"')) {
      assert.match(bron, /\/ds\/rtg-ds\.css/);
      if (app !== 'sociaal') assert.doesNotMatch(bron, /\/shared\/social-intelligence(?:-(?:deck|runtime|data))?\.(?:css|js)/);
      else assert.doesNotMatch(bron, /\/shared\/social-intelligence\.css/);
      continue;
    }
    if (['salon', 'genootschap', 'pulse'].includes(app)) {
      const html = lees('public/apps/' + app + '.html');
      assert.match(html, /\/shared\/randen\.js/);
      assert.doesNotMatch(html, /\/shared\/social-intelligence(?:-(?:deck|runtime|data))?\.(?:css|js)/,
        app + ' gebruikt de gedeelde Edge zonder afzonderlijk Reality-commandodeck');
      continue;
    }
    assert.match(lees('public/apps/' + app + '.html'),
      /<link href="\/shared\/social-intelligence\.css" rel="stylesheet">/,
      app + ' laadt de Intelligence-stijl zonder visuele flits');
    assert.match(lees('public/apps/' + app + '.html'),
      /<script src="\/shared\/social-intelligence\.js" defer><\/script>/,
      app + ' laadt de gedeelde Intelligence-laag');
    assert.match(lees('public/apps/' + app + '.html'),
      /<script src="\/shared\/social-intelligence-deck\.js" defer><\/script>/,
      app + ' laadt het gedeelde commandodeck');
    assert.match(lees('public/apps/' + app + '.html'),
      /<script src="\/shared\/social-intelligence-runtime\.js" defer><\/script>/,
      app + ' laadt de gedeelde Intelligence-runtime');
    assert.match(lees('public/apps/' + app + '.html'),
      /<script src="\/shared\/social-intelligence-data\.js" defer><\/script>/,
      app + ' verbindt het commandodeck met de bestaande Social-routes');
  }

  const js = lees('public/shared/social-intelligence.js') +
    lees('public/shared/social-intelligence-deck.js') +
    lees('public/shared/social-intelligence-runtime.js') +
    lees('public/shared/social-intelligence-data.js');
  assert.match(js, /REALITY GRAPH/);
  assert.match(js, /MENS BESLIST/);
  assert.match(js, /navigator\.onLine/);
  assert.match(js, /location\.protocol === 'https:'/,
    'de netwerkstatus claimt alleen TLS wanneer de pagina echt via HTTPS draait');
  assert.match(js, /event\.ctrlKey \|\| event\.metaKey/);
  for (const route of ['/api/sociaal/graaf', '/api/sociaal/beleid',
    '/api/sociaal/beleid/zet', '/api/sociaal/rahul', '/api/sociaal/actielog']) {
    assert.ok(js.includes(route), route + ' is in de Control Plane aangesloten');
  }
  assert.match(js, /role="tablist"/);
  assert.match(js, /Waarop dit antwoord rust/);
  assert.match(js, /Automatische verzending bestaat niet/);
  assert.match(lees('public/shared/social-intelligence.js'),
    /laadSocialIntelligenceStijl\('\/shared\/social-intelligence\.css'\)/,
    'de vaste fallback is statisch herleidbaar en blijft bij dezelfde stylesheet');
  assert.doesNotMatch(lees('public/shared/social-intelligence-runtime.js'), /addStylesheet/,
    'de runtime claimt geen tweede stijleigenaar');
  assert.doesNotMatch(js, /on(?:click|keydown|submit)\s*=/i,
    'de gedeelde laag gebruikt geen inline event handlers');
  for (const bestand of ['social-intelligence.js', 'social-intelligence-deck.js',
    'social-intelligence-runtime.js', 'social-intelligence-data.js']) {
    const bron = lees('public/shared/' + bestand);
    assert.doesNotThrow(() => new Function(bron));
    assert.ok(Buffer.byteLength(bron) <= 10 * 1024, bestand + ' blijft onder 10 kB');
  }
});

test('bestaande Social-functies hebben een bedienbare ingang in hun eigen ruimte', () => {
  const verwachtingen = {
    'genootschap.html': ['/genootschap/pas-aan', '/genootschap/nodig-uit', '/genootschap/rol',
      '/genootschap/eruit', '/genootschap/reactie-weg'],
    'pulse.html': ["api('profiel'", "api('volg'"],
    'cercle.html': ["api('cercle/club'", "api('cercle/gast/terug'"],
    'entourage.html': ["api('entourage/persoon'", "api('entourage/doc'", "api('entourage/doc/weg'"],
    'attenties.html': ["schrijf('attenties/relatie'", "schrijf('attenties/gift'", "schrijf('attenties/gift/weg'"]
  };
  for (const [bestand, routes] of Object.entries(verwachtingen)) {
    let html = lees('public/apps/' + bestand);
    if (bestand === 'attenties.html') {
      assert.ok(html.includes('/apps/attenties-app.js'));
      assert.ok(html.includes('/apps/sociaal.html'));
      const bron = lees('public/apps/attenties-app.js');
      assert.doesNotThrow(() => new Function(bron)); html += bron;
    }
    for (const route of routes) assert.ok(html.includes(route), route + ' is aangesloten in ' + bestand);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    for (const script of scripts) assert.doesNotThrow(() => new Function(script), bestand + ' blijft geldige browsersyntaxis');
  }
});

test('Reality Engine blijft bruikbaar, leesbaar en rustig op mobiel', () => {
  const css = lees('public/shared/social-intelligence.css');
  assert.match(css, /--rtg-intel-height:76px/);
  assert.match(css, /\.rtg-intel-command\{[\s\S]*min-height:44px/);
  assert.match(lees('public/shared/social-intelligence.js'), /aria-expanded/,
    'de commandodeck-opener publiceert zijn open of gesloten toestand');
  assert.match(lees('public/shared/social-intelligence-runtime.js'), /aria-expanded/,
    'de commandodeck-runtime houdt de toegankelijke toestand actueel');
  assert.match(css, /@media\(max-width:760px\)[\s\S]*rtg-intel-deck/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)[\s\S]*animation:none/);
  assert.match(css, /\.rtg-suitehero\.rtg-intel-host[\s\S]*min-height:330px/);
  assert.match(css, /body\.rtg-intel-messages \.comm\{inset:calc\(var\(--suite-stack\) \+ var\(--rtg-intel-height\)\)/);
});

test('Adaptive Edge vervangt de oude dubbele Social-randen', () => {
  const css = lees('public/shared/rtg-adaptive-edge.css');
  assert.match(css, /body\[data-rtg-adaptive-ready="true"\]:has\(\.rtg-suitebar\.rtg-edge-owned-bar\)\{--suite-top:0px/,
    'de oude suite-inzet wordt opgeheven zodra Edge gereed is');
  assert.match(css, /:is\([^}]*\.rtg-edge-owned-bar\)\{display:none!important/,
    'oude navigatie en technische telemetrie mogen niet naast Edge zichtbaar blijven');
  assert.match(css, /:has\(\.rtg-intel-strip\.rtg-edge-owned-bar\)\{--rtg-intel-height:0px\}/,
    'ook Social en De Salon tonen techniek pas op verzoek');
  const claim = lees('public/shared/rtg-adaptive-edge-claim.js');
  assert.match(claim, /CLAIM = '[^']*\.rtg-suitebar[^;]*\.salon-socialnav[^;]*\.rtg-intel-strip/,
    'de oude vaste Social-navigatie blijft niet achter de nieuwe Edge staan');
  assert.match(css, /:has\(\.salon-socialnav\.rtg-edge-owned-bar\) \.salon-werkveld\{padding-top:0!important/,
    'een verborgen commandobalk laat geen lege strook boven De Salon achter');
  assert.match(css, /body\.rtg-social-messages\[data-rtg-adaptive-ready="true"\] \.comm\{[\s\S]*var\(--rtg-adaptive-inset\)/,
    'Berichten reserveert de werkelijke ruimte van de nieuwe zwevende rand');
  const runtime = lees('public/shared/social-intelligence-runtime.js');
  assert.match(runtime, /A\.declareer\(\{ id: 'sociaal\.context'[\s\S]*doe: openDeck/,
    'de verborgen technische laag blijft via Acties bereikbaar, als declaratie in RTGAdaptief');
  assert.doesNotMatch(runtime, /registerAction|setProjection/,
    'de runtime vult het tweede register van de Edge niet meer');
  assert.match(lees('public/shared/social-intelligence.js'),
    /command\.setAttribute\('data-rtg-action-key', 'sociaal\.context'\)/,
    'de strookknop draagt de sleutel van de declaratie, zodat het blad hem een keer toont');
  const social = lees('public/apps/sociaal.html');
  assert.match(social, /<section class="sociaal-briefing"/,
    'de menselijke briefing is hoofdinhoud en geen terzijde');
  assert.doesNotMatch(social, /<aside class="sociaal-briefing"/);
});

test('De Salon plaatst foto en video via de mediastore en toont beide in de feed', () => {
  const salon = lees('public/apps/salon.html');
  assert.match(salon, /accept="image\/\*,video\/mp4,video\/webm,video\/quicktime/,
    'de bestandskiezer biedt beeld en video aan');
  assert.match(salon, /fetch\('\/api\/salon\/media'/,
    'grote bestanden reizen rauw en niet als base64 in de JSON-post');
  assert.match(salon, /<video src=/,
    'de feed heeft een echte videospeler');
  assert.match(salon, /normaliseerFoto/,
    'grote telefoonfoto\'s en door de browser leesbare HEIC-foto\'s worden voorbereid');
  assert.match(salon, /\/shared\/ondertitelband\.js/);
  assert.match(salon, /\/api\/salon\/ondertitels/);
  assert.match(salon, /Maak automatisch/);
  assert.match(salon, /Geen gesproken tekst/,
    'een stille video hoeft geen verzonnen ondertiteling te krijgen');

  const route = lees('server/routes/member/salonapp.js');
  assert.match(route, /app\.post\('\/api\/salon\/media'/);
  assert.match(route, /app\.post\('\/api\/salon\/ondertitels'/);
  const kern = lees('server/kern/salon/media.js');
  assert.match(kern, /MAX_VIDEO_BYTES = 60 \* 1024 \* 1024/);
  assert.match(kern, /item\.key === sess\.key/,
    'een tijdelijk upload-id blijft aan de uploader gebonden');
  assert.match(kern, /transcribeerOpname/,
    'dezelfde lokale spraakgrens maakt de tijdregels voor een opname');
});
