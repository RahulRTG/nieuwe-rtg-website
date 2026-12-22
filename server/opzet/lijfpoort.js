/* ============================================================================
   DE LIJFPOORT: WAT ER MET DE BODY VAN EEN VERZOEK GEBEURT.

   Het staartstuk van ./verzoekketen.js, en een eigen onderwerp: alles hier gaat
   over de INHOUD van een verzoek in plaats van over de herkomst ervan.

   De volgorde is de inhoud, en hij kan niet anders:

     1. de betaal-webhooks -- VOOR express.json(), want een handtekening wordt
        over de RAUWE body berekend. Staan ze erna, dan is de body al ontleed en
        klopt geen enkele handtekening meer.
     2. express.json() met een grens van 8 MB
     3. de dieptewacht -- tegen invoer die de stack laat overlopen
     4. het zaakdoos-journaal, alleen in lokale modus
   ========================================================================== */
'use strict';

const MAX_DIEPTE = 40;
/* Grenswacht tegen pathologisch diep geneste invoer. Een echte API-body is een
   handvol niveaus diep; een 20.000-diep geneste array is geen gebruiker maar
   een aanval: elke String()/Number()-coercie erop laat de stack overlopen
   (Array.toString -> join -> recursie). We keuren de diepte ITERATIEF (met een
   eigen stack, dus zelf niet te laten overlopen). */
function teDiep(wortel) {
  const stapel = [[wortel, 1]];
  while (stapel.length) {
    const [v, d] = stapel.pop();
    if (!v || typeof v !== 'object') continue;
    if (d > MAX_DIEPTE) return true;
    for (const k in v) if (Object.prototype.hasOwnProperty.call(v, k)) stapel.push([v[k], d + 1]);
  }
  return false;
}

module.exports = function lijfpoort(deps) {
  const { app, express, db, save, log, betaal, betaalWaarheid, muntbetaal, opslagKlaar,
    zaakdoos, muntenVan, settleFactuurVan, opdrachtenVan, sleutelVoor } = deps;

  // Eigen HMAC-webhook moet, net als betaalwebhooks, de onbewerkte bytes zien.
  require('./storingenwebhook')({ app, express, log });

  /* De twee betaal-webhooks staan in ./webhooks.js. Ze horen HIER en niet in de
     gewone routebedrading: een handtekening wordt over de RAUWE body berekend,
     dus ze moeten voor express.json() gemount zijn. Welke poortwachters ze wel
     en niet krijgen -- en waarom de hoofdzekering er bewust niet bij zit --
     staat in de kop van dat bestand. */
  require('./webhooks')({
    app, express, db, save, log, betaal, betaalWaarheid, muntbetaal,
    opslagKlaar: () => opslagKlaar(),
    // pas verderop in server.js gebouwd; zie de uitleg in webhooks.js
    muntenVan, settleFactuurVan, opdrachtenVan
  });

  app.use(express.json({ limit: '8mb' }));
  app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object' && teDiep(req.body))
      return res.status(400).json({ error: 'Ongeldige invoer: te diep genest.' });
    next();
  });

  /* Extern afrekenen tijdens een betaalstop: alleen contant, pin of rekening
     (./betaalstop.js). Hier, omdat pas na de body-parser de wijze te lezen is. */
  app.use(require('./betaalstop').externWijzePoort);

  app.use(require('../kern/zaakdoos/reisketen')(zaakdoos));

  /* Geld-dragende codes zonder bewezen atomaire lifecycle blijven in productie
     dicht. Dit staat na de begrensde body-parser (de algemene POS-route wordt
     alleen voor cadeaukaart/RTG Pay geraakt) en vóór idemopslag en handlers. */
  app.use(require('../middleware/money-credential-productiepoort')());

  /* Tijdelijke Travel-bewijzen waarvan bezit nog toegang geeft blijven net zo
     hard dicht totdat hun eigen lifecycle en atomaire claim bewezen zijn.
     Dit is geen groen vinkje: het credentialregister houdt ze als blocker. */
  app.use(require('../middleware/travel-bearer-productiepoort')());

  /* De WerkOS-grendel die hier stond is weg (27 september 2026): productie
     opent /api/bedrijf en /api/tenant alleen met het RTG-account en een verse
     stand (bedrijf/productie-identiteit.js), en elders zijn de sleutels
     hash-only sessies (bedrijf/sleutels.js). */

  /* De oude club-, partner- en organisatieportalen gebruiken nog codes zonder
     volledige levenscyclus. In productie gaan zij altijd dicht, ook wanneer
     Foundation juridisch is vrijgegeven. Deze poort staat vóór idemopslag en
     domeinhandlers, zodat een code nooit een achterliggende mutatie bereikt. */
  app.use(require('../middleware/legacy-codeportaal-productiepoort')());

  /* De korte hospitality-simulatiecode koppelt twee vertrouwenscontexten en
     heeft nog geen productiegeschikte levenscyclus. De simulatie blijft voor
     test en training bestaan, maar alle issuers en consumers van deze brug
     zijn in productie vroeg en centraal gesloten. */
  app.use(require('../middleware/simulatiebrug-productiepoort')());

  /* De Foundation-productiepoort staat direct na de begrensde body-ontleding
     en voor iedere domeinhandler, idemopslag en handelingsregistratie. Alleen
     hier ziet hij zowel de vroeg gemounte /api/foundation-router als de later
     gemounte /api/rtf- en /api/lab2-routes; twee poorten zouden onvermijdelijk
     uiteenlopen. Een paar gedeelde mutatieroutes mogen alleen hun beperkende
     richting uitvoeren (bijvoorbeeld toestemming intrekken); daarvoor is de
     begrensde body nodig, vandaar deze plek en niet vóór express.json(). */
  app.use(require('../middleware/foundation-productiepoort')());
  app.use(require('../middleware/werkos-productiepoort')());
  // een gezinstoken zonder eigenaar-account: 401 (foundation/accountplicht.js)
  app.use((req, res, next) => require('../foundation').gezinAccountPoort(req, res, next));

  /* 3b. De idem-poort: een verzoek met een `Idempotency-Key` header krijgt bij
     een herhaling het bewaarde antwoord in plaats van het werk nog een keer.

     Hij staat HIER en niet in de routebedrading: hij heeft de ontlede body nodig
     (voor de afdruk waarmee hij een herhaling van een ANDER verzoek onderscheidt)
     en hij moet vóór elke route komen. Zonder die header doet hij niets, dus
     geen bestaande client verandert van gedrag.

     Let op wat hij NIET doet: `idem` in de body blijft van de applicatie, want
     routes als /api/pakket/koop gebruiken dat veld zelf. De regels en de
     verhouding tot de duurzame geldlaag staan in ../lib/idem-poort.js. */
  app.use(require('../lib/idem-poort')());

  /* 3c. Het handelingsspoor: elke GESLAAGDE schrijfactie laat een geketende
     regel na -- wie, wanneer, welk pad, en een afdruk van de body onder een
     doelsleutel (`sleutelVoor`), behalve op een inlog of ander geheim pad. Nooit
     de body zelf; waarom dat de dragende keuze is, staat in ../lib/handelingsspoor.js.

     Hij staat NA de idem-poort, zodat een herhaling die daar wordt beantwoord
     niet nog een keer in het spoor belandt: dat was immers geen tweede
     handeling.

     HIJ HANGT AAN 'finish' EN NIET AAN res.json, en hier stond het omgekeerde.
     Dat was ooit waar en is het al een tijd niet meer: middleware/compressie.js
     stuurt elk antwoord boven ongeveer een kilobyte met res.send, volledig
     langs res.json heen, en juist de zwaarste handelingen hebben de grootste
     antwoorden. De module is daarop omgebouwd (zie de kop van
     ../lib/handelingsspoor.js, en scripts/handelingproef-route.js die het gat
     vond); deze toelichting bleef staan en zei sindsdien het tegenovergestelde
     van wat de code doet. In een huis waar de commentaren de documentatie zijn,
     is dat geen slordigheid maar verkeerde informatie.

     Wat wel klopt aan de oude reden: `wie` kan pas worden bepaald nadat de
     auth-poortwachter req.session heeft gezet. Op 'finish' is dat altijd zo. */
  /* A-P1-05: kritieke handelingen krijgen EERST een duurzame regel; lukt dat niet,
     dan gaat de handeling niet door (opzet/kritiekspoor.js). De auth-poorten roepen hem aan
     (`kritiekspoor.poort`), want pas daar staat de actor vast. */
  const spoor = require('../lib/handelingsspoor')({ db, save, sleutel: sleutelVoor });
  const dbKern = require('../db');
  require('./kritiekspoor').haak({ handelingsspoor: spoor,
    vastleggen: require('../lib/duurzaam')({ bijeen: dbKern.bijeen, save: save.bind(null, ['handelingLog']), inBundel: dbKern.inBundel, bron: 'handelingsspoor' }) });
  /* Een vroege PostgreSQL-commit (collectietransactie, economische boeking)
     neemt het spoor van het verzoek mee in zijn eigen transactie, plus een
     regel `vastgelegd` die deze bouwer maakt (db/verzoekspoor.js, audit P0-1). */
  require('../db/verzoekspoor').haakRegel(spoor.regelVoorVroegeCommit);
  app.use(spoor.middleware);

  /* Zaakdoos, lokale modus: elke geslaagde zaak-schrijfactie komt in het
     journaal, zodat hij na herstel van de lijn wordt nagespeeld naar de cloud.
     Inloggen en de livestream horen bij de doos zelf en spelen we niet na.

     WELK PAD MEEGAAT BESLIST journaalPadOk, EN NIET DEZE REGEL (N27). Hier stond
     een eigen, letterlijke lijst naast die in kern/zaakdoos, en allebei misten
     /api/supplier/login/ (met slash) en /api/supplier/mijn/login. Nu een plek:
     kern/zaakdoos/journaal.js, die de inlogroutes leest zoals de router. */
  if (zaakdoos.actief) {
    app.use((req, res, next) => {
      if (zaakdoos.modusVan() !== 'lokaal' || req.method !== 'POST') return next();
      if (!zaakdoos.journaalPadOk(req.path)) return next();
      const echteJson = res.json.bind(res);
      res.json = (d) => { if (res.statusCode < 300) zaakdoos.schrijfJournaal(req.path, req.body, d); return echteJson(d); };
      next();
    });
  }

};
module.exports.teDiep = teDiep;
module.exports.MAX_DIEPTE = MAX_DIEPTE;
