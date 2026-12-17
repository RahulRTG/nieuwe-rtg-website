/* ============================================================================
   MUTATIECONTRACTEN -- DE ACHT LEESROUTES VAN DE WEBSITEMAKER.

   Deel van ./mutatiecontracten.js.

   WAAROM DEZE ACHT NU. Tot 17 december 2026 kreeg de idempotentieproef de
   websitemaker niet aan het werk: in zijn wereld bestond geen website, dus
   elke route antwoordde 404 en stond als "de proef kwam er niet bij". Sinds
   de proef een site per kant bouwt, komen deze routes wel aan. Een verse
   afleidgang laat ze dan uit de afgeleide lijst vallen, en dan hoort er een
   uitspraak te liggen over wat een tweede oproep betekent.

   Voor deze acht is die uitspraak per route nagelezen: ze LEZEN.

     haal      zoekt de eigen site op en geeft het ontwerp terug, met de
               afgeleide vlag `wacht` op een kopie.
     cijfers   geeft de tellingen terug.
     versies   geeft de lijst van bewaarde standen terug, zonder de ontwerpen.
     spoor     geeft het verslag terug van wie wat naar buiten bracht.

   Bij cijfers was dat tot deze ronde NIET waar. De eerste opvraag legde een
   lege telling aan (kern/webmaker-meting.js) en de proef zag dat als een
   wijziging in `ledenSites`. Dat is hersteld voordat dit contract is
   geschreven; test/webmaker-meting.test.js bewaakt het, en de ronde waar het
   bewijs hieronder naar verwijst, is op de herstelde code gedraaid.

   WAT ER BIJ VERSIES EN SPOOR NOG STAAT, en het staat in hun `nagekeken`. Hun
   lezers lopen via pot(), en pot() legt op een opslag zonder die bak eenmalig
   een lege `versies` of `spoor` aan in het geheugen. De route bewaart hem
   niet en een herhaling vindt hem en doet niets, dus "een tweede oproep
   verandert niets" klopt. Netjes is het niet: een lezer hoort geen bak aan te
   leggen, en dezelfde gewoonte is bij wis() in die twee bestanden al eens
   weggehaald. Dat herstel is een eigen wijziging met een eigen proefronde.

   De websiteroutes die WERK doen staan in ./mutatiecontracten-webdaden.js.
   ========================================================================== */
'use strict';

const AFGETEKEND = {
  door: 'Claude, handler per route gelezen op 17 december 2026 naast de meting; niet door een mens nagelezen',
  op: '2026-12-17'
};

const BEWIJS = {
  gemeten: 'volle idempotentieronde (IDEMPROEF.json): vijf geslaagde oproepen per route, drie met een sleutel ' +
    'en twee kaal, en geen van de vijf liet iets achter in de gemeten collecties; op de twee kale telde de ' +
    'effectmeter `geen`',
  op: '2026-12-17'
};

const auth = { klasse: 'AUTHENTICATED' };

/* store() in kern/webmaker.js vult op een opslag zonder `ledenSites` eenmalig
   de lege bak in. Dat geldt voor elke websiteroute en raakt deze acht alleen
   op een opslag waarin nog geen enkele site bestaat; dan vinden ze niets en
   antwoorden ze 404. Het staat erbij omdat `nagekeken` hoort te zeggen wat de
   opslagmeter niet kan zien, ook als het klein is. */
const BAK = ' Een opslag zonder `ledenSites` krijgt van store() eenmalig de lege bak; dan bestaat er geen ' +
  'site en antwoordt de route 404.';
const POT = ' De lezer loopt via pot(), die op een opslag zonder deze bak eenmalig een lege aanlegt in het ' +
  'geheugen; de route bewaart hem niet en een herhaling vindt hem en doet niets.';

/* De proef meldt zelf drie tikkers die tijdens een ronde nog lopen (ledenSites,
   veilig, rtgai). Valt er een in de meting van een route, dan staat hij in de
   regel van die route en hoort de bewijszin dat te zeggen. In deze ronde is dat
   een keer gebeurd. */
const TIKKER = {
  gemeten: BEWIJS.gemeten + '. In oproep b van deze route staat `rtgai`: dat is de AI-budgettikker die de ' +
    'proef zelf als nog tikkend meldt, niet deze route',
  op: BEWIJS.op
};

const leest = (route, mutatieId, nagekeken, bewijs) => [route, {
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'idempotent' },
  toegang: auth,
  stand: 'NOT_APPLICABLE',
  bewijs: bewijs || BEWIJS,
  nagekeken: 'Claude, 2026-12-17: ' + nagekeken + ' Geen save(), geen bestand, geen mail en geen externe aanroep.' + BAK,
  afgetekend: AFGETEKEND
}];

const CONTRACTEN = Object.fromEntries([
  leest('POST /api/site/haal', 'site.haal',
    'routes/webmaker.js roept alleen webmaker.haal() aan, een zoekactie in ledenSites.lijst op id en ' +
    'eigenaar, en legt de afgeleide vlag `wacht` op een kopie van het gevonden ontwerp.'),
  leest('POST /api/supplier/site/haal', 'supplier.site.haal',
    'routes/zaakweb.js roept alleen webmaker.haal() aan met de sleutel van de zaak, en legt de afgeleide ' +
    'vlag `wacht` op een kopie van het gevonden ontwerp.'),
  leest('POST /api/site/cijfers', 'site.cijfers',
    'routes/webmeting.js roept webmaker.cijfers() aan: eerst haal(), daarna de lezer in ' +
    'kern/webmaker-meting.js, die geen rij meer aanlegt (test/webmaker-meting.test.js).'),
  leest('POST /api/supplier/site/cijfers', 'supplier.site.cijfers',
    'routes/webmeting.js roept webmaker.cijfers() aan met de sleutel van de zaak: eerst haal(), daarna de ' +
    'lezer in kern/webmaker-meting.js, die geen rij meer aanlegt (test/webmaker-meting.test.js).'),
  leest('POST /api/site/versies', 'site.versies',
    'routes/webmaker.js roept webmaker.versies() aan: eerst haal(), daarna lijst() in ' +
    'kern/webmaker-versies.js, die per bewaarde stand alleen op, reden en blokken teruggeeft.' + POT, TIKKER),
  leest('POST /api/supplier/site/versies', 'supplier.site.versies',
    'routes/zaakweb.js roept webmaker.versies() aan met de sleutel van de zaak: eerst haal(), daarna ' +
    'lijst() in kern/webmaker-versies.js, die per bewaarde stand alleen op, reden en blokken teruggeeft.' + POT),
  leest('POST /api/site/spoor', 'site.spoor',
    'routes/webmaker.js roept webmaker.spoorVan() aan: eerst haal(), daarna lees() in ' +
    'kern/webmaker-spoor.js, die een kopie van de regels teruggeeft.' + POT),
  leest('POST /api/supplier/site/spoor', 'supplier.site.spoor',
    'routes/zaakweb.js laat alleen de leiding door (managerOnly) en roept dan webmaker.spoorVan() aan: ' +
    'eerst haal(), daarna lees() in kern/webmaker-spoor.js, die een kopie van de regels teruggeeft.' + POT)
]);

module.exports = { CONTRACTEN };
