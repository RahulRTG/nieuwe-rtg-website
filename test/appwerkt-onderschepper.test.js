'use strict';
/* BETROUWBAARHEID.md par. 7, stap 1: van de knoppen die de proef niet kon
   aantikken, lag er bij 572 "iets overheen". Wat dat iets is -- een lade die een
   mens eerst dichttikt, of een balk die de knop voorgoed bedekt -- bepaalt of
   het een eigenschap van de proef is of een productdefect. appwerkt.js bewaart
   daarom het element uit de log van Playwright; deze toets houdt vast dat hij
   het juiste element leest. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { onderschepper } = require('../scripts/appwerkt');

test('het element dat de klik opving, als tag#id.klasse uit de log van Playwright', () => {
  assert.equal(onderschepper('  - <div class="edge-lade open" id="edgeLade">…</div> intercepts pointer events'),
    'div#edgeLade.edge-lade.open');
  assert.equal(onderschepper('<div role="dialog" class="modal"></div> intercepts pointer events'), 'div.modal');
});

test('bij een subtree telt de wortel die over de knop ligt, niet het kind', () => {
  assert.equal(onderschepper('<span class="label">Menu</span> from <nav id="schilbalk" class="rtg-balk vast">…</nav> subtree intercepts pointer events'),
    'nav#schilbalk.rtg-balk.vast');
});

test('geen element in de log is "onbekend", nooit een verzonnen naam', () => {
  assert.equal(onderschepper('Timeout 2500ms exceeded'), 'onbekend');
  assert.equal(onderschepper(''), 'onbekend');
});

/* Een weigering met een zin is pas een defect als het scherm die zin niet toont;
   daarvoor moet de zin eerst betrouwbaar uit het antwoord komen. */
test('de zin van een weigering komt uit {"error": ...}, en anders is er geen', () => {
  const { weigerZin } = require('../scripts/appwerkt');
  assert.equal(weigerZin('{"error":"Schrijf op wat er gebeurde."}'), 'Schrijf op wat er gebeurde.');
  assert.equal(weigerZin('{"error":"  "}'), null, 'een lege zin zegt de gebruiker niets');
  assert.equal(weigerZin('{"fout":"x"}'), null);
  assert.equal(weigerZin('<html>kapot</html>'), null, 'geen JSON is geen zin');
});

test('een lange weigering wordt als geheel gelezen, niet afgekapt', () => {
  const { weigerZin } = require('../scripts/appwerkt');
  const lang = JSON.stringify({ error: 'Hiervoor heb ik nog je paspoortgegevens nodig; dat vraag ik even.',
    soort: 'vlucht', ontbreekt: ['paspoortnummer', 'geldig tot', 'nationaliteit'], uitleg: 'x'.repeat(200) });
  assert.equal(weigerZin(lang), 'Hiervoor heb ik nog je paspoortgegevens nodig; dat vraag ik even.');
  assert.equal(weigerZin(lang.slice(0, 200)), null, 'zo zag de meter het vroeger: afgekapt is het geen JSON');
});

test('een expliciete afwijzing met reden volgt dezelfde zichtbaarheidstoets als error', () => {
  const { weigerZin } = require('../scripts/appwerkt');
  assert.equal(weigerZin('{"ok":false,"reden":"Geef eerst een vacature op."}'), 'Geef eerst een vacature op.');
  for (const body of [{ ok: true, reden: 'Dit is geen weigering.' }, { reden: 'Losse uitleg.' },
    { ok: false, reden: {} }, { ok: false, reden: '  ' }, null]) {
    assert.equal(weigerZin(JSON.stringify(body)), null);
  }
  assert.equal(weigerZin('{"error":"De bestaande foutzin.","ok":false,"reden":"Andere uitleg."}'), 'De bestaande foutzin.');
});

/* Een tik die in de limiet liep, zegt via de log van Playwright HOE ver hij
   kwam. "reden niet gemeld" verborg dat de tik vaak wel was verstuurd -- en dan
   staat de laag erachter open (zie de Escape na een mislukte tik in
   scripts/appwerkt.js). Traag is nooit "aangetikt": alle drie blijven een
   reden waarom de knop NIET is aangetikt. */
test('de reden van een mislukte tik: bekend, verstuurd-maar-niet-afgerond, of bezet', () => {
  const { klikReden } = require('../scripts/appwerkt');
  assert.equal(klikReden('Timeout\n - <div class="x"></div> intercepts pointer events'), 'intercepts pointer events');
  assert.equal(klikReden('Timeout 2500ms exceeded.\n - waiting for element to be visible, enabled and stable\n - element is visible, enabled and stable\n - scrolling into view if needed\n - done scrolling\n - performing click action'),
    'tik verstuurd maar niet afgerond binnen de limiet');
  assert.equal(klikReden('Timeout 2500ms exceeded.\n - attempting click action\n - waiting for element to be visible, enabled and stable'),
    'pagina antwoordde niet binnen de limiet');
  assert.equal(klikReden('Timeout 10000ms exceeded.\n - waiting for locator(\'[data-appwerkt="1"]\')'),
    'bediening werd opnieuw getekend voor activering');
  assert.equal(klikReden('Timeout 2500ms exceeded.\n - waiting for locator'), 'reden niet gemeld');
  assert.equal(klikReden(''), 'reden niet gemeld');
});

test('alleen een verdwenen of geblokkeerde knop krijgt eenmaal een schone tegenproef', () => {
  const { redenVoorSchoneTegenproef } = require('../scripts/appwerkt');
  for (const reden of ['intercepts pointer events', 'element is outside of the viewport', 'element is not visible',
    'element is not stable', 'pagina antwoordde niet binnen de limiet', 'bediening werd opnieuw getekend voor activering']) {
    assert.equal(redenVoorSchoneTegenproef(reden), true, reden);
  }
  assert.equal(redenVoorSchoneTegenproef('element is not enabled'), false,
    'een echt uitgeschakelde bediening mag door heropenen niet groen worden');
  assert.equal(redenVoorSchoneTegenproef('tik verstuurd maar niet afgerond binnen de limiet'), false,
    'een onzekere mutatie mag nooit automatisch opnieuw worden verstuurd');
});

test('een geometrisch bewegende bediening gebruikt uitsluitend de echte toetsenbordroute als terugval', () => {
  const bron = require('node:fs').readFileSync(require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(bron, /async function tikAlsGebruiker[\s\S]{0,1800}keyboard\.press\('Enter'\)/);
  assert.match(bron, /async function tikAlsGebruiker[\s\S]{0,4200}element is not stable\|pagina antwoordde niet binnen de limiet/,
    'alleen een nog niet verstuurde geometrische muisactie mag naar het toetsenbord terugvallen');
  assert.doesNotMatch(bron, /async function tikAlsGebruiker[\s\S]{0,1800}dispatchEvent\(['"]click/,
    'de meter mag een klik niet rechtstreeks in het DOM veinzen');
  assert.match(bron, /page\.click\('\[data-appwerkt="1"\]', \{ timeout: 10000, noWaitAfter: true \}\)/,
    'de echte muisroute krijgt een begrensde stabiliteitswacht onder integrale belasting');
  assert.match(bron, /scrollIntoView\(\{ block: 'center', inline: 'nearest', behavior: 'instant' \}\)/,
    'de normale scrollroute houdt de gemarkeerde bediening buiten vaste Edge-lagen');
  assert.match(bron, /gedeeldeLaagOpen[\s\S]{0,900}keyboard\.press\('Escape'\)[\s\S]{0,900}rtg-edge-status-panel\[aria-hidden=/,
    'een reeds beproefde gedeelde Edge-laag sluit via haar gewone Escape-route voor de app verdergaat');
  assert.match(bron, /tikAlsGebruiker\(page, k\.modaal \|\| k\.edgeApp, k\.merk, bereik\)/,
    'bewegende modale en Edge-bediening gebruikt de volwaardige focus- en Enter-route');
  assert.match(bron, /bediening werd opnieuw getekend voor activering[\s\S]{0,500}markeerOpnieuwGetekendeBediening[\s\S]{0,500}page\.click\('\[data-appwerkt="1"\]'/,
    'een vóór activering opnieuw gemonteerde bediening wordt op dezelfde stabiele identiteit opnieuw gemarkeerd en echt geklikt');
});

test('een expliciete bedieningsidentiteit blijft gelijk wanneer alleen de zichtbare status wijzigt', () => {
  const bron = require('node:fs').readFileSync(require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  const stabieleMerken = bron.match(/return bron \? \[el\.tagName, bron\]\.join\('\|'\)/g) || [];
  assert.equal(stabieleMerken.length, 5,
    'inventarisatie, replay en controle moeten dezelfde stabiele bronidentiteit gebruiken');
});

test('een Edge-kloon en haar bronbediening delen één toegankelijke identiteit', () => {
  const bron = require('node:fs').readFileSync(require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.equal((bron.match(/label \|\| el\.title \|\| el\.innerText \|\| el\.value/g) || []).length, 5,
    'bron en kloon moeten dezelfde naamvolgorde gebruiken');
  assert.equal((bron.match(/if \(bron\.startsWith\('control:'\)\) bron = '';/g) || []).length, 5,
    'de technische control-prefix mag geen tweede zakelijke handeling maken');
  assert.equal((bron.match(/replace\(\/\^\(\[\^\\p\{L\}\\p\{N\}\]\+\)\\s\+\/u, '\$1'\)/g) || []).length, 5,
    'witruimte na een visueel pictogram mag bron en Edge-kloon niet verdubbelen');
});

test('kortlevende bevestigingen, beleid en documentacties verklaren zichzelf aan de bedieningsmeter', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const lees = (bestand) => fs.readFileSync(path.join(__dirname, '..', bestand), 'utf8');
  assert.match(lees('public/apps/mijn-relaties.html'), /sluitToestemmingen[\s\S]{0,120}data-hoofdactie/);
  assert.match(lees('public/shared/social-intelligence-data.js'), /sociaal-beleid-[\s\S]{0,120}data-hoofdactie/);
  assert.match(lees('public/shared/social-intelligence-deck.js'), /rtgSocialRahulSubmit[\s\S]{0,120}data-hoofdactie/);
  assert.match(lees('public/apps/office/app/app-02a2.js'), /office-fase-[\s\S]{0,120}data-hoofdactie/);
  assert.match(lees('public/shared/gebaar/gebaar-04.js'), /data-hoofdactie/);
  assert.match(lees('public/shared/gebaar/gebaar-03.js'),
    /data-rtg-adaptive-source['"], ['"]gebaar-acties[\s\S]{0,160}data-hoofdactie/,
    'de kortlevende deur naar veegacties moet vóór een verversing bedienbaar zijn');
  assert.match(lees('public/shared/uitvoer/uitvoer-02.js'),
    /rtguitvoer-knop[\s\S]{0,520}data-hoofdactie/,
    'Meenemen bestaat alleen bij uitvoerbare gegevens en moet vóór een hertekening worden bediend');
  assert.match(lees('public/shared/deelmenu/deelmenu-02.js'),
    /data-rtg-adaptive-source['"], ['"]deel-[\s\S]{0,120}data-stand/,
    'een herbouwde deeltab moet dezelfde appstand en control-identiteit houden');
  assert.match(lees('public/apps/mijnmall.js'),
    /data-rtg-adaptive-source="mijnmall-lijst-open" data-stand="mijnmall-lijst"/,
    'de wisselende labels Openen en Inklappen moeten één herstelbare lijststand houden');
  assert.match(lees('public/shared/rtg-docs-2026.css'),
    /\.rtd-nav\{[^}]*z-index:45/,
    'RTDocs-navigatie moet boven de iOS-kop en onder dialogen blijven');
});

test('Zorg laadt via haar eigen tab en niet via een uitgestelde achtergrondtaak', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const tabbron = fs.readFileSync(path.join(__dirname, '../public/apps/app-main/app-main-12.js'), 'utf8');
  const opbouwbron = fs.readFileSync(path.join(__dirname, '../public/apps/app-main/app-main-12a.js'), 'utf8');
  const zorgbron = fs.readFileSync(path.join(__dirname, '../public/apps/app-main/app-main-13.js'), 'utf8');
  const meterbron = fs.readFileSync(path.join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(tabbron, /zorg:\s*\[\['laadCare',\s*\(\)\s*=>\s*laadCare\(\)\]\]/,
    'de directe Zorg-ingang moet de echte zorglader activeren');
  assert.doesNotMatch(opbouwbron, /\[\s*['"]laadCare['"]\s*,\s*laadCare\s*\]/,
    'Home mag Zorg niet daarnaast nog eens als achtergrondtaak laden');
  assert.match(zorgbron, /data-view=["']zorg["'][\s\S]{0,180}aria-busy[\s\S]{0,900}removeAttribute\(['"]aria-busy['"]\)/,
    'Zorg moet zijn echte asynchrone laadvenster toegankelijk publiceren');
  assert.match(meterbron, /\.view\.active\[aria-busy=\\?"true\\?"\]/,
    'de bedieningsmeter moet het actieve drukke tabblad afwachten');
});

test('een intern appcontract kan de persona van zijn organisatorische wereld preciseren', () => {
  const { rijen } = require('../scripts/appwerkt');
  const zorg = rijen().find((rij) => rij.functie === 'tab:zorg');
  assert.equal(zorg && zorg.wereld, 'FoundationOS');
  assert.equal(zorg && zorg.persona, 'lid',
    'de ledenapp-Zorgtab gebruikt het ledenaccount, ook al staat hij onder de gezinswereld');
});

test('een definitieve relatiebeëindiging blijft achter de veilige annuleringsroute', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const bron = fs.readFileSync(path.join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  const scherm = fs.readFileSync(path.join(__dirname, '../public/apps/mijn-relaties.html'), 'utf8');
  assert.match(bron, /\^ja,\\s\*sluit deze\\b/,
    'de definitieve sluitactie moet als risicostap na Laat maar worden bediend');
  assert.match(scherm, /Sluit deze relatie[\s\S]{0,180}data-stand["'], ['"]relatie-gevolgen/,
    'de gevolgenopener moet na Laat maar via zijn bestaande schermstand herhaalbaar zijn');
});

test('Cercle declareert zijn terugroute als herstelbare schermstand', () => {
  const bron = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/apps/cercle.html'), 'utf8');
  const edge = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/shared/rtg-adaptive-edge-controls.js'), 'utf8');
  assert.match(bron, /class="terug" data-stand="cercle-kantoor" href="\/apps\/lifestyle\.html"/,
    'de kantoorroute moet na dynamische Cercle-acties opnieuw bedienbaar blijven');
  assert.match(edge, /app:!!embed\|\|root\.matches\(APP\)/,
    'bediening uit een embedded appheader moet app-eigendom houden in Adaptive Edge');
  assert.match(edge, /if\(src\.frame\)b\.dataset\.rtgAdaptiveFrame='true'/,
    'dezelfde bediening moet haar frameherkomst behouden zodat een bronapp geen bestemmingsbediening erft');
  const meter = require('node:fs').readFileSync(require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(meter, /frameBediening \|\| el\.getAttribute\('data-rtg-adaptive-frame'\) !== 'true'/,
    'alleen een expliciete frame-adapter mag paneelbediening aan de gemeten app toeschrijven');
});

test('de replaygrens groeit begrensd mee met onafhankelijke resterende bediening', () => {
  const { herstelgrens } = require('../scripts/appwerkt');
  assert.equal(herstelgrens(0), 32);
  assert.equal(herstelgrens(1), 32);
  assert.equal(herstelgrens(2), 64);
  assert.equal(herstelgrens(4), 128);
  assert.equal(herstelgrens(40), 128, 'de meter kan nooit onbeperkt blijven herhalen');
});

test('de afsluitronde kijkt naar werkelijk aangeraakte bediening en niet alleen naar geselecteerde bediening', () => {
  const bron = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(bron, /const onbewezenMerken = \(\) => \[\.\.\.gevondenMerken\][\s\S]{0,180}!aangetiktMerken\.has\(merk\)/,
    'een dynamisch herbouwde knop blijft open totdat haar tik werkelijk is bewezen');
  assert.match(bron, /for \(const merk of onbewezenMerken\(\)\) gehad\.delete\(merk\)/,
    'een geselecteerde maar onbewezen knop moet opnieuw selecteerbaar worden');
  assert.match(bron, /misluktMerken\.add\(k\.merk\)[\s\S]{0,120}nietKlikbaar\.push/,
    'een aantoonbaar mislukte knop blijft een fout en mag geen eindeloze retry worden');
  assert.doesNotMatch(bron, /if \(gehad\.size < gevonden\)/,
    'selectie alleen mag de 100%-afsluitregel niet meer bepalen');
});

test('de integrale klikgrens laat grote dynamische schermen hun vervolgacties afmaken', () => {
  const bron = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(bron, /const MAXKLIK = 2048;/,
    'meer dan tweehonderd unieke controls met replaypaden moeten binnen een eindige ronde passen');
});

test('een herhaalde hoofdopener gaat voor algemene dialoogopeners', () => {
  const bron = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(bron,
    /if \(!doel && magHerhalen\)[\s\S]{0,5000}Number\(!alVoorkeur\.includes\(merk\(a\)\)\)[\s\S]{0,300}Number\(!hoofdopener\(a\)\)[\s\S]{0,500}Number\(!dialoogOpener\(a\)\)/,
    'kortlevende vervolgacties moeten via hun gedeclareerde hoofdopener worden hersteld');
});

test('herstel onthoudt de waargenomen openerroute voor resterende bediening', () => {
  const bron = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(bron, /const openerVoorMerk = new Map\(\);/);
  assert.match(bron, /if \(k\.routeOpener && !bekendVoorKlik\.has\(merk\)[\s\S]{0,320}openerVoorMerk\.set\(merk, k\.merk\)/,
    'nieuw ontdekte bediening moet aan haar werkelijk gebruikte opener worden gekoppeld');
});

test('alleen een aantoonbare URL-overgang bewijst een trage navigatieklik', () => {
  const bron = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../scripts/appwerkt.js'), 'utf8');
  assert.match(bron, /const navigeerdeOndanksWacht = k\.routeOpener && !opIngang\(\)/,
    'alleen een verklaarde navigatiebediening met werkelijk gewijzigde URL mag als geraakte knop tellen');
});

test('een herstelbare locatiekeuze telt niet als gesloten toegangsdeur', () => {
  const { POORTEN } = require('../scripts/appwerkt');
  assert.ok(POORTEN.includes('#poort.zien:not([data-poort-soort="locatie"])'));
  assert.ok(!POORTEN.includes('#poort.zien'),
    'de generieke selector zou Navigatie na een geweigerde locatie ten onrechte afsluiten');
});
