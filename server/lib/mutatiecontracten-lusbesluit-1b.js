/* MUTATIECONTRACTEN, lusbesluit deel 1b: de leesroutes van het festival, de
   tafel en de marechaussee. Vorm, meting en aftekening: ./mutatiecontracten-lusbesluit-1.js. */
'use strict';
const { authLet, object, leest, beschermd } = require('./mutatiecontracten-lusbesluit-1');

const FEST = object('festival', 'supplierAuth, en mijn() laat alleen een festival van de eigen zaak door');
const FESTBAAS = object('festival', 'supplierAuth, een festival van de eigen zaak, en in de handler de managerrol');
const TAFEL = object('sleutel', 'gastAuth: de tafelsleutel uit het lichaam wijst een open rekening en een deelnemer aan');
const KMAR = authLet('supplierAuth; de handler laat alleen een zaak van het type marechaussee door');

const CONTRACTEN = {
  'POST /api/festival/bezetting': leest('festival.bezetting.lezen', FEST,
    'kern/festival/bezetting.js telt uit de scans wie er per plek binnen is; er wordt geen scan of telling bewaard.'),
  'POST /api/festival/boekingen': leest('festival.boekingen.lezen', FEST,
    'de kern in kern/festival/artiest.js geeft de boekingen van de editie; wijzigen loopt via een eigen route.'),
  'POST /api/festival/dag/nu': leest('festival.dag.nu.lezen', FEST,
    'zoekt welke festivaldag bij dit moment hoort (kern/festival/model.js); een berekening op datum en tijd.'),
  'POST /api/festival/dienst/mijn': leest('festival.dienst.mijn.lezen', FEST,
    'filtert de diensten op de naam uit de sessie (kern/festival/dienst.js).'),
  'POST /api/festival/diensten': leest('festival.diensten.lezen', FEST,
    'geeft het rooster van de editie terug uit kern/festival/dienst.js, zonder iets in te delen.'),
  'POST /api/festival/geheugen': leest('festival.geheugen.lezen', FESTBAAS,
    'geeft de bewaarde afdrukken van afgesloten dagen. De afdruk zelf ontstaat bij /dag/sluiten.'),
  'POST /api/festival/gereed': leest('festival.gereed.lezen', FEST,
    'kern/festival/gereedheid.js weegt de bestaande controles en geeft een oordeel; dat oordeel wordt niet bewaard.'),
  'POST /api/festival/normen': leest('festival.normen.lezen', FEST,
    'kern/festival/norm.js geeft de normen van de editie; zetten is een andere route.'),
  'POST /api/festival/partner/lijst': leest('festival.partner.lijst', FEST,
    'kern/festival/partner.js geeft de partners van de editie met hun stand.'),
  'POST /api/festival/podiumbeeld': leest('festival.podiumbeeld.lezen', FEST,
    'kern/festival/podium.js stelt het beeld van een podium samen uit programma en bezetting.'),
  'POST /api/festival/producten': leest('festival.producten.lezen', FEST,
    'geeft de producten en rekent per product de ruimte uit; er wordt geen plek vastgehouden.'),
  'POST /api/festival/ruimte': leest('festival.ruimte.lezen', FEST,
    'kern/festival/bundel.js rekent uit hoeveel er nog verkocht kan worden. Een plek claimen is een andere handeling.'),
  'POST /api/festival/terrein': leest('festival.terrein.lezen', FEST,
    'kern/festival/terrein.js geeft de plekken als boom terug.'),
  'POST /api/festival/tijdlijn': leest('festival.tijdlijn.lezen', FEST,
    'kern/festival/tijdlijn.js legt programma, diensten en meldingen naast elkaar, zonder ze aan te raken.'),
  'POST /api/festival/gast/passen': leest('festival.gast.passen.lezen', authLet('auth, geen gastsessie; de codenaam komt uit de sessie'),
    'geeft de eigen passen zonder de pascode. De code tonen is /gast/pas/toon en die heeft een eigen besluit.'),
  'POST /api/festival/gast/programma': leest('festival.gast.programma.lezen', authLet('auth, geen gastsessie'),
    'geeft het programma van de editie zoals een bezoeker het mag zien; er wordt niets bewaard.'),

  'POST /api/gast/club/tafel': leest('gast.club.tafel.lezen', TAFEL,
    'routes/gast/club.js leest met Hlees, de variant die geen lege doos aanmaakt.'),
  'POST /api/gast/concierge': leest('gast.concierge.lezen', TAFEL,
    'stelt uit kaart en rekening een voorstel samen; er wordt niets besteld en niets bewaard.'),
  'POST /api/gast/kaart': leest('gast.kaart.lezen', TAFEL,
    'kern/horeca/kaart.js geeft de menukaart van de zaak voor dit moment.'),
  'POST /api/gast/logboek': leest('gast.logboek.lezen', TAFEL,
    'geeft het spoor van de eigen rekening; het kijken zelf komt er niet in.'),
  'POST /api/gast/rekening': leest('gast.rekening.lezen', TAFEL,
    'gastBeeld maakt het beeld van de rekening voor deze deelnemer; geen regel en geen bedrag verandert.'),
  'POST /api/gast/waarom': leest('gast.waarom.lezen', TAFEL,
    'legt uit waarom een regel op de rekening staat zoals hij staat, uit het beleid van de zaak.'),
  'POST /api/gast/verzoek/soorten': leest('gast.verzoek.soorten', TAFEL,
    'geeft de vaste lijst soorten verzoeken. Hooguit komt in het geheugen een lege lijst klaar te staan, zonder save().'),

  'POST /api/kmar/ai': leest('kmar.ai', KMAR,
    'kern/marechaussee-ai.js leest de cockpit en geeft advies; het beslist en bewaart niets. Wat de meter niet ' +
    'ziet: met een aangesloten model gaat een vrije vraag bij elke oproep opnieuw naar dat model. Dat kost een ' +
    'tweede aanroep en verandert hier geen gegevens. Net als bij de cockpit zet seed() eenmalig de basis klaar.'),
  ...Object.fromEntries([
    ['cockpit', 'telt de controles, rondes en open incidenten van vandaag en geeft signalen'],
    ['incidenten', 'geeft de incidenten met de lijsten zones en soorten']
  ].map(([p, wat]) => ['POST /api/kmar/' + p, beschermd('kmar.' + p, 'idempotent', KMAR,
    'beide oproepen gaven 200 en lieten niets na; er was geen schrijfpoging via save().',
    'de handler ' + wat + '. Daarbij roept hij seed() aan (kern/marechaussee.js), die het genre klaarzet en ' +
    'alleen in demostand de zaak KMAR toevoegt als die er nog niet is. De tweede oproep vindt dat al staan. ' +
    'Daarom beschermd en niet "leest alleen".')]))
};

module.exports = { CONTRACTEN };
