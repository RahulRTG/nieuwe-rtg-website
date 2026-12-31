/* ============================================================================
   WAT VOOR SOORT DEUR IS DIT? -- DE BEWAKERSKAART

   De vier bewijsproeven (rol, invoer, idempotentie, staat) kruisen ROLLEN: ze
   kloppen bij een route aan met het token van een andere rol en eisen dat hij
   dicht blijft. Daarvoor moeten ze weten welke rol bij een route hoort, en dat
   leidden ze af uit de namen van de bewakerslagen.

   Dat werkte voor drie namen (auth, supplierAuth, officeAuth). De 937 routes
   zonder rol vielen daardoor in twee bakken: 578 met aantoonbaar GEEN
   bewakerslaag, en 359 onder een reden die het verkeerde beloofde -- "bewaker
   zonder bekende rol". Die zin leest als "er ontbreekt een token", en dat is bij
   geen van de vijf groepen eronder de juiste diagnose. 138 ervan waren al die
   tijd gewoon te kruisen en werden alleen niet herkend; bij de overige 221 is
   rollen kruisen de VERKEERDE VRAAG, en ze alsnog kruisen zou groen opleveren dat
   niets bewijst -- dezelfde fout die de AUTH-as al een keer 294 cellen dekking
   kostte (zie NORM.json).

   Zo vallen die 359 uiteen (gemeten, niet geschat):
     138  eigenrol         -- kruisbaar, en nu ook gekruist
     106  objectpoort      -- vraagt een IDOR-proef, niet deze
      63  lichaamssleutel  -- de sleutel zit in het lichaam; kruisen meet niets
      51  geenBewaker      -- helemaal geen deur, alleen een rem of cache
       2  omgeving         -- de opstelling beslist, niet de bezoeker

   Die getallen gaan over ALLE 4191 routes die de router kent. De vier proeven
   kijken naar een smallere populatie (niet-GET onder /api/, 4115 routes) en
   komen daarom op andere getallen uit: 861 zonder rol, waarvan 523 zonder
   bewakerslaag en 338 in deze vijf groepen -- 123 eigenrol, en verder dezelfde
   106 / 63 / 45 / 1. Wie een register naleest moet weten welke van de twee hij
   voor zich heeft; ze zijn allebei goed en ze zijn niet hetzelfde.

   DE ZEVEN SOORTEN, en waarom het er zeven zijn en niet een:

     rol             establishes een van de drie gemodelleerde rollen.
                     auth / supplierAuth / officeAuth. Hier werkt kruisen.

     eigenrol        establishes een identiteit MET een rol die buiten het
                     drietal valt, via een token in de kop of de sessie.
                     boardroomAuth, techAuth, baasAuth, scimAuth. Juist hier
                     werkt kruisen HET BEST: alle drie de bestaande tokens zijn
                     dan een verkeerde rol, dus er valt drie keer iets te meten
                     in plaats van twee keer. Ze stonden alleen niet op de kaart.

     verfijner       versmalt binnen een al vastgestelde rol en staat NOOIT
                     alleen. rijk, poort, geenGast, pro, gem, balieAuth,
                     kansPoort, eigenaarAlleen, alleenBaas. Voor de rolvraag
                     doen ze niet mee; de bewaker voor hen bepaalt de rol.

     lichaamssleutel de sleutel is een VELD IN HET VERZOEK, geen token in de kop.
                     gastAuth leest req.body.sleutel, gezinsPoort en rtfPoort
                     lezen req.body.code + req.body.token, arrivalPassAuth leest
                     req.body.pass. Een member-, supplier- of officetoken in de
                     kop is voor zo'n deur niet fout maar IRRELEVANT: hij kijkt
                     er niet naar. Alle drie krijgen dezelfde 401, en die 401
                     zegt niets over rolscheiding. Kruisen is hier zinloos, en
                     het resultaat als bewijs tellen is erger dan zinloos.

     objectpoort     kijkt of je eigenaar bent van het OBJECT dat in het lichaam
                     staat, en antwoordt 404 op een onbekend object VOORDAT hij
                     naar de identiteit kijkt. huisAuth en huisPoort doen eerst
                     werkplek.kent(req.body.bedrijf). Met een leeg of verzonnen
                     bedrijf is het antwoord altijd 404 en is de identiteit nooit
                     aan de beurt geweest. Meetbaar, maar alleen met een BESTAAND
                     object van iemand anders -- en dat is een andere proef (een
                     IDOR-proef), niet deze.

     geenBewaker     geen deur. `mw` is de snelheidsrem (server/rem.js) of de
                     cachelaag (server/lib/cache.js). Een route waarvan de enige
                     voorlaag `mw` heet, heeft GEEN autorisatielaag -- zijn
                     bewaking zit in de handler of nergens. Dat hoort bij de 578
                     routes zonder bewakerslaag te staan en niet bij "onbekende
                     rol", want het vraagt om een heel andere reparatie.

     omgeving        gaat open of dicht door de OPSTELLING en niet door wie er
                     klopt. meetpoort (server/meetpoort.js) eist RTG_METRICS_TOKEN
                     zodra dat gezet is, en laat anders het interne net door. Zie
                     het blok bij PUBLIEK in scripts/poortwacht.js.

   DE KAART IS UITPUTTEND, EN DAT IS HET PUNT. Elke bewakersnaam die de router
   kent staat hieronder. Komt er een nieuwe bij, dan valt hij door naar
   'onbekend' -- en test/bewakers.test.js zakt daarop. Zo dwingt een nieuwe deur
   een BESLISSING af over wat voor deur het is, in plaats van stil in een restpost
   te verdwijnen. Dat is de hele reden dat dit bestand er is.
   ========================================================================== */
'use strict';

/* naam -> [soort, rol, waarom]. `rol` alleen bij rol/eigenrol; bij de rest null.
   De rolnamen van eigenrol staan MET OPZET buiten het drietal member/supplier/
   office: zo herkent draaiRolproef() ze niet als "de juiste rol" en probeert hij
   ze alle drie. */
const KAART = new Map([
  // ---- rol: de drie gemodelleerde rollen ----
  ['auth', ['rol', 'member', 'een ingelogd lid']],
  ['eisAccount', ['rol', 'member', 'een ingelogd lid; andere naam voor dezelfde deur als auth']],
  ['lid', ['rol', 'member', 'een ingelogd lid; andere naam voor dezelfde deur als auth']],
  ['authEenmaal', ['rol', 'member',
    'gebruikt een reeds door de centrale identiteitslaag gezette ledensessie, en valt anders terug op auth']],
  ['supplierAuth', ['rol', 'supplier', 'een ingelogde leverancier']],
  ['officeAuth', ['rol', 'office', 'een ingelogd kantoormedewerker']],
  ['kantoorAuth', ['rol', 'office', 'een ingelogd kantoormedewerker; Nederlandse naam voor officeAuth']],
  ['adminOnly', ['rol', 'office', 'een kantoormedewerker met beheerrechten; smaller dan officeAuth, zelfde token']],

  /* Experience gebruikt na `auth` nog een contextpoort: een persoonlijke
     sessie mag door, of een medewerker met een actuele werkruimte. Deze laag
     stelt geen nieuwe identiteit vast; hij versmalt de reeds vastgestelde
     ledensessie op de gekozen context. */
  ['werkOfLid', ['verfijner', null,
    'versmalt auth tot een persoonlijke sessie of een medewerker met werkruimte; de identiteit komt uit auth']],

  // ---- eigenrol: identiteit met een rol buiten het drietal ----
  // Geen herbruikbare bearerrol: het bewijs zit in de HMAC-kop en is gebonden
  // aan de onbewerkte body, event-id en tijd. De eigen HTTP-proef tekent dit.
  ['storingenAuth', ['verzoeksignatuur', null, 'HMAC-kop over raw body, event-id en tijd; een bearer is hier geen geloofsbrief']],
  /* De buitenpoort voor machinepost (server/kern/mailpoort.js, eigenaarsbesluit
     19 oktober 2026, uitzondering 6): het gedeelde geheim van de eigen
     mailserver in de kop x-rtg-mailpoort. Geen lid en geen bearerrol, dus niet
     te kruisen; zonder ingericht geheim is hij voor iedereen dicht. */
  ['mailpoort', ['verzoeksignatuur', null, 'gedeeld geheim van de eigen mailserver in de kop x-rtg-mailpoort; een bearer is hier geen geloofsbrief']],
  ['boardroomAuth', ['eigenrol', 'boardroom',
    'draait eerst officeAuth en eist daarna boardroomtoegang; member en supplier stranden op de eerste, office op de tweede']],
  /* DE KLUISPOORT (server/kern/kantoor/kluispoort.js). Hij draait eerst
     officeAuth en eist daarna een IDENTITEIT: de gedeelde backoffice-code komt
     er niet door, een kantoorsessie op naam wel.

     Waarom een eigen rolnaam en niet 'office': met het office-token van de
     gedeelde code komt de proef hier nooit binnen, dus zou elke route erachter
     als "geweigerd" tellen -- en dat is geen meting van idempotentie maar van
     de deur. En niet 'boardroom': de kluis staat open voor elke kantoorsessie
     op naam, niet alleen voor de eigenaar. In de PROEFopstelling is de eigenaar
     toevallig het enige lid met zo'n sessie; in productie zijn dat er meer.

     Gevonden door de idemproef zelf, die hem meldde als "bewaker van onbekende
     soort" -- precies waar die melding voor is. */
  ['kluisAuth', ['eigenrol', 'kantoor-op-naam',
    'officeAuth plus identiteit: een kantoorsessie met een sleutel. De gedeelde backoffice-code komt er niet door']],
  /* Dezelfde poort als kluisAuth hierboven -- kern/kantoor/kluispoort.js maakt
     ze allebei -- en dus dezelfde soort. Hij hangt sinds TAKEN.md 4.73 op de
     uitgifteroutes van het kantoor, waar de ondertekenaar uit de SESSIE moet
     komen en niet uit het lichaam. */
  ['naamAuth', ['eigenrol', 'kantoor-op-naam',
    'dezelfde kluispoort als kluisAuth: een kantoorsessie op naam. De gedeelde backoffice-code komt er niet door']],
  /* DE BALIE IS GEEN VERFIJNER, en dat stond hier tot 13 september 2026 wel.

     Een verfijner versmalt BINNEN een al vastgestelde rol: `rijk` en `gem`
     laten een deel van de leveranciers door, `pro` een deel van de leden. Wie
     de rol heeft, heeft een kans. balieAuth doet iets anders: hij weigert de
     rol `office` IN ZIJN GEHEEL. Er bestaat geen backoffice-code die erdoor
     komt -- de balie vraagt een zetel op naam, en een gedeelde code wijst
     niemand aan (server/kern/ledenbalie-zetels.js zegt dat met zoveel woorden).
     Een laag die de hele rol onder zich wegslaat, STELT de rol vast; dat is per
     definitie geen verfijning.

     WAT DE VERKEERDE INDELING KOSTTE, en het is gemeten en niet geschat. De
     proeven leiden hun rol af uit deze kaart, dus 31 baliewegen werden met het
     gedeelde office-token aangeklopt. Antwoord: 403, elke keer. In FAALPROEF.json
     (stempel 10 september 2026) staan de zes muterende daarvan als `ongemeten`
     met de reden "de proef kreeg hem niet aan het werk (status 403)" -- de
     gevoeligste routes van dit huis (dossier, herstel, abo, zoek) onbeproefd,
     en in een uitslagbestand leest ongemeten als geslaagd.

     HET HUIS WIST HET AL, op een andere plek. scripts/kantoormacht.js zet
     balieAuth in EIST_MENS ("eist aantoonbaar een mens"), en test/kantoormacht.js
     houdt dat vast. Twee registers spraken elkaar dus tegen over dezelfde deur,
     en de goedkoopste van de twee bepaalde wat er beproefd kon worden.

     DE REGEL DIE ERUIT VOLGT en die de toets hieronder afdwingt: een verfijner
     boven een rol ZONDER identiteit is een indelingsfout. eigenaarAlleen en
     alleenBaas zijn ook verfijners en ook streng, maar zij hangen boven
     techAuth en boardroomAuth -- rollen die de identiteit al vaststellen, dus
     daar verandert de versmalling niets aan welke sleutel er nodig is. Boven
     officeAuth was balieAuth de enige, en dat is gemeten: van de 864
     office-routes draagt geen andere verfijner een officeAuth-familiedeur. */
  ['balieAuth', ['eigenrol', 'kantoor-op-naam',
    'officeAuth plus een zetel op naam: de gedeelde backoffice-code wordt in zijn geheel geweigerd, dus deze laag STELT de rol vast']],
  ['techAuth', ['eigenrol', 'techniek',
    'verifieert het token als ECHT account en toetst daarna magInzien(); een geldig lid krijgt 403 en een kritieke melding op het veiligheidsbord']],
  ['baasAuth', ['eigenrol', 'werkplekbaas',
    'alleen de eigenaar van de werkplek; leest de identiteit, niet het lichaam']],
  ['scimAuth', ['eigenrol', 'scim',
    'een eigen bearer-geheim voor de koppeling; geen van de drie gebruikerstokens past erop']],

  // ---- verfijner: versmalt binnen een al vastgestelde rol, nooit alleen ----
  ['rijk', ['verfijner', null, 'rijksdienst binnen supplierAuth']],
  ['poort', ['verfijner', null, 'marechaussee-dienst binnen supplierAuth']],
  ['eenAccount', ['verfijner', null, 'sluit een bezoeker zonder account uit binnen auth; een gratis account mag (de RTG Wallet, 19 oktober 2026)']],
  ['geenGast', ['verfijner', null, 'sluit meelezende gasten uit binnen auth']],
  ['pro', ['verfijner', null, 'zakelijke laag binnen auth']],
  ['gem', ['verfijner', null, 'gemeentedienst binnen supplierAuth']],
  ['kansPoort', ['verfijner', null, 'recht kansenbord.plaatsen binnen auth+pro']],
  ['eigenaarAlleen', ['verfijner', null, 'alleen de eigenaar, binnen techAuth']],
  ['alleenBaas', ['verfijner', null, 'alleen de baas, binnen boardroomAuth of werkmail']],
  ['eigenAccount', ['verfijner', null,
    'een eigen RTG-account binnen auth; een anonieme demo-gast heeft er geen']],
  ['nietBeschermd', ['verfijner', null,
    'sluit een beschermd kind uit binnen gezinsPoort; de kern weigert al, dit is het antwoord dat het scherm nodig heeft']],
  ['eigenSteunPoort', ['verfijner', null,
    'alleen het eigen, sterk aangemelde gezinsprofiel, binnen gezinsPoort (server/routes/welzijn.js)']],
  ['luchtzijdePoort', ['verfijner', null,
    'luchthaven of expliciet toegestane luchthavenzaak, binnen supplierAuth']],

  ['naamBijGeld', ['verfijner', null,
    'eist na officeAuth een kantoorsessie op naam zodra een Mall-bestelling wordt geweigerd, want dan gaat er geld terug (routes/office/mall.js)']],
  ['geldPasskey', ['verfijner', null,
    'passkeyceremonie van de tweede mens onder een geldhandeling, binnen kluisAuth (routes/kantoren/bank-passkey.js)']],
  // ---- lichaamssleutel: de sleutel staat in het verzoek, niet in de kop ----
  ['gastAuth', ['lichaamssleutel', null, 'herkent req.body.sleutel als tafelsessie']],
  ['gezinsPoort', ['lichaamssleutel', null, 'verifieerProfiel(req.body.code, req.body.token)']],
  ['gezinBeeldAuth', ['lichaamssleutel', null, 'verifieerProfiel(req.body.code, req.body.token); eigen foto’s per gezinsprofiel']],
  ['rtfPoort', ['lichaamssleutel', null, 'verifieerProfiel(req.body.code, req.body.token)']],
  ['arrivalPassAuth', ['lichaamssleutel', null, 'zoekt req.body.pass op als Arrival Pass']],

  // ---- objectpoort: eigenaarschap van een object uit het lichaam, 404 gaat voor ----
  ['huisAuth', ['objectpoort', null, 'werkplek.kent(req.body.bedrijf) geeft 404 voordat de identiteit aan de beurt is']],
  ['huisPoort', ['objectpoort', null, 'zelfde volgorde via huisDrive(): eerst werkplek.kent(), dan pas magIn()']],

  // ---- geenBewaker: helemaal geen deur ----
  ['mw', ['geenBewaker', null, 'de snelheidsrem (server/rem.js) of de cachelaag (server/lib/cache.js)']],
  /* `formulier` staat op /api/sso/saml/acs (main's SAML-federatiepoort) en leest
     het POST-lichaam als URL-geencodeerd formulier -- een SAML-provider stuurt
     zijn antwoord zo. Het is een LEZER en geen deur: wie erdoor komt is nog
     niemand. De echte weigering zit in de handtekeningcontrole erna. */
  ['formulier', ['geenBewaker', null, 'leest het formulierlichaam van een SAML-antwoord (server/routes/sso-saml.js)']],
  ['leesMelding', ['geenBewaker', null, 'begrensde raw-body lezer voor de storingenwebhook; storingenAuth controleert daarna de HMAC']],
  ['actueleOnboarding', ['geenBewaker', null,
    'ververst de gedeelde Foundation-stand en weigert bij opslaguitval met 503; stelt geen identiteit vast, rtfSociaal controleert daarna code en token in de handler']],

  ['gastInstap', ['geenBewaker', null,
    'laat een gast zonder account door en controleert alleen een MEEGESTUURDE inlog; de plek aan tafel (QR of aanschuifcode) wordt daarna bewezen']],
  ['prive', ['geenBewaker', null,
    'ververst de Foundation-stand voor RTG Steun en weigert bij opslaguitval met 503; stelt geen identiteit vast, gezinsPoort doet dat erna']],
  ['mutatieOntvangst', ['geenBewaker', null,
    'het ontvangstbewijs tegen dubbel verwerken bij toestemmingen (server/routes/consent.js); de identiteit komt uit auth ervoor']],

  // ---- omgeving: de opstelling beslist, niet de bezoeker ----
  ['rijkPoort', ['omgeving', null,
    'de overheidsloketten nemen alleen in de demostand iets aan (kern/loketaansluiting.js); auth ervoor stelt vast wie er klopt']],
  ['meetpoort', ['omgeving', null, 'RTG_METRICS_TOKEN en het interne net beslissen; zie scripts/poortwacht.js']]
]);

/* De soort van een enkele bewakersnaam. 'onbekend' is een echt antwoord en geen
   fout: het betekent dat er een deur in het huis staat die niemand heeft
   ingedeeld, en dat hoort te worden gemeld en geteld (LAT.md regel 3). */
function soortVan(naam) {
  const r = KAART.get(String(naam || ''));
  return r ? r[0] : 'onbekend';
}

function rolBij(naam) {
  const r = KAART.get(String(naam || ''));
  return r ? r[1] : null;
}

function waaromBij(naam) {
  const r = KAART.get(String(naam || ''));
  return r ? r[2] : '';
}

/* Alle namen van een soort -- voor de toetsen en voor de rapportage. */
function namenVan(soort) {
  return [...KAART].filter(([, v]) => v[0] === soort).map(([k]) => k).sort();
}

/* ---- HET OORDEEL OVER EEN ROUTE ----

   Geeft `{ rol, reden }`. Een rol betekent: deze route is met de andere twee (of
   drie) tokens te kruisen en het antwoord zegt iets. Geen rol betekent: niet
   kruisen, en de reden zegt waarom -- en die redenen vragen om VIJF verschillende
   reparaties, wat precies de informatie is die "bewaker zonder bekende rol"
   weggooide.

   De volgorde is niet willekeurig. rol gaat voor eigenrol (een route met
   officeAuth EN boardroomAuth is voor het kruisen een kantoorroute plus een
   extra slot -- het kantoortoken is dan de juiste rol en member/supplier zijn
   fout, en dat is de scherpere meting). Verfijners doen nooit mee. */
const { PUBLIEK } = require('./publiek');
/* Een route zonder middleware waarvan de HANDLER zelf oordeelt. Zie de kop van
   ./eigenpoort.js voor waarom dat een eigen lijst is en niet de openbaar-lijst. */
const { EIGEN_POORT } = require('./eigenpoort');

function beoordeel(route) {
  const r = route || {};
  if (!r.bewakersBekend) return { rol: null, reden: 'de router kon geen bewakers noemen' };

  const namen = Array.isArray(r.bewakers) ? r.bewakers : [];
  if (!namen.length) {
    /* GEEN BEWAKER IS NIET ALTIJD EEN GAT -- soms is het een BESLUIT.

       Een route die met een reden op de openbaar-lijst staat (scripts/lib/publiek.js)
       hoort zonder sleutel open te gaan. Zonder deze tak viel hij hier onder "geen
       bewakerslaag" en daarmee in de bak GEEN_PROEFSLEUTEL van de trechter: een
       instrumenttekort, terwijl er niets ontbreekt. Er valt hier juist WEL te
       meten, en op de enige juiste manier -- zonder token, want dat is precies
       wat een bezoeker meestuurt.

       De lijst komt uit lib/publiek.js en wordt hier niet nog een keer bedacht;
       twee lijsten van wat openbaar mag zijn lopen uiteen (LAT.md regel 4), en
       dat is met deze lijst al een keer gebeurd. */
    if (r.pad && PUBLIEK.has(r.pad)) return { rol: 'openbaar', reden: null };
    /* De poort staat in de handler: geen token mee, en dat is de bedoeling.
       Een inlogdeur die een sessie eist, laat niemand inloggen. */
    if (r.pad && EIGEN_POORT.has(r.pad)) return { rol: 'eigen-poort', reden: null };
    return { rol: null, reden: 'geen bewakerslaag (bewaking zit in de handler, bijv. een capability-token)' };
  }

  const soorten = namen.map(soortVan);

  const onbekend = namen.filter((n, i) => soorten[i] === 'onbekend');
  if (onbekend.length) {
    return { rol: null, reden: 'bewaker van onbekende soort: ' + onbekend.join('+') +
      ' -- deel hem in in scripts/lib/bewakers.js' };
  }

  /* DE SMALSTE DEUR WINT, en tot 13 september 2026 stond het hier andersom
     ("een echte rol wint van alles").

     Een eigenrol is per constructie SMALLER dan een rol: boardroomAuth draait
     eerst officeAuth en eist daarna meer, kluisAuth doet hetzelfde, balieAuth
     ook. Staan ze samen op een route, dan is de rol de VOORDEUR en de eigenrol
     de deur die er werkelijk over beslist. De brede van de twee kiezen betekent
     aankloppen met een sleutel waarvan vaststaat dat hij geweigerd wordt -- en
     een 403 die je zelf hebt uitgelokt is geen meting van de route maar van je
     eigen keuze.

     DE OMVANG IS GEMETEN EN KLEIN. Van de 5041 routes die de router kent,
     dragen er 31 zowel een rol als een eigenrol, en dat zijn alle 31 de
     baliewegen (officeAuth + balieAuth). Deze regel verandert dus precies die
     31 en geen enkele andere -- geen herverdeling van het huis, maar het
     dichtzetten van de enige plek waar hij afging.

     WAAROM HET GEEN VERLIES IS. Dat de rol ook nodig is, blijft waar: de
     eigenrol draait hem zelf. Wie met een member-token bij balieAuth aanklopt,
     strandt nog steeds op officeAuth. De kruisproef verliest dus niets. */
  for (let i = 0; i < namen.length; i++) if (soorten[i] === 'eigenrol') return { rol: rolBij(namen[i]), reden: null };
  for (let i = 0; i < namen.length; i++) if (soorten[i] === 'rol') return { rol: rolBij(namen[i]), reden: null };

  /* Geen enkele laag stelt een identiteit vast. Welke reden dat is, hangt af van
     wat er dan WEL staat -- en de zwaarste telt, want die bepaalt de reparatie. */
  const dragend = namen.filter((n, i) => soorten[i] !== 'verfijner');
  if (!dragend.length) {
    /* EN OOK HIER GELDT: OPENBAAR MET REDEN IS EEN BESLUIT.

       De openbaar-tak stond hierboven, op de tak ZONDER enige middleware. Maar
       een openbare route heeft juist vaak wel iets voor zich staan -- een rem,
       want open en scheppend hoort begrensd te zijn. `/api/arrival/interpret`,
       de twee betaal-webhooks, de hele lab2-bewonerkant en het rtfos-portaal
       kwamen daardoor hier terecht, onder "geen laag die een identiteit
       vaststelt". Dat is waar en het is niet de conclusie: er valt WEL te
       meten, zonder token, precies zoals een bezoeker het doet.

       Eenenveertig routes stonden zo als instrumenttekort geboekt terwijl er
       niets ontbrak. Dezelfde fout als hierboven, een tak dieper -- en die
       herhaling is het argument om de vraag "is dit met reden openbaar" niet
       aan de vorm van de bewakerslijst te hangen. */
    if (r.pad && PUBLIEK.has(r.pad)) return { rol: 'openbaar', reden: null };
    return { rol: null, reden: 'alleen verfijners (' + namen.join('+') +
      '), geen laag die een identiteit vaststelt' };
  }
  /* WELKE VAN DE DRAGENDE LAGEN BEPAALT DE REDEN: de MEEST ZEGGENDE, niet de
     eerste. Dit ging hier mis en het is precies de fout die dit bestand moet
     wegnemen. `mw+arrivalPassAuth` kwam eruit als "geenBewaker -- alleen een rem
     of cache", omdat mw vooraan staat. Die route heeft wel degelijk een deur (de
     Arrival Pass in het lichaam); alleen staat er een snelheidsrem voor. De
     zwakste bewering mag de sterkste niet overschrijven, want dan leest een route
     mét een slot als een route zonder. */
  const RANG = { verzoeksignatuur: 4, lichaamssleutel: 3, objectpoort: 2, omgeving: 1, geenBewaker: 0 };
  const zwaarste = dragend.slice().sort((a, b) =>
    (RANG[soortVan(b)] || 0) - (RANG[soortVan(a)] || 0))[0];
  const soort = soortVan(zwaarste);
  const uitleg = {
    verzoeksignatuur: 'de HMAC is aan lichaam, event-id en tijd gebonden; een bearer kruisen meet dit niet, de eigen HTTP-proef tekent het verzoek',
    lichaamssleutel: 'de sleutel staat in het lichaam en niet in de kop, dus rollen kruisen meet niets',
    objectpoort: 'eigenaarschap van een object uit het lichaam; zonder bestaand object van een ander is 404 het enige antwoord',
    geenBewaker: 'geen autorisatielaag -- alleen een rem of cache',
    omgeving: 'de opstelling beslist (configuratie), niet de bezoeker'
  }[soort] || 'niet te kruisen';
  /* OPENBAAR MET REDEN, EN ALLEEN WAAR ER GEEN DEUR IS.

     Deze tak hoort hier en niet hoger: `mw` is geen verfijner maar een
     `geenBewaker` -- een rem, geen autorisatielaag -- dus een openbare route
     met een rem ervoor kwam helemaal tot hier. Eenenveertig routes stonden zo
     als instrumenttekort geboekt (arrival, de twee betaal-webhooks, de hele
     lab2-bewonerkant, het rtfos-portaal) terwijl er niets ontbrak.

     EN ALLEEN BIJ `geenBewaker`. Staat er een lichaamssleutel, een objectpoort
     of een omgevingsbeslissing voor, dan is er wel degelijk een deur, en dan
     mag "hij staat op de openbaar-lijst" die deur niet wegschrijven. De zwakste
     bewering mag de sterkste niet overschrijven -- dezelfde regel als die van
     de rangorde hierboven, en om dezelfde reden. */
  if (soort === 'geenBewaker' && r.pad && PUBLIEK.has(r.pad)) return { rol: 'openbaar', reden: null };
  if (soort === 'geenBewaker' && r.pad && EIGEN_POORT.has(r.pad)) return { rol: 'eigen-poort', reden: null };
  /* DE OPSTELLING BESLIST, EN DAT IS EEN ROL EN GEEN GAT.

     `meetpoort` (server/meetpoort.js) laat binnen op ADRES: met
     RTG_METRICS_TOKEN gezet moet dat token mee, en zonder token gaat de deur
     alleen open vanaf een intern adres. De proeven kloppen aan vanaf 127.0.0.1
     en dat IS zo'n adres -- de weg die de opstelling bedoelt.

     Zolang dit `rol: null` gaf, stond /api/sonde/melding als instrumenttekort
     geboekt terwijl de proef er gewoon bij kan. Hij heet daarom `omgeving` en
     niet `openbaar`: van buiten geeft deze deur 404, en dat verschil hoort in
     het register te staan in plaats van gladgestreken te worden. */
  if (soort === 'omgeving') return { rol: 'omgeving', reden: null };

  return { rol: null, reden: soort + ': ' + dragend.join('+') + ' -- ' + uitleg };
}

module.exports = { KAART, soortVan, rolBij, waaromBij, namenVan, beoordeel };
