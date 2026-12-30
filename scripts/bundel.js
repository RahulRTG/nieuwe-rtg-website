/* Bundelt de opgeknipte app-scripts weer samen.

   De grote app-scripts (leverancier.js, app-main.js, personeel.js,
   backoffice.js, techniek.js, meldkamer.js) zijn te groot om prettig in een bestand te
   bewerken, maar delen intern een gesloten scope:
   je kunt ze niet zomaar in losse modules hakken zonder alles te herschrijven.
   Daarom bewaren we de bron opgeknipt per onderdeel in public/apps/<naam>/,
   en plakken die delen bij de build weer aaneen tot exact hetzelfde bestand.
   De uitvoer is byte-voor-byte gelijk aan de som van de delen: geen enkele
   gedragsverandering, alleen een prettiger te onderhouden bron.

   Gebruik:
     const { bundels, bundel, schrijfBundels, controleer } = require('./bundel');
   - bundel(naam)         -> de samengevoegde inhoud als string
   - schrijfBundels()     -> schrijft elke bundel naar public/apps/<naam>.js
   - controleer()         -> gooit als een bundel afwijkt van de losse delen
*/
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', 'public');

// Welke bundels bestaan er, en waar staan hun delen. De delen worden op naam
// gesorteerd samengevoegd (vandaar de NN- prefix), en rauw aaneengeplakt zodat
// het resultaat exact de oorspronkelijke bron is.
const bundels = {
  'apps/lifestyle-lus.js': 'apps/lifestyle-lus',
  'shared/interface/modules/travel.js': 'shared/interface/modules/travel',
  'shared/edge/rahulzicht.js': 'shared/edge/rahulzicht',
  'shared/interface/world-widget-surfaces.js': 'shared/interface/world-widget-surfaces',
  'shared/edge/blikveld.js': 'shared/edge/blikveld',
  'shared/interface/workspace-composer.js': 'shared/interface/workspace-composer',
  'shared/interface/workspace-continuity.js': 'shared/interface/workspace-continuity',
  'shared/interface/workspace-runtime.js': 'shared/interface/workspace-runtime',
  // Grote browserowners blijven één bestand aan de clientkant; hun bron volgt
  // de bestaande gesloten scope in leesbare delen onder de 10 kB-grens.
  'apps/reizen-veilig.js': 'apps/reizen-veilig',
  'shared/interface/world-desktop-frame.js': 'shared/interface/world-desktop-frame',
  'shared/rahul-tab.js': 'shared/rahul-tab-entry',
  // Rahul brengt u naar de actie: zoeken, aankomen, reizen.
  'shared/rahul-tab/brengen.js': 'shared/rahul-tab/brengen',
  'shared/rtg-edge-2-loader.js': 'shared/rtg-edge-2-loader',
  'shared/wereldschil.js': 'shared/wereldschil',
  // Bestaande owners houden hun ene browserbestand en gesloten scope. Bron
  // volgt de grens tussen weergave/laden en bediening, byte voor byte gelijk.
  'apps/voertuig.js': 'apps/voertuig',
  'shared/randen.js': 'shared/randen',
  'shared/rahul-tab/style-base.js': 'shared/rahul-tab/style-base',
  // Gedeelde scope behouden; de bron volgt de bestaande grens tussen
  // toegang/projectie en presentatie/editor. De uitvoer blijft byte-identiek.
  'apps/magnaat-leven.js': 'apps/magnaat-leven',
  'apps/ovroutes.js': 'apps/ovroutes',
  // Editorial V4: de presentatiehelpers en de annotatie-/levenscycluslaag
  // delen bewust een gesloten scope. De browser houdt een bestand; de bron
  // blijft per verantwoordelijkheid onder de modulegrens.
  'shared/rtg-editorial-v4.js': 'shared/rtg-editorial-v4',
  'shared/rtg-edge-smart-menu.js': 'shared/rtg-edge-smart-menu',
  'apps/boardroom.js': 'apps/boardroom',
  'apps/foundation/samen.js': 'apps/foundation/samen',
  'apps/foundation/mediawijs.js': 'apps/foundation/mediawijs',
  'apps/rtg-protect.js': 'apps/rtg-protect',
  'apps/werkplek-bureaus.js': 'apps/werkplek-bureaus',
  'apps/defensie.js': 'apps/defensie',
  'apps/office/blad.js': 'apps/office/blad',
  'apps/office/app.js': 'apps/office/app',
  'shared/handenvrij-scherm.js': 'shared/handenvrij-scherm',
  'shared/mond.js': 'shared/mond',
  'shared/rahulpoort.js': 'shared/rahulpoort',
  'shared/geluid.js': 'shared/geluid',
  'shared/clipdeler.js': 'shared/clipdeler',
  'shared/rtg-schil.js': 'shared/rtg-schil',
  'shared/handenvrij-bureau.js': 'shared/handenvrij-bureau',
  'shared/handenvrij-balk.js': 'shared/handenvrij-balk',
  'shared/sterren.js': 'shared/sterren',
  'shared/drie.js': 'shared/drie',
  'shared/levendekleur.js': 'shared/levendekleur',
  'shared/bediening.js': 'shared/bediening',
  'shared/klok3d.js': 'shared/klok3d',
  'shared/glyf.js': 'shared/glyf',
  // RTG Gebaren: de kern en het licht, het gebaar zelf, de wegen die geen veeg
  // zijn (tik, greep, toetsen, vasthouden), en de actielade met de publieke deur
  'shared/gebaar.js': 'shared/gebaar',
  'shared/qr.js': 'shared/qr',
  'shared/klok.js': 'shared/klok',
  'shared/metgezel.js': 'shared/metgezel',
  /* DE MEDIAPOORT. Als bundel en niet als een tweede script, en dat is hier
     het hele punt. shared/media.js stond op 10531 byte en moest onder de 10 kB
     uit keuringsregel 13; de naad was allang benoemd (de diagnose tegenover de
     zichtbare melding), maar knippen leek 26 pagina's een TWEEDE script te
     kosten -- voor een module wiens hele werk is om te WERKEN als er iets stuk
     is. Die ruil is nooit gemaakt, en hoefde ook niet: een bundel is voor de
     browser precies EEN bestand. De delen zijn byte voor byte het origineel. */
  'shared/media.js': 'shared/media',
  // het app-menu: stijl, tekens, de eigen functies van een app, de vaste
  // functies, het blad en de knop -- zes onderdelen achter elkaar in een IIFE
  'shared/appmenu.js': 'shared/appmenu',
  'shared/rtghorloge.js': 'shared/rtghorloge',
  'apps/residentie.js': 'apps/residentie',
  // Zakelijk vervoer deelt één gesloten schermstaat tussen goedkeuringen,
  // reisbeleid en maandoverzicht. De browser houdt daarom hetzelfde ene
  // bestand; de bron volgt de bestaande grens vóór het reisbeleid.
  'apps/zakelijk-voorzijde.js': 'apps/zakelijk-voorzijde',
  'apps/leverancier.js': 'apps/leverancier',
  'apps/app-main.js': 'apps/app-main',
  'apps/personeel.js': 'apps/personeel',
  'apps/backoffice.js': 'apps/backoffice',
  // RTG Command: de schil, de elf werkplekken en de gedeelde staat -- zeven
  // delen omdat elke werkplek zijn eigen tekenaar heeft en die niet in elkaars
  // bestand horen te wonen
  'apps/command.js': 'apps/command',
  // De Regie van de zaak: één scherm dat zowel in de zaak-app als in de
  // personeels-PDA hangt. Drie delen: de vorm, de werkplekken Nu/Lijst, en de
  // rest (zoeken, dossier, rechtzetten, regels).
  'shared/zaakcommand.js': 'shared/zaakcommand',
  // De bureau-PDA: één werking voor de drie ontwerpbureaus (studio, hardware,
  // architect). Deel 1 is de tabel met wat per bureau verschilt, deel 2 de
  // werking die daarvoor drie keer bestond en uit elkaar liep.
  // De cookiemelding: zij meet de grond waarop zij staat, en die meting groeide
  // haar bestand uit. Twee delen: de melding zelf en de grondmeting.
  'shared/cookie.js': 'shared/cookie',
  'shared/bureaupda.js': 'shared/bureaupda',
  'apps/techniek.js': 'apps/techniek',
  'apps/meldkamer.js': 'apps/meldkamer',
  'apps/foundation/gezin-rt.js': 'apps/foundation/gezin-rt',
  'apps/foundation/sessie.js': 'apps/foundation/sessie',
  'shared/basis.js': 'shared/basis',
  'shared/ios.js': 'shared/ios',
  'shared/deelmenu.js': 'shared/deelmenu',
  // uitvoer.js draagt twee onderwerpen (de gegevens en de bediening) en kwam
  // daarmee over de 10 KB-lat; opgeknipt precies langs die grens
  'shared/uitvoer.js': 'shared/uitvoer',
  'apps/notities/app.js': 'apps/notities/app',
  'apps/agenda/app.js': 'apps/agenda/app',
  'apps/bestanden/paneel.js': 'apps/bestanden/paneel',
  'apps/bestanden/app.js': 'apps/bestanden/app',
  // LibraryOS Studio + Reader delen één gesloten UI-staat; de browser krijgt
  // één bestand, de bron blijft langs de Reader-naad onder de modulegrens.
  'apps/library/app.js': 'apps/library/app',
  'apps/rtgschool/leer.js': 'apps/rtgschool/leer',
  'apps/schoolpartner/app.js': 'apps/schoolpartner/app',
  /* De vijf enterprise-delen van School Partner. Ze delen geen scope met
     app.js -- elk is een eigen IIFE -- maar ze zijn per stuk over de 10 KB
     gegroeid, en de huisregel is dan: opknippen bij een naad die iets
     betekent. De naad ligt telkens tussen "wat toont het" en "wat doet het". */
  'apps/schoolpartner/veiligheid.js': 'apps/schoolpartner/veiligheid',
  'apps/schoolpartner/hr.js': 'apps/schoolpartner/hr',
  'apps/schoolpartner/geld.js': 'apps/schoolpartner/geld',
  'apps/schoolpartner/dossier.js': 'apps/schoolpartner/dossier',
  'apps/schoolpartner/enterprise-beheer.js': 'apps/schoolpartner/enterprise-beheer',
  'shared/i18n.js': 'shared/i18n',
  'shared/borden.js': 'shared/borden',
  'shared/werkos.js': 'shared/werkos',
  'shared/verbinding.js': 'shared/verbinding',
  'shared/teamcall.js': 'shared/teamcall',
  /* De sprong: de korte weg naar elke functie. Drie delen op een echte naad --
     wat hij is en waar zijn lijst vandaan komt, hoe hij eruitziet, en wat een
     tik doet. Hij groeide over de 10 KB toen hij naast bestemmingen ook de
     HANDELINGEN van het scherm ging tonen (TIKKEN.md fase 2). */
  'shared/sprong.js': 'shared/sprong'
};

function deelBestanden(deelMap) {
  const dir = path.join(PUB, deelMap);
  return fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort()
    .map((n) => path.join(dir, n));
}

function bundel(uitvoer) {
  const delen = deelBestanden(bundels[uitvoer]);
  return Buffer.concat(delen.map((f) => fs.readFileSync(f)));
}

/* Eén definitie voor de parserveiligheid die de zware-bundeltoets bewaakt. */
function blokkeertHtmlParser(tag) {
  return /\b(?:defer|async)\b/i.test(String(tag || '')) === false;
}

function schrijfBundels() {
  const geschreven = [];
  for (const uit of Object.keys(bundels)) {
    const inhoud = bundel(uit);
    const doel = path.join(PUB, uit);
    let oud = null; try { oud = fs.readFileSync(doel); } catch (e) {}
    if (!oud || !oud.equals(inhoud)) { fs.writeFileSync(doel, inhoud); geschreven.push(uit); }
  }
  return geschreven;
}

// Faalt als een uitgecheckte bundel niet gelijk is aan de som van zijn delen.
// Alle afwijkingen in een keer: wie bij de eerste stopt, meldt "1 probleem"
// terwijl er vier zijn, en dat getal wordt overgeschreven als feit.
function controleer() {
  const scheef = [];
  for (const uit of Object.keys(bundels)) {
    const inhoud = bundel(uit);
    const doel = path.join(PUB, uit);
    const oud = fs.readFileSync(doel);
    if (!oud.equals(inhoud)) scheef.push(uit + ' (bundel ' + oud.length + ', delen ' + inhoud.length + ' bytes)');
  }
  if (scheef.length) {
    /* De melding zei hier alleen "draai `npm run build`", en dat is precies de
       handeling die de nieuwste inhoud weggooit wanneer de BUNDEL de nieuwe
       kant is (iemand bewerkte de bundel in plaats van de delen). Zo verdween
       hier het lege beginscherm en het app-menu. Kijk dus eerst welke kant de
       nieuwe is; pas dan bouwen. */
    throw new Error(scheef.length + ' bundel(s) wijken af van hun losse delen: ' +
      scheef.join(', ') +
      '. KIJK EERST welke kant de nieuwe is (`git diff -- <bundel>`): `npm run build` OVERSCHRIJFT de bundel met de delen, ' +
      'dus een wijziging die alleen in de bundel staat is daarna weg. Zet hem eerst in de delen; die zijn de bron.');
  }
}

module.exports = { bundels, bundel, blokkeertHtmlParser, schrijfBundels, controleer };

// Direct aanroepbaar: node scripts/bundel.js  -> schrijf de bundels.
if (require.main === module) {
  const g = schrijfBundels();
  console.log('[bundel] ' + (g.length ? 'bijgewerkt: ' + g.join(', ') : 'niets te doen (bundels al actueel)'));
}
