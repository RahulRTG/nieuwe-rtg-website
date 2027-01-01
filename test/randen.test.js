/* De randen van het scherm: instellingen van de bovenrand, Rahul van de
   onderrand. Deze test bewaakt de afspraken die je niet aan de code ziet als
   je er los naar kijkt -- vooral dat er nergens weer een zwevende knop
   terugsluipt, en dat elke pagina die het paneel laadt ook de randen laadt. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { schilVan } = require('../scripts/lib/swvingerafdruk');

const WORTEL = path.join(__dirname, '..');
const lees = p => fs.readFileSync(path.join(WORTEL, p), 'utf8');

function paginas() {
  const uit = [];
  (function loop(map) {
    for (const naam of fs.readdirSync(path.join(WORTEL, map))) {
      const rel = map + '/' + naam;
      if (fs.statSync(path.join(WORTEL, rel)).isDirectory()) { loop(rel); continue; }
      if (naam.endsWith('.html')) uit.push(rel);
    }
  })('public');
  return uit;
}

test('randen.js is geldige JS en levert RTGRanden', () => {
  const bron = lees('public/shared/randen.js');
  assert.doesNotThrow(() => new Function(bron));
  assert.match(bron, /w\.RTGRanden = \{/);
});

test('elk bedieningspaneel heeft de legacy-rand of de centrale DS-schil als eigenaar', () => {
  const mist = [];
  for (const p of paginas()) {
    const html = lees(p);
    const dsSchil = /<html[^>]*\bdata-ds(?:="1")?(?:\s|>)/.test(html) && html.includes('/ds/shell.js');
    if (html.includes('shared/bediening.js') && !html.includes('shared/randen.js') && !dsSchil) mist.push(p);
  }
  assert.deepStrictEqual(mist, [], 'zonder legacy-rand of DS-schil valt het paneel niet te openen');
});

test('het bedieningspaneel bouwt geen eigen zwevende ingang', () => {
  const bron = lees('public/shared/bediening/bediening-02.js');
  // een knop die permanent in beeld staat is precies wat deze ronde opruimde
  assert.ok(!/position:fixed/.test(bron), 'geen vaste knop in het paneel zelf');
  assert.match(bron, /w\.RTGBediening = \{ open: open, sluit: sluit, aanwezig: true \}/);
});

test('de chatbalk van Rahul begint weggelegd en kan weer weg', () => {
  const bron = lees('public/shared/rahul-mond.js');
  assert.match(bron, /className = 'rmond rm-weg ds-rahul-mond'/, 'start onzichtbaar');
  assert.match(bron, /window\.RTGRahul\.sluit = function/, 'kan opgeruimd worden');
  assert.ok(!/rm-dicht/.test(bron), 'geen half ingeklapte pil meer, alleen weg of open');
});

test('de Rahul-laag ligt boven de werkschillen van de apps', () => {
  // #station en de andere schillen staan vast op z-index 60 en hoger; een
  // chatbalk die je oproept moet daaroverheen, anders roep je iets op dat je
  // niet ziet (dat ging eerder mis).
  for (const [bestand, klassen] of [
    ['public/ds/componenten/rahul-mond.css', ['.ds-rahul-mond.rmond', '.ds-rahul-mond.rm-uit']],
    /* Het antwoordvenster (.mgz-sheet) zweeft niet meer: het zit in .mgz-blok
       en staat daar gewoon in de stroom. Het BLOK is dus het element dat boven
       de app-schillen moet liggen, en dat is nu wat we hier toetsen. */
    ['public/ds/componenten/samen.css', ['.ds-samen-knop', '.ds-samen-host .mgz-blok', '.ds-samen-banner']]
  ]) {
    const bron = lees(bestand);
    for (const k of klassen) {
      const selector = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{');
      const begin = selector.exec(bron);
      assert.ok(begin, k + ' ontbreekt');
      const stuk = bron.slice(begin.index);
      const m = /z-index:\s*(\d+)\s*;/.exec(stuk.slice(0, 500));
      assert.ok(m, k + ' heeft geen z-index');
      assert.ok(Number(m[1]) > 200, k + ' ligt op ' + m[1] + ', onder de app-schillen');
    }
  }
});

/* Hier stond: "de onderrand laat de home-pil van het OS met rust". Die toets
   bewaakte een uitzondering in een gebaar dat er niet meer is -- omhoog vegen
   vanaf de onderrand riep Rahul op, en moest daarbij de home-pil ontwijken.
   Rahul heeft nu overal zijn eigen balk (shared/metgezel.js), dus het gebaar is
   weg en de uitzondering ook. In plaats van de oude toets weg te laten, legt
   deze vast DAT er nog maar een rand is: anders sluipt de tweede er ooit weer
   in zonder dat iemand de afweging opnieuw maakt. */
test('er is nog maar een rand: boven, en die opent alleen het bedieningspaneel', () => {
  const bron = lees('public/shared/randen.js');
  assert.match(bron, /w\.RTGRanden = \{ boven: openBoven \};/, 'de laag levert alleen de bovenrand');
  assert.ok(!/openOnder|rahulDoel/.test(bron), 'geen onderrand-gebaar meer in de laag');
  assert.ok(!/os-thuis-pill/.test(bron), 'en dus ook de uitzondering voor de home-pil niet meer');
});

/* Deze broncontroles bewijzen aansluiting en herstelpaden, NIET geometrie.
   De oude checks lazen een onbereikbare metgezel-balk (eigenRahul=true).
   Actieve eigenaren: Rahul-tab voor context/gesprek, handenvrij voor de balk,
   metgezel voor Samen. Geen tweede controller voor dezelfde ingang.

   Nog uit te voeren browser-eindproef op de twee leveranciersroutes:
   - open/sluit Rahul-tab en Samen via hun bestaande hooks; heropen met context;
   - open/leg handenvrij weg; controleer focus en bereikbare laatste formulieractie;
   - meet overlap met Edge, safe area en toetsenbord op mobiel en desktop,
     ook bij tekstvergroting en lange antwoorden. De vaste 3.6rem-reservering
     is slechts een CSS-contract, geen bewijs dat alle geometrie vrij blijft.
   Compacte-standpersistentie van de oude KLEIN-tak was nooit actief; die
   productwens blijft open en wordt hier niet als bestaand gedrag voorgesteld. */
test('Rahul en Samen behouden actieve ingangen en expliciete sluit- en herstelpaden', () => {
  const tab = lees('public/shared/rahul-tab.js');
  const hv = lees('public/shared/handenvrij-balk.js');
  const mgz = lees('public/shared/metgezel.js');
  assert.match(mgz, /\/shared\/rahul-tab\.js/);
  assert.match(mgz, /\/shared\/handenvrij\.js/);
  assert.match(tab, /host\.appendChild\(tab\)/, 'de actieve Rahul-ingang wordt aangesloten');
  assert.match(tab, /window\.RTGMetgezel\.rahul=(?:async )?function/);
  assert.match(tab, /page\.hidden=!ja/);
  assert.match(tab, /rtg-command-close[^\n]*open\(false\)/, 'Rahul kan terug naar het werkblad');
  assert.match(hv, /root\.RTGRahul\.open = haalOp; root\.RTGRahul\.sluit = legWeg/);
  assert.match(hv, /balk\.classList\.remove\('hv-weg'\)/, 'handenvrij kan terugkomen');
  assert.match(hv, /balk\.classList\.add\('hv-weg'\)/, 'handenvrij kan worden weggelegd');
  assert.match(mgz, /window\.RTGMetgezel\.samen = toonSamen/);
  assert.match(mgz, /sSheet\.hidden = false/);
  assert.match(mgz, /sSheet\.hidden = true/);
});

test('actieve presentaties beginnen verborgen en handenvrij heeft een expliciete ruimtereservering', () => {
  const tab = lees('public/shared/rahul-tab.js');
  const stijl = lees('public/ds/componenten/rahul.css');
  const hv = lees('public/shared/handenvrij-balk.js');
  const hvStijl = lees('public/ds/componenten/handenvrij.css');
  assert.match(tab, /page\.hidden=true/);
  assert.match(stijl, /\.ds-rahul\[hidden\](?:\s*,[^{}]+)?\s*\{\s*display:\s*none;?\s*\}/);
  assert.match(hv, /balk\.className = 'ds-handenvrij__balk hv-balk hv-weg'/);
  assert.match(hv, /chat\.hidden = true/);
  assert.match(hvStijl, /\.ds-handenvrij\.hv-ruimte:not\(:is\(\.hv-bureau,\.hv-opgeruimd,\.hv-weg\)\)\s*\{\s*padding-block-end:\s*3\.6rem;\s*\}/);
  assert.doesNotMatch(hvStijl, /\.ds-handenvrij[^{}]*\{\s*padding-block-end:\s*0;\s*\}/, 'inactieve bediening behoudt de onderruimte van het scherm');
  assert.match(hv, /classList\.remove\('hv-opgeruimd'\)/);
  assert.match(hv, /classList\.add\('hv-opgeruimd'\)/);
  const verborgen = hvStijl.match(/\.ds-handenvrij__balk\.hv-weg,[^{]+\{\s*display:\s*none;\s*\}/);
  assert.ok(verborgen, 'de balk begint verborgen in de canonical component');
  assert.match(verborgen[0], /\.ds-handenvrij__werk\.hv-weg/);
  assert.match(verborgen[0], /\.ds-handenvrij__chat\.hv-weg/);
});

test('html en script van dezelfde bouw, en een mismatch herstelt zichzelf een keer', () => {
  /* Het zwarte scherm waar dit vandaan komt: de browser had de pagina vers en
     het script nog uren oud (of andersom). Zo'n mix bouwt het beginscherm niet
     op en zegt niets -- geen fout in de console, alleen zwart. Het is hier
     meer dan eens gebeurd, en elke keer duurde het lang voor iemand doorhad
     dat de code al gerepareerd was.

     Drie dingen moeten waar blijven: beide bestanden dragen DEZELFDE stempel
     (anders herlaadt elke bezoeker meteen), het script vergelijkt ze, en het
     doet dat met een merk in sessionStorage zodat een blijvend verschil geen
     herlaadlus wordt. Die laatste is de gevaarlijkste: een lus is erger dan
     het zwarte scherm dat we repareren. */
  const html = lees('public/apps/app.html');
  const js = lees('public/apps/app-main.js');
  const inHtml = /<meta name="rtg-bouw" content="([^"]+)">/.exec(html);
  const inJs = /var RTG_BOUW = '([^']+)';/.exec(js);
  assert.ok(inHtml, 'app.html draagt een bouwstempel');
  assert.ok(inJs, 'app-main.js draagt een bouwstempel');
  assert.equal(inHtml[1], inJs[1], 'html en script komen uit dezelfde bouw');
  assert.notEqual(inHtml[1], '0', 'npm run build heeft de stempel echt gezet');
  assert.match(js, /sessionStorage\.setItem\('rtg_bouw_ververst'/, 'een tweede poging wordt onthouden');
  assert.match(js, /verversen hielp niet, we gaan door/, 'en dan gaat de app door in plaats van te blijven herladen');
});

test('de service worker vraagt na bij de server, ook als de browser denkt vers te zijn', () => {
  /* "Network-first" stond in de kop, maar fetch(e.request) mag gewoon uit de
     browsercache komen. Een script dat daar nog uren als vers in ligt werd dus
     zonder navragen geserveerd, terwijl de pagina er wel vers doorheen kwam --
     precies de mix hierboven. */
  const sw = lees('public/sw.js');
  assert.match(sw, /new Request\(e\.request, \{ cache: 'no-cache' \}\)/,
    'de service worker vraagt na in plaats van de browsercache te geloven');
});

test('offline cache verwart geen interfacevariant en wist geen buurapp', () => {
  const sw = lees('public/sw.js');
  assert.doesNotMatch(sw, /ignoreSearch\s*:\s*true/,
    'een semantische query zoals ?magnaat=1 mag nooit de gewone app-shell krijgen');
  assert.match(sw, /\/\\\.\(\?:js\|css\)\$\//,
    'alleen JS en CSS mogen hun vingerafdrukquery offline afleggen');
  assert.match(sw, /e\.request\.mode === 'navigate' && !url\.search/,
    'een navigatie met betekenisvolle query mag niet op kale Home terugvallen');
  assert.match(sw, /k\.startsWith\('rtg-app-'\) && k !== CACHE/,
    'de RTG-worker mag uitsluitend zijn eigen oude caches verwijderen');
});

test('alle geïmporteerde stijlen van de gedeelde omlijsting zitten in de PWA-cache en bouwafdruk', () => {
  const imports = [...lees('public/shared/rtg-heritage.css').matchAll(/@import url\(['"]\.\/([^'"]+)/g)];
  assert.ok(imports.length > 0, 'de toets moet de echte stylesheet-imports meten');
  for (const worker of ['public/sw.js','public/apps/foundation/sw.js']) {
    const schil = new Set(schilVan(lees(worker)) || []);
    for (const m of imports) assert.ok(schil.has('/shared/' + m[1]), worker + ': ' + m[1] + ' mist in de installatiecache');
  }
});

test('iedere installeerbare RTG-pas heeft zijn exacte offline startdocument', () => {
  /* Een verse PWA kan voor het eerst zonder netwerk worden gestart. De drie
     pasmanifesten openen niet kale Home maar een eigen ?pas=-adres. Omdat de
     worker semantische query's terecht niet aliast, moeten juist die echte
     startadressen tijdens install exact zijn voorgecached. */
  const schil = new Set(schilVan(lees('public/sw.js')) || []);
  for (const naam of ['rtg', 'lifestyle', 'business']) {
    const manifest = JSON.parse(lees('public/manifests/pas-' + naam + '.webmanifest'));
    assert.ok(manifest.start_url.includes('?pas='), naam + ' heeft geen eigen pas-startadres');
    assert.ok(schil.has(manifest.start_url), manifest.start_url + ' ontbreekt als exact offline document');
  }
});

test('iedere gestempelde Command-module bepaalt dezelfde bouwstempel', () => {
  const html = lees('public/apps/app.html');
  const build = lees('scripts/build.js');
  const paden = [...html.matchAll(/src="\/(shared\/command(?:\/[^"?]+)?\.js)\?v=/g)].map((m) => m[1]);
  assert.ok(paden.length >= 11, 'de toets ziet niet de volledige Command-runtime');
  for (const p of paden) assert.ok(build.includes("'" + p + "'"), p + ' ontbreekt in commandDelen');
});

test('een kapotte kaart maakt het beginscherm niet zwart', () => {
  /* Het gemelde beeld was: "ik zie alleen de AI-balk". Dat is geen balk die te
     veel doet maar een scherm dat niet gebouwd wordt. renderAll() riep twintig
     opbouwfuncties na elkaar aan zonder vangnet; struikelde de eerste, dan
     stierf de rest mee en bleef alleen over wat vast in de HTML staat.

     Een zwart scherm is bovendien de slechtste foutmelding die er is: het zegt
     niet wat er stuk is en niet dat de rest het nog zou doen. Elke stap loopt
     nu door stap(), die de fout bij naam noemt en doorgaat. In een echte
     browser nagemeten met een expres stukgemaakte renderHome: tien tabbladen,
     Salon en Betalen gewoon gevuld, en in de console "onderdeel renderHome van
     het beginscherm ging mis". */
  const bron = lees('public/apps/app-main.js');
  assert.match(bron, /function stap\(naam, fn\) \{\s*try \{ fn\(\); \} catch/,
    'stap() vangt een struikelende kaart op');
  assert.match(bron, /console\.error\('\[rtg\] onderdeel "' \+ naam/,
    'en noemt hem bij naam, anders is het nog steeds een raadsel');
  /* Het beginscherm gaat rechtstreeks door stap(). De tabbladen erachter gingen
     door naBeeld() -- een voor een NA het eerste beeld, met dezelfde stap().

     DAT IS SINDSDIEN VERANDERD, en deze toets is meeverhuisd naar de eigenschap
     in plaats van naar het mechanisme. Uitstellen bleek niet genoeg: gemeten
     kostte een keer de app openen 66 API-verzoeken, want ALLE tabbladen werden
     gevuld terwijl je er een ziet. Drie keer openen liep tegen de eigen
     verzoeklimiet. Een tabblad haalt zijn gegevens nu op als je hem OPENT
     (vulTab in app-main-12.js).

     Wat onveranderd moet blijven -- en dat is wat deze toets bewaakt -- is dat
     elke lader door hetzelfde vangnet loopt. Struikelt er een, dan staat de rest
     er gewoon en zegt de console welke het was. Zowel naBeeld() als vulTab()
     roepen stap() aan; wie een derde weg toevoegt die dat niet doet, loopt hier
     tegenaan. */
  assert.match(bron, /stap\('renderHome', renderHome\)/, 'het beginscherm loopt door het vangnet');
  assert.match(bron, /function naBeeld\(stappen\)/, 'de losse laders gaan na het eerste beeld');
  assert.match(bron, /function vulTab\(tab\)/, 'een tabblad vult zich als je hem opent');
  assert.match(bron, /for \(const \[naam, fn\] of lijst\) stap\(naam, fn\)/,
    'en vulTab draait elke lader door hetzelfde vangnet');
  for (const laat of ['renderSalon', 'renderTerPlaatse', 'laadTickets']) {
    assert.match(bron, new RegExp("\\['" + laat + "', \\(\\) => " + laat + "\\(\\)\\]"),
      laat + ' hangt aan een tabblad en loopt dus door stap()');
  }
  assert.match(bron, /\['laadBestellen', laadBestellen\]/,
    'laadBestellen hangt aan geen enkel tabblad en blijft in de uitgestelde rij');
  assert.match(bron, /const \[naam, fn\] = stappen\[i\+\+\];\s*stap\(naam, fn\)/,
    'en naBeeld draait elke stap door hetzelfde vangnet');
  assert.ok(!/\n\s+renderHome\(\);/.test(bron),
    'en niet meer kaal, want dan neemt hij de rest weer mee');

  /* De tegels komen NIET uit renderAll maar uit bouw() in de OS-laag, en die
     stond buiten elk vangnet: gooide een icoon, dan brak de lus af en bleef er
     geen enkele tegel over. Dat is het beeld dat gemeld werd, en het is de
     reden dat het afschermen van renderAll alleen niet hielp. */
  assert.match(bron, /catch \(e\) \{\s*const naam = typeof it === 'string'/,
    'een kapotte tegel kost niet de hele rij');
  assert.match(bron, /Een onderdeel van dit scherm laadde niet: /,
    'en wat er misging staat op het scherm, niet alleen in de console');
});
