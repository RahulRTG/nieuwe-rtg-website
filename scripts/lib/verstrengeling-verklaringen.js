/* Verklaarde randen: { van, naar, soort, reden } tussen knopen laag:domein.
   Automatisch afleidbare randen staan in scripts/verstrengeling.js. Hier staat
   waarom de overige relaties bestaan. Een reden onderbouwt het ontwerp;
   alleen een melding onderdrukken is onvoldoende. LEGACY betekent: bekend,
   fout en nog niet opgelost. Noem zo'n relatie geen DOMEINRELATIE. */
module.exports = [
  { van: 'domein:naamlaag', naar: 'domein:naamdeling', soort: 'DOMEINRELATIE',
    reden: 'De bestaande naamlaag bezit de E2E naamaflevering via haar deelmodule naamdeling; die bewaakt contact, toestel, toestemming en ciphertext onder dezelfde collectietransactie. Geen tweede identiteitslaag.' },
  { van: 'ingang:stuur', naar: 'ingang:edge-plan', soort: 'ORKESTRATIE',
    reden: 'De bestaande stuurrouter monteert de begrensde planroute met dezelfde geverifieerde ledenidentiteit en isolatiecontext. Edge-plan controleert capabilities via de bestaande stuurkaart en Rust-motor; plannen voert geen domeinmutatie uit.' },
  { van: 'ingang:stuur', naar: 'ingang:edge-eap', soort: 'ORKESTRATIE',
    reden: 'De stuurrouter monteert EAP voorbereiden, akkoord, status, intrekken en reconciliatie binnen dezelfde ledenauthenticatie. De EAP-eigenaar bindt identiteit, invoer en toestemming; de stuurrouter krijgt geen zelfstandig effect- of herstelgezag.' },
  { van: 'domein:podium', naar: 'domein:kanaalbesluit', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Podium en Theater keuren een aangemeld kanaal met dezelfde pure regel (kanaalbesluit.js): een besluit, een reden die de maker leest, en opnieuw aanmelden na een weigering. De regel krijgt het kanaal aangereikt en kent geen opslag; kanaal, zone en bericht blijven bij Podium.' },
  { van: 'domein:theater', naar: 'domein:kanaalbesluit', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Theater gebruikt voor zijn kanalen dezelfde pure besluitregel als Podium (kanaalbesluit.js), zodat weigeren met reden en opnieuw aanmelden op twee plekken hetzelfde betekenen. De regel kent geen opslag en geen gezag; wie mag beslissen blijft bij de route van het kantoor.' },
  { van: 'domein:handelsketen', naar: 'domein:commerce', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'De keuring van een groothandelslevering crediteert afgekeurde goederen met dezelfde functie als een retour (commerce/retourcredit.js), een creditnota per kenmerk. Die functie krijgt facturatie en klok aangereikt en bewaart zelf niets; een tweede versie zou dezelfde factuur twee keer kunnen crediteren.' },
  { van: 'domein:vergeten', naar: 'domein:aankoop', soort: 'BELEID',
    reden: 'bij een verwijdering geeft kern/vergeten/positie.js de wisregel van een zakelijke aankoop (aankoop/vergeet.js) mee aan de horecarekening; wie het was en waarvoor gaat weg, wat het bedrijf kocht blijft zijn administratie' },
  { van: 'domein:rechterhand', naar: 'domein:fluister', soort: 'DOMEINRELATIE',
    reden: 'Reisboek bewaart een expliciet gekozen Rahul-reisconcept via de pure voorBewaren-lezer van fluister/reis/reisconcept.js. Die toetst eigenaar, termijn, versie en toegestane velden op de meegegeven collectie onder dezelfde opslaggrendel; Reisboek bezit reis en ontvangst. Geen tweede conceptvalidator of boekingsbevoegdheid.' },
  { van: 'domein:reisbureau-aanvraag', naar: 'domein:rechterhand', soort: 'DOMEINRELATIE',
    reden: 'De aanvraag laat rechterhand/reisboek-aanvraagbron.js de eigen voorbereiding toetsen op sessie, actuele pas en eigendom binnen dezelfde collectiegrendel. Alleen soort en reis-id gaan mee; documenten en notities blijven bij Reisboek. Aanbod, aanvraag en ontvangst blijven bij Reisbureau.' },
  { van: 'domein:verblijf', naar: 'domein:kassa', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'De check-in zet het logies als kamerbon op de kassalijst met dezelfde pure regel als de kassa (kassa/bonlade.js): een open kamerbon valt nooit weg, alleen afgeronde bonnen. De bonlade leest en schrijft daarbij zelf niets; de kassalijst en de bon blijven van de zaak.' },
  { van: 'domein:consent-lezers', naar: 'domein:care', soort: 'DOMEINRELATIE',
    reden: 'Het toestemmingsoverzicht van het lid toont zorgdelingen via de projectie die Zorg zelf bezit (care/consentprojectie.js). Die zet alleen het al opgehaalde zorgoverzicht om in overzichtsregels; zij opent geen kluis of opslag, en delen en intrekken blijven bij Zorg' },
  { van: 'domein:experience', naar: 'domein:webplatform-recepten', soort: 'DOMEINRELATIE',
    reden: 'World Network leest de versiegebonden vakmanreceptbeschrijving uit het webplatform, dezelfde bron die de zaakmaker gebruikt. Het netwerk kopieert geen receptadministratie en krijgt geen publicatie-, aanvraag-, offerte- of boekingsbevoegdheid; die blijven bij hun bestaande domeinpoorten.' },
  { van: 'domein:reispolis', naar: 'domein:reisoverzicht', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Reispolis gebruikt de pure reisnummerVan-projectie van de bestaande vluchtorder, zodat lid en verzekeraar hetzelfde reisnummer zien. De import opent geen reisgegevens en geeft geen bevoegdheid; eigendom, expliciete toestemming en minimale verzekeraarsprojectie blijven bij reispolis.' },
  { van: 'domein:onderneming', naar: 'domein:facturatie', soort: 'DOMEINRELATIE',
    reden: 'Debiteuren en crediteuren lezen het canonieke openstaande, betwiste en verwachte saldo uit facturatie/afwikkeling. Facturatie blijft eigenaar van ontvangsten en tegenboekingen; Onderneming gebruikt die uitkomst voor ouderdom en kas, zonder een tweede saldoformule of schrijfbevoegdheid. Grootboek-bronnen leest voor historische projecties saldoOpDatum en registratiedag van dezelfde eigenaar; het grootboek boekt geen betaling.' },
  { van: 'domein:appstore', naar: 'domein:uploadquarantaine', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'De appfoto-upload gebruikt de bestaande pure decodeerfunctie voor dezelfde strikte data-URL en bytegrens als de quarantaine. De scanner blijft via de bestaande antiviruspoort aangesloten; app-eigendom en bevestigde mediaontvangsten blijven bij App Store.' },
  { van: 'ingang:member', naar: 'ingang:creator', soort: 'ORKESTRATIE',
    reden: 'De ledenrouter monteert de private makerswerkruimte met de bestaande ledenauthenticatie en accountopslag; creator bewaakt de eigen accountidentiteit. Er wordt geen leverancierscontext of publicatiegezag doorgegeven.' },
  { van: 'domein:boardingpass-lezer', naar: 'domein:invoer-veld', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'de vaste boardingpassparser gebruikt dezelfde veldvorm met bron en zekerheid als vrije tekst; de veldconstructor leest geen data en geeft geen bevoegdheden' },
  { van: 'domein:invoer-lezer', naar: 'domein:boardingpass-lezer', soort: 'DOMEINRELATIE',
    reden: 'de invoerlezer kiest tussen tekst en de gespecialiseerde boardingpassparser; de parser herkent vaste barcodeposities en schrijft geen reis of identiteit' },
  { van: 'motor:bewaarveger', naar: 'motor:verificatie-bewaartermijn', soort: 'DOMEINRELATIE',
    reden: 'de uurveger laat de KYC-bewaarregel haar eigen accountbesluit en commit uitvoeren; die regel kent geen locaties, SOS, RTMail of operationele database. Planning, herstelvolgorde en totaaltelling blijven bij de veger; exact fysiek wissen bij verificatie-wiswerk.' },
  { van: 'domein:aanmeldingen', naar: 'domein:onboarding', soort: 'DOMEINRELATIE',
    reden: 'de automatische abonnementsovereenkomst gebruikt de bestaande versiegebonden onboarding-ondertekening als ontvangstbewijs; onboarding beslist niet over prijs, betaling, rechten of contractstand' },
  { van: 'domein:salon', naar: 'domein:media-invoer', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'De Salon importeert aangeleverde RTG-tijdregelbestanden (JSON versie 1) via de gedeelde pure media-invoerparser; uploadbezit, bewaartermijn en ondertitelversie blijven bij de Salon. Dit voorkomt een tweede parser en geeft geen toegang tot bestanden of modellen.' },
  { van: 'domein:personalos', naar: 'domein:toegankelijk', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'PersonalOS projecteert het bestaande toegankelijkheidsprofiel in de persoonlijke compositie; kern/toegankelijk blijft eigenaar en PersonalOS maakt geen tweede profiel of bevoegdheid' },
  /* HET REISAANBOD EN HET REISBUREAU DELEN EEN DEUR. kern/reisaanbod.js schrijft
     het aanbod en telt de open aanvragen erbij, kern/reisbureau.js schrijft de
     aanvragen en leest het aanbod: een domein (RTG Reizen) met twee collecties,
     en dus een opslagcontract (kern/reisbureau-opslag.js) in plaats van twee
     bestanden die elk zelf in db.data keken (de dbDeuren-ronde). */
  { van: 'domein:reisaanbod', naar: 'domein:reisbureau-opslag', soort: 'DOMEINRELATIE',
    reden: 'het reisaanbod gebruikt de ene opslagdeur van RTG Reizen voor partnerTrips (schrijven) en reisAanvragen (lezen); de deur kent geen prijs- of besluitlogica' },
  { van: 'domein:experience', naar: 'domein:living-world', soort: 'ORKESTRATIE',
    reden: 'De Experience Broker registreert de actiewoordenlijst en voert bevestigde intents uit via de Living World-adapter. Het brondomein blijft eigenaar van bevoegdheid, revisie, levensloop en duurzame ontvangstbewijzen; de Broker kopieert geen domeinwaarheid.' },
  /* DE BOARDROOM ZOEKT HET OP. kern/afdelingen/kameradvies.js laat de
     boardroom-Rahul RTG's eigen registers lezen via kern/registerblik/ in plaats
     van het uit zijn hoofd te moeten weten. De rand loopt een kant op: de
     registerblik kent de afdelingen niet, en leest alleen registers bij naam. */
  /* HET VERBOND DEELT DE AFSPRAAKVELDEN VAN DE PARTNERSTICHTING. kern/verbond/
     legt dezelfde vijf vragen vast (geld, vrijwilligers, persoonsgegevens,
     aansprakelijk, rapportage) als kern/rtfos/partners.js, met een andere
     woordenlijst. Een tweede lijst zou de eerste plek zijn waar ze uit elkaar
     lopen (GEMEENSCHAP-FASE0.md par. 4.2: hergebruik, geen kopie). De rand
     leest alleen twee pure exports; het verbond kent geen partner en de
     partner kent geen verbond. */
  { van: 'domein:verbond', naar: 'domein:rtfos', soort: 'DOMEINRELATIE',
    reden: 'het verbond gebruikt AFSPRAAKVELDEN en de pure toetsAfspraken() van rtfos/partners.js, zodat de vijf afspraakvragen op een plek staan; geen opslag en geen partner wordt aangeraakt' },
  /* DE GEZINSDEUR VAN HET GENOOTSCHAP LEENT DE POORT, NIET DE ROUTES.
     routes/member/genootschap-gezin.js (B1, GEMEENSCHAP-FASE0.md par. 4.1) hangt
     achter gezinsPoort uit routes/connect-gezinsdeur.js: rtf.verifieerProfiel en
     gasten eruit. Een eigen kopie zou een tweede definitie van wie een
     gezinslid is worden, onder dezelfde naam die kern/handlerpoorten/buiten.js
     en scripts/lib/bewakers.js verklaren (LAT.md regel 4). */
  { van: 'ingang:member', naar: 'ingang:connect-gezinsdeur', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'de gezinsdeur van het genootschap gebruikt dezelfde gezinsPoort (verifieerProfiel, gasten eruit) als Foundation Connect; een kopie zou een tweede definitie van een gezinslid onder een verklaarde poortnaam zijn' },
  { van: 'domein:afdelingen', naar: 'domein:registerblik', soort: 'DOMEINRELATIE',
    reden: 'het boardroomadvies vraagt de registerblik wat de registers over productie, bewijs en routes zeggen; de registerblik leest alleen, en kent de afdelingen niet' },
  { van: 'ingang:spellen', naar: 'ingang:spelprojectie', soort: 'ORKESTRATIE',
    reden: 'De spelrouter registreert de bestaande tv-ingangen via een beperkt contract: alleen koppelen, schermstand en foutafhandeling. De schermmodule krijgt geen leden- of gezinsauthenticatie en geen spelmutaties; tokencontrole, no-store en rate limits blijven ongewijzigd.' },
  { van: 'ingang:ik', naar: 'ingang:presentatie-beelden', soort: 'ORKESTRATIE',
    reden: 'De ik-route registreert de persoonlijke presentatievoorkeuren als onderdeel van de eigen accountinstellingen; de beeldmodule bewaakt zelf lid- en gezinsprofielauthenticatie en eigendom van privébestanden.' },
  /* DE LEDENGIDS RAAKT DE AANWEZIGHEID AAN (besluit van de eigenaar, 25 september
     2026: retentie ook als aanwezigheid, een dag per lid). kern/gids.js dirTouch
     is het ene keelgat waar elk ledenverzoek langskomt; daar wordt ook de dag van
     het laatste bezoek aangeraakt, zodat "aanwezig" en "in de gids" niet op twee
     deuren iets anders betekenen. De gids leest niets terug: het is een melding,
     via een late binding (kern/aanwezigheid.js `raak`), omdat de gids eerder
     wordt gebouwd dan de module die de dag bewaart. */
  { van: 'domein:gids', naar: 'domein:aanwezigheid', soort: 'DOMEINRELATIE',
    reden: 'de ledengids meldt bij elk ledenverzoek de bezoekdag aan kern/aanwezigheid.js; hetzelfde keelgat, geen tweede definitie van aanwezig' },
  /* HET RECHT OP VERGETELHEID RAAKT DE PASGESCHIEDENIS. kern/vergeten.js is de
     ene plek die weet wat er bij een verwijdering met elke tak gebeurt; de
     pasovergangen verliezen daar hun codenaam (en blijven onder een willekeurig
     kenmerk staan). test/vergeten.test.js veegt de hele database na. */
  { van: 'domein:vergeten', naar: 'domein:pasgeschiedenis', soort: 'BELEID',
    reden: 'bij een verwijdering haalt kern/vergeten.js de codenaam van de pasovergangen; de regel woont in kern/pasgeschiedenis.js `vergeet`' },
  /* EN HET RAAKT WAT EEN ZAAK VAN IEMAND HEEFT. De aanmelding voor zaakpost en
     de voorstellen op de marketingbalie dragen de codenaam van een klant. Wat er
     weg moet weet de eigenaar (kern/marketing/aanmelding.js en balie-vergeten.js,
     elk met een `vergeet`); kern/vergeten/zaken.js roept ze alleen aan. */
  { van: 'domein:vergeten', naar: 'domein:marketing', soort: 'BELEID',
    reden: 'bij een verwijdering wist kern/vergeten/zaken.js de aanmeldingen voor zaakpost en haalt het de persoon van de marketingbalie; de regels wonen in kern/marketing' },
  /* EN AL HET ANDERE WAT HIJ ACHTERLIET. kern/vergeten/eigenladen.js vraagt per collectie het
     domein dat haar bezit om zijn eigen vergeetregel; wat er van een ander blijft staan weet
     alleen dat domein. De meeste lopen een kant op. Waar een domein terugwijst, is dat naar
     kern/vergeten/doorgang.js: de ene deur waarlangs een vergeetregel bij de opslag komt. */
  ...Object.entries({
    'agenda-vergeten': 'zijn agenda, zijn uitnodigingen en zijn plek in de afspraak van een ander',
    'assets': 'zijn plek op de wachtlijst van een ticket',
    'berichten': 'welke gesprekken hij vastzette, dempte of wegzette',
    'carriereledger': 'zijn loopbaan en de deelcode waarmee een ander die las',
    'clips': 'zijn clips, reacties en meldingen',
    'connect': 'zijn onderwerpen en zijn leerdossier in Foundation Connect',
    'connection-vergeten': 'zijn profielfoto\'s, blokkades en gesprekken, die Vonk en Rendez-vous delen',
    'doelen': 'zijn doelen',
    'drm': 'wat zijn toestellen meldden over beschermd afspelen',
    'gastzorg-vergeten': 'zijn gedeelde locatie, en welke zaak zijn zorgprofiel al zag',
    'gedachten': 'zijn gedachten',
    'gewoonten': 'zijn gewoonten',
    'invoer': 'wat er uit zijn paspoort en tickets werd gelezen',
    'kletspraat': 'het gesprek tussen twee Rahuls over zijn dag',
    'leren': 'zijn schrijfsels, zijn lijsten en zijn plek in een project',
    'levensband': 'zijn band met een partner, gezin of mentor, die voor de ander als beeindigd leest',
    'mailsleutel': 'de sleutels voor een mailprogramma op zijn postvak',
    'inhoudmelding': 'wat van hem is weggehaald, en zijn eigen meldingen over een ander',
    'mediaos': 'zijn publieke naam in Media OS en zijn eigen lijsten',
    'metier': 'zijn werkprofiel en wat hij over een ander schreef',
    'muziek-vergeten': 'zijn muziek, uitgaven en bestanden',
    'naamdeling': 'zijn verzonden en ontvangen naamafleveringen, inclusief toestemming en ciphertext',
    'neiging': 'wat RTG over zijn smaak bijhield',
    'notities-vergeten': 'zijn notities en zijn plek op een gedeelde lijst',
    'ov': 'zijn draaiboeken voor een reis met het openbaar vervoer',
    'podium': 'zijn kanaal, chat en meldingen op het podium',
    'pulse': 'zijn berichten in de feed van anderen',
    'rendezvous-vergeten': 'zijn profiel tussen de kandidaten',
    'residentie': 'zijn suite in De Residence',
    'rtgid-vergeten': 'waar hij met RTG iD inlogde en wie dat namens hem mocht',
    'theater': 'zijn kanaal, video\'s, reacties en meldingen',
    'tenant': 'zijn account en zijn toegang in de werkruimtes van Werk OS; het werk blijft van de organisatie',
    'thuis': 'zijn verblijven als gast en zijn huizen als verhuurder',
    'toestellen': 'zijn gekoppelde horloge of weegschaal, dat anders bleef doorschrijven',
    'vastgoed-vergeten': 'zijn biedingen en bezichtigingen, die een makelaar anders nog kon aannemen',
    'vonk': 'zijn profiel en zijn gesprekken in Vonk',
    'zakelijk-vergeten': 'zijn zakelijke profiel, zijn berichten en zijn oproepen op het kansenbord'
  }).map(([domein, wat]) => ({ van: 'domein:vergeten', naar: 'domein:' + domein, soort: 'BELEID',
    reden: 'bij een verwijdering laat kern/vergeten/eigenladen.js dit domein zelf wissen: ' + wat })),
  { van: 'domein:vergeten', naar: 'domein:retail', soort: 'BELEID',
    reden: 'bij een verwijdering wist kern/vergeten/zaakboeken.js zijn dossier bij een winkel via de regel in kern/retail/vergeten.js; een verkoop blijft als boekhouding van de winkel staan' },
  { van: 'domein:vergeten', naar: 'domein:rtmail-schrijf', soort: 'BELEID',
    reden: 'bij een verwijdering haalt kern/vergeten/zaakboeken.js zijn adres uit de mailconcepten van een zaak via de `vergeet` van kern/rtmail-schrijf.js, de eigenaar van die lade' },
  { van: 'domein:vergeten', naar: 'domein:rtmail-vergeten', soort: 'BELEID',
    reden: 'bij een verwijdering laat kern/vergeten/zaakboeken.js de post zelf opruimen: wat hij schreef gaat weg, de ander houdt zijn eigen tekst; de regel en de juridische bewaring wonen in kern/rtmail-vergeten.js' },
  /* EEN VAK DAT LEZEN EN SCHRIJVEN UIT ELKAAR HOUDT (22 december 2026). Kosten en economie
     bezitten elk een collectie met vakken en maakten zo'n vak aan bij het kijken; op een verse
     PostgreSQL werd een kijkbeurt dan een schrijfactie, en eindigde andermans verzoek in 500. */
  { van: 'domein:kosten', naar: 'domein:eigenvak', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'elk vak in db.data.kosten wordt gelezen en gemaakt met kern/eigenvak.js, zodat kijken nooit schrijft; de helper kent geen tarief, grens of periode' },
  { van: 'domein:economie', naar: 'domein:eigenvak', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'identiteiten en relaties zijn vakken in db.data.economie en gebruiken dezelfde kern/eigenvak.js als de kostenlaag; een tweede helper zou op een dag weer schrijven bij het kijken' },
  /* EEN HANDELING DIE METEEN VASTSTAAT. De PR-klok plaatst een post en zet de campagne op
     geplaatst in een keer; kern/eigenslot.js geeft daar precies twee bakken voor. */
  { van: 'domein:salon', naar: 'domein:eigenslot', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'kern/salon/gepland.js zet campagnes en posts samen vast via kern/eigenslot.js, met een vaste lijst bakken; de helper kent De Salon niet' },
  /* DE BALIE KEURT WAT DE WEBMAKER AANNEEMT. Een voorstel voor vindbaarheid moet passen in de
     velden van een site; de maat daarvan hoort bij de webmaker en staat daar een keer. */
  { van: 'domein:marketing', naar: 'domein:postdatum-lezer', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'marketing/woorden.js r.9: de lijst met maandnamen staat op een plek, zodat een dag in een bericht aan een klant dezelfde maanden kent als een datum in een poststuk. De lezer kijkt in geen opslag; marketing leest geen post via deze weg.' },
  { van: 'domein:marketing', naar: 'domein:webmaker-vindbaar', soort: 'DOMEINRELATIE',
    reden: 'kern/marketing/uitgangregels.js leest een vindbaarheidsvoorstel met de regels van kern/webmaker-vindbaar.js, zodat de balie niets goedkeurt wat de site daarna weigert' },
  /* EEN SCHRIJVER BUITEN DE REQUESTCOMMIT, gedeeld door de twee meetbronnen van
     25 september 2026. Beide schrijven vanuit gewone verzoeken in een gedeelde
     collectie en botsten in PostgreSQL met twee instanties (409 op registratie,
     5xx in de sloophamer). kern/eigentransactie.js legt de ene weg vast: via
     bewerkCollectie, als haak voor de commit, en een fout telt in plaats van het
     verzoek te laten vallen. Twee kopieen zouden twee faalgedragen worden. */
  /* HET STROOMTICKET (besluit van de eigenaar, 4 oktober 2026). De gezinsstroom
     (GS.) en de lesstroom (LESST.) hadden elk een eigen eenmalig ticket voor een
     EventSource; kern/stroomticket.js is nu de ene mechaniek (uitgifte via
     kern/bearercode.js, eenmalige claim in de collectietransactie, binding,
     plafond, hercontrole). Opslag, voorvoegsel en antwoorden blijven bij het
     domein. */
  { van: 'domein:foundation', naar: 'domein:stroomticket', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'gezinsstroom en lesstroom openen hun live-stroom met hetzelfde eenmalige, kortlevende ticket uit kern/stroomticket.js; twee kopieen zouden twee definities van eenmalig worden' },
  /* DE SESSIESTROOM (6 oktober 2026). Lid, zaak, kantoor, theater en het
     schoolbelkanaal openden hun EventSource met de volledige sessie in het
     adres. kern/sessiestroom.js ruilt die sessie (in de kop) voor een ticket uit
     dezelfde mechaniek als de gezins- en lesstroom; het voegt alleen de
     verzegelde sessie en de hercontrole per soort toe. */
  { van: 'domein:sessiestroom', naar: 'domein:stroomticket', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'de sessiestroomtickets zijn exemplaren van kern/stroomticket.js (uitgifte, eenmalige claim, binding, plafond); een eigen kopie zou een tweede definitie van eenmalig worden' },
  { van: 'domein:school', naar: 'domein:sessiestroom', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'het klas-belkanaal ruilt het gezins- of leraartoken voor hetzelfde sessiestroomticket als lid, zaak en kantoor, met klas en gezin als binding; de vragen wie er mag bellen blijven in server/school/bellen.js' },
  { van: 'domein:pasgeschiedenis', naar: 'domein:eigentransactie', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'de pasovergang schrijft via kern/eigentransactie.js in een eigen collectietransactie, zodat gelijktijdige registraties niet in de requestcommit botsen' },
  { van: 'domein:aanwezigheid', naar: 'domein:eigentransactie', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'de bezoekdag schrijft via kern/eigentransactie.js in een eigen collectietransactie, zodat eerste bezoeken van de dag niet in de requestcommit botsen' },
  /* DE ZWARE POORT LEEST DE LIJST ZWARE HANDELINGEN. kern/zwaarbewijs.js weigert
     een actienaam die kern/webauthn-acties.js niet kent bij de EERSTE aanroep:
     zonder die controle ging zo'n route op de terugval door zolang de eigenaar
     geen passkey had, en was hij daarna dicht (23 september 2026: drie routes). */
  { van: 'domein:zwaarbewijs', naar: 'domein:webauthn-acties', soort: 'BELEID',
    reden: 'de zware poort weigert een actienaam die niet in de gesloten lijst ZWARE_ACTIES staat, zodat een route met een onbekende naam meteen zakt in plaats van pas als de eigenaar een passkey heeft' },
  /* DE BESTANDENSPIEGEL IS EEN UITGANG (#582, OFFICE.md par. 4 grens 4). Een
     Office-document dat in de bestandenkluis gespiegeld wordt, draagt zijn
     classificatie mee, en die leest maar een plek: kern/office/uitgangspoort.js.
     Een eigen `classificatie === 'strikt'` in bestanden.js zou de vijfde kopie zijn
     waar die poort juist voor bestaat. */
  { van: 'domein:bestanden', naar: 'domein:office', soort: 'BELEID',
    reden: 'de spiegel van een Office-document naar de bestandenkluis vraagt zijn classificatie aan de uitgangspoort van kern/office, zodat die op een plek wordt gelezen; bestanden raakt geen Office-opslag aan' },
  { van: 'domein:bestanden', naar: 'domein:document-capability', soort: 'DOMEINRELATIE',
    reden: 'De persoonlijke bestandenkluis delegeert trash/restore aan haar eigen versiegebonden lifecyclecontract; UI, Edge Bar, API en bevestigde Rahul-aanvragen krijgen zo dezelfde eigenaarcontrole en transactie.' },
  /* DE KEURING ONDER DE VERTAALMOTOR. server/translate/ levert vertalingen en
     kern/taalkeuring.js beoordeelt of een modelantwoord er een mag heten. Dat
     is een rand tussen twee delen, en hij is er met opzet: de motor mag zijn
     eigen werk niet goedkeuren. Een gemeten proef met een nagebootst model liet
     zes faalvormen ongehinderd door de oude weg komen -- een antwoord in het
     Engels op een vraag om Japans, een weggevallen plaatshouder, een veranderd
     bedrag -- en sinds de vertaalkast landden die op schijf. De keuring staat
     daarom BUITEN de motor, zodat zij los te beproeven is en niet meebeweegt
     met wie haar aanroept. */
  { van: 'motor:translate', naar: 'domein:taalkeuring', soort: 'DOMEINRELATIE',
    reden: 'de motor keurt zijn eigen werk niet: translate/uitslag.js vraagt kern/taalkeuring.js of een modelantwoord een vertaling mag heten, en alleen een GOED gekeurde regel wordt permanent' },
  /* DE RAILS ONDER EEN MOTOR. server/ai.js kiest tussen vier modelaanbieders en
     server/betaal.js tussen betaalproviders. Dat is geen verstrengeling maar de
     enige plek waar zo'n keuze hoort: een adapter per rail, en een motor die
     hem uitkiest. MAGNAATLAB.md zegt het andersom voor de betaalkant -- een
     simulatie-adapter vervangt de RAIL, nooit de poort -- en dat kan alleen
     omdat de rails hier los naast elkaar liggen. */
  { van: 'motor:ai-providerketting', naar: 'motor:anthropic', soort: 'DOMEINRELATIE',
    reden: 'modelrail: server/ai.js r.13 kiest tussen vier aanbieders, elk een eigen dunne client' },
  { van: 'motor:ai-providerketting', naar: 'motor:openai', soort: 'DOMEINRELATIE',
    reden: 'modelrail: de providerketting bouwt de beschikbare adapters; uitvoering, budget en uitwijkbeleid blijven bij motor:ai' },
  { van: 'motor:ai-providerketting', naar: 'motor:gemini', soort: 'DOMEINRELATIE',
    reden: 'modelrail: de providerketting bouwt de beschikbare adapters; uitvoering, budget en uitwijkbeleid blijven bij motor:ai' },
  { van: 'motor:ai-providerketting', naar: 'motor:loes', soort: 'DOMEINRELATIE',
    reden: 'modelrail: de providerketting bouwt de beschikbare adapters; Loes is een OpenAI-compatibele externe rail, overgeslagen bij RTG_EXTERNE_AI_UIT=1' },
  { van: 'motor:ai', naar: 'motor:local-ai', soort: 'DOMEINRELATIE',
    reden: 'modelrail, en de enige die zonder externe verbinding werkt (RTG_EXTERNE_AI_UIT=1 laat deze over)' },
  { van: 'motor:betaal', naar: 'motor:stripe', soort: 'DOMEINRELATIE',
    reden: 'betaalrail: server/betaal.js r.36 laadt de client alleen met een sleutel, in een try -- geen sleutel is geen rail' },
  { van: 'motor:betaal', naar: 'motor:mollie', soort: 'DOMEINRELATIE',
    reden: 'betaalrail: zie motor:betaal -> motor:stripe' },

  /* DE MUTATIEPOORT. kern/mutatie.js is de plek waar een schrijfroute zijn
     herhaalgedrag verklaart (MUTATIECONTRACT.md). Elke schrijvende module hoort
     hem aan te roepen; dat is de bedoeling en niet een rand die weg moet. */
  { van: 'domein:appstore', naar: 'domein:mutatie', soort: 'BELEID',
    reden: 'kern/appstore/brug.js r.83 roept mutatie.poort() aan: het huis van de mutatiesemantiek (MUTATIECONTRACT.md)' },

  /* DE IDENTITEITSKLUIS EN ZIJN EIGEN OPSLAG. accounts/ draagt de echte namen;
     migraties en pgaccounts zijn zijn schema en zijn PostgreSQL-kant, geen
     vreemde domeinen. Ze heten alleen 'lek' omdat de kluis veel gebruikers
     heeft -- dat is precies wat je van een kluis verwacht. */
  { van: 'motor:accounts', naar: 'motor:migraties', soort: 'EIGEN_DATA',
    reden: 'accounts/index.js r.29: het schema van de identiteitskluis zelf' },
  { van: 'motor:accounts', naar: 'motor:pgaccounts', soort: 'EIGEN_DATA',
    reden: 'accounts/mirror.js r.93: de PostgreSQL-kant van diezelfde kluis' },

  /* ---- DE OPSLAG EN HAAR RAILS ---- */
  { van: 'motor:betaal', naar: 'motor:adyen', soort: 'DOMEINRELATIE',
    reden: 'betaalrail, zelfde vorm als stripe en mollie hierboven: een adapter per rail en een motor die kiest' },
  { van: 'motor:betaal-sandbox', naar: 'motor:iban', soort: 'DOMEINRELATIE',
    reden: 'de zandbak maakt geldige rekeningnummers aan; de IBAN-regels wonen op een plek en niet twee keer' },
  { van: 'motor:db', naar: 'motor:pg', soort: 'DOMEINRELATIE',
    reden: 'db/postgres.js r.132 maakt de eigen PostgreSQL-client (server/pg/) -- de opslag en haar protocol, geen twee domeinen' },
  { van: 'motor:pg', naar: 'motor:db', soort: 'DOMEINRELATIE',
    reden: 'de tegenrichting: pg/sync.js r.49 leest TX_SOORT uit het grootboek om te weten welke tabellen gedekt zijn. Wederkerig, en dat is hier de bedoeling: het protocol moet weten wat de opslag boekt' },
  { van: 'motor:db', naar: 'domein:werkvormen', soort: 'DOMEINRELATIE',
    reden: 'db/index.js r.27 haakt de werkvormen aan de database (haakAan): welke soorten zaak er bestaan is een eigenschap van de opslag zelf' },
  { van: 'motor:bus', naar: 'motor:redis', soort: 'DOMEINRELATIE',
    reden: 'de bus over meerdere servers; zonder redis is hij in-proces, en dat is dezelfde bus met een andere rail' },
  { van: 'motor:bus', naar: 'domein:envelop', soort: 'BELEID',
    reden: 'bus.js r.35: elk bericht krijgt de envelop van OS.md (id, tijd, actor, correlatie, oorzaak, classificatie). Een bus zonder envelop levert berichten zonder keten en zonder classificatie' },
  /* DE GOUDEN WEG DRAAGT DE ENVELOP ZELF. Tot deze rand ging de envelop van
     OS.md alleen over de BUS -- en dat was precies de bevinding van
     MACHINEDEKKING.json: 95 bestanden melden buiten de bus om, dus buiten de
     keten om. kern/kantoor/geldketen/ zet daarom per stap een envelop met
     dezelfde correlatie en de vorige stap als oorzaak, zodat de vraag "waardoor
     besta ik" over een geldhandeling te beantwoorden is zonder veertien logs
     naast elkaar te leggen. Dat is dezelfde soort rand als die van de bus
     hierboven en met dezelfde grond: BELEID, want de envelop bepaalt hier niets
     over het domein en alles over wat er van een handeling bewaard blijft. */
  { van: 'domein:kantoor', naar: 'domein:envelop', soort: 'BELEID',
    reden: 'kern/kantoor/geldketen/ hangt elke stap van een geldhandeling (klaarzetten, tekenen, uitvoeren) in een envelop met dezelfde correlatie en de vorige stap als oorzaak -- de causale keten van MACHINE.md par. 5a, die zonder deze rand alleen over de bus zou bestaan' },

  /* ---- DE BEWAARKETEN. Drie bestanden, een onderwerp: welke gegevens hoe lang
     blijven. Ze zijn geknipt op de omvangsgrens en niet op een naad. ---- */
  { van: 'motor:bewaarwacht', naar: 'motor:bewaartermijnen', soort: 'DOMEINRELATIE',
    reden: 'de wacht leest de termijnen; hetzelfde onderwerp (AVG-bewaartermijnen) over meerdere bestanden' },
  { van: 'motor:bewaartermijnen', naar: 'motor:bewaarbeleid-eigenregie', soort: 'DOMEINRELATIE',
    reden: 'r.44 leest EIGEN_REGIE: de termijnen die een lid zelf mag kiezen, naast het gewone beleid uit ./bewaarbeleid' },
  { van: 'motor:bewaartermijnen', naar: 'motor:bewaarjournaal', soort: 'DOMEINRELATIE',
    reden: 'de veeg laat de verlopen oudste staart van de levende auditjournalen (securityLog, handelingLog) snoeien via ./bewaarjournaal, dat die rewrite door de journaalpoort doet; hetzelfde onderwerp (AVG-bewaartermijnen) over twee bestanden, en het journaal kent de veeg niet' },

  /* ---- DOMEINEN DIE ELKAAR ECHT NODIG HEBBEN ---- */
  { van: 'domein:bedrijf', naar: 'domein:werkcommand', soort: 'DOMEINRELATIE',
    reden: 'bedrijf/geheugen.js r.44 gebruikt maakWerkRegister: het zakelijke geheugen leest wat er te doen staat, en dat register woont in werkcommand' },
  { van: 'domein:bedrijf', naar: 'domein:bankingos', soort: 'DOMEINRELATIE',
    reden: 'bedrijf/bankingos.js is de deur van de instelling: de overeenkomst en metingen wonen in haar werkruimte, het rekenwerk en de regels in kern/bankingos (BANKINGOS.md par. 5)' },
  { van: 'domein:bedrijf', naar: 'domein:zaakregie-context', soort: 'DOMEINRELATIE',
    reden: 'bedrijf/zaakregie.js projecteert een expliciet gekozen, reeds door WorkOS en het brondomein gebonden zaak via de read-only contextadapter; de adapter verleent geen recht en de bedrijfsroute herhaalt account-, lidmaatschaps-, tenant- en broneigendomcontrole' },
  { van: 'domein:foundation', naar: 'domein:school', soort: 'DOMEINRELATIE',
    reden: 'foundation/gasten/gezinsleven.js r.7 leest schoolPunten uit de schoolplanner: het gezinsleven van de RTFoundation gaat over kinderen die naar school gaan' },
  { van: 'domein:foundation', naar: 'domein:agenda-pro', soort: 'DOMEINRELATIE',
    reden: 'zelfde bestand: het gezinsleven zet afspraken in de agenda' },
  { van: 'domein:appstore', naar: 'domein:platformfout', soort: 'DOMEINRELATIE',
    reden: 'appstore/brug.js r.28: de gedeelde foutvorm van het platform, zodat een derdenapp dezelfde foutmelding krijgt als de rest van het huis' },
  { van: 'domein:bankregie', naar: 'domein:bevoegdheid', soort: 'BELEID',
    reden: 'bankregie/index.js r.22 leest de bevoegdheden (WALLET_SALDO, GELD_UITGEVEN): wat de bank mag is beleid en hoort niet in de bankcode zelf te staan (TOKEN.md)' },
  { van: 'domein:clips-studio', naar: 'domein:ondertitels', soort: 'DOMEINRELATIE',
    reden: 'clips-studio.js r.42 gebruikt schoonCues en CUES_MAX: ondertiteling is een eigen onderwerp (TOEGANKELIJK.md) en wordt door de studio gebruikt, niet nagebouwd' },
  { van: 'domein:mall', naar: 'domein:ervaring', soort: 'DOMEINRELATIE',
    reden: 'mall/aanbod.js r.52 leest ratingVanZaak: de waardering van een zaak hoort bij de ervaring en wordt in de mall alleen getoond' },
  { van: 'domein:stadsweefsel', naar: 'domein:navigatie', soort: 'DOMEINRELATIE',
    reden: 'stadsweefsel/geografie.js r.31 gebruikt REF en BOUNDS: waar Nederland ligt staat op een plek' },
  /* DE BEZORGING EN DE ONTVANGEROPLOSSING. kern/werk-bezorging.js weet WELKE
     berichten een sollicitant krijgt; kern/ontvanger.js weet LANGS WELKE WEG je
     een mens bereikt. Dat is met opzet uit elkaar gehaald: de tweede kent geen
     domein en is daarom herbruikbaar voor de volgende ontvangervorm. De eerste
     heeft de tweede dus echt nodig -- dat is de relatie zelf en geen lek. */
  { van: 'domein:werk-bezorging', naar: 'domein:ontvanger', soort: 'DOMEINRELATIE',
    reden: 'werk-bezorging.js stelt het bericht samen en ontvanger.js kiest de weg: de bezorger is gebouwd op maakBezorger() en leest de rij met uitSollicitatie()' },
  { van: 'domein:vakwerk', naar: 'domein:klantenboek', soort: 'DOMEINRELATIE',
    reden: 'vakwerk/index.js r.28 gebruikt geldDag uit het klantenboek: de vakman werkt op de dagen die bij de klant staan' },
  { van: 'domein:school', naar: 'domein:schooladvies', soort: 'DOMEINRELATIE',
    reden: 'school/analyse-signalen.js r.15 gebruikt uitspraak(): het advies is een eigen onderwerp met een eigen grens, en de analyse leest het' },
  { van: 'motor:config', naar: 'motor:loes', soort: 'DOMEINRELATIE',
    reden: 'productie-ai.js keurt LOES_API_URL met dezelfde normalisatie als de client zelf, zodat een fout adres bij het opstarten zakt en niet bij de eerste vraag' },
  { van: 'motor:config', naar: 'motor:local-ai', soort: 'DOMEINRELATIE',
    reden: 'config/productie-ai.js r.16 gebruikt de URL-normalisatie van de lokale AI om de opstelling te keuren; de regel voor een geldige URL staat bij de client en niet twee keer' },
  { van: 'motor:config', naar: 'motor:media', soort: 'DOMEINRELATIE',
    reden: 'config/productie-media.js gebruikt de S3-runtimeparser om de productieopstelling te keuren; dezelfde configuratieregels horen niet in twee parsers uiteen te lopen' },
  { van: 'motor:config', naar: 'domein:auditboek', soort: 'DOMEINRELATIE',
    reden: 'productie-auditboek.js leest de publieke ankersleutels met laadPubliek() uit kern/auditboek/sleutels.js, dezelfde lezer als de ankercontrole: een ongeldige sleutel zakt bij het opstarten en niet bij het eerste anker' },
  { van: 'motor:techniek-basis', naar: 'motor:backupketenstand', soort: 'DOMEINRELATIE',
    reden: 'de techniekcontrole BAK-02 toont oordeel() uit backupketenstand.js, dezelfde uitspraak als het alarm in kern/command/alarm-aanvullend.js; een tweede oordeel over dezelfde back-ups zou daarvan kunnen afwijken' },
  { van: 'motor:middleware', naar: 'motor:config', soort: 'BELEID',
    reden: 'foundation-productiepoort.js handhaaft het ene commitgebonden Foundation-vrijgavebesluit uit config/foundation-vrijgave; de requestpoort mag dat besluit niet opnieuw interpreteren' },
  { van: 'domein:rtfos', naar: 'domein:codekoppel', soort: 'DOMEINRELATIE',
    reden: 'rtfos/index.js bouwt de bestaande accountgebonden codekoppeling eenmaal voor afmaak-, doelgroep- en portaalroutes. De koppeling bezit haar opslag via eigencollectie; routes krijgen geen db of save meer. Object- en accountgrenzen worden getoetst in toegang-portalen, toegang-buurt en toegang-partnerkanaal.' },
  { van: 'domein:rtfos', naar: 'domein:codelevenscyclus', soort: 'DOMEINRELATIE',
    reden: 'rtfos/basis.js levert opslag en onderwerpbinding aan de gedeelde lifecycle die hash, verval, gebruikslimiet, rotatie en intrekking van persoonsportaalcodes bezit' },
  { van: 'domein:spellen', naar: 'domein:betaalwaarheid', soort: 'DOMEINRELATIE',
    reden: 'magnaat/rtg-keten.js is het proefstuk dat de ECHTE geldketen draait (MAGNAATLAB.md); sinds MONEY-012 legt kern/pay een oplading vast in de betaalwaarheid voor de aanroep, dus de keten bouwt die mee. Alleen dit proefstuk: test/magnaat-rtgketen.test.js toets 7 zakt zodra een speelmodule kern/pay laadt' },
  { van: 'domein:spellen', naar: 'domein:spelprojectie-toegang', soort: 'DOMEINRELATIE',
    reden: 'spellen/projectie.js orkestreert een potje met de aparte toegangscyclus voor projectieschermen; de spelprojectie blijft eigenaar van het getoonde spel, de toegang van het credential' },

  /* ---- EEN OPEN VRAAG, EN DIE WORDT NIET WEGGESCHREVEN ---- */
  { van: 'domein:spellen', naar: 'domein:magnaat-grootboek', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'kern/spellen/magnaat/boekhouding.js boekt World via het Magnaat-grootboek: de ene boekhoudautoriteit onder elke Magnaat-economie (MAGNAAT.md, besluit 4 van ronde A2). Een eigen boekhouding in World ernaast zou een tweede boekhoudwaarheid zijn; het grootboek kent geen domein (grondwetregel M-601)' },
  { van: 'domein:spellen', naar: 'domein:hospitality-universe', soort: 'DOMEINRELATIE',
    reden: 'Magnaat leest het wereldmodel van de hospitality-universe (economie.js r.48, r.151). MAGNAATLAB.md noemt dit met zoveel woorden: er staan TWEE synthetische werelden die elkaar aanroepen, en die vraag hoort beantwoord vóór er een derde bij komt. De rand is dus bekend en bedoeld; de vraag erachter staat open en staat daar' },

  /* ---- EEN ONDERWERP, GEKNIPT OP DE OMVANGSGRENS ----

     Deze randen zien er uit als twee domeinen en zijn er een. De namen delen
     geen koppelteken, dus de familieregel van de meter kan ze niet zien -- en
     die mag hem ook niet zien: op beginletters knippen zou `bank` familie van
     `bankregie` maken, en dat zijn wel twee dingen. Vandaar met de hand, per
     stuk, met de plek erbij. */
  { van: 'domein:journaalbestand', naar: 'domein:journaalrotatie', soort: 'EIGEN_DATA',
    reden: 'journaalbestand.js r.77 maakt de rotatie; een journaal en zijn rotatie zijn een onderwerp, geknipt op de 10 KB van keuringsregel 13' },
  { van: 'domein:journaalbestand', naar: 'domein:journaallezen', soort: 'EIGEN_DATA',
    reden: 'r.135: de leeskant van datzelfde journaal' },
  { van: 'domein:journaalbestand', naar: 'domein:journaalmigratie', soort: 'EIGEN_DATA',
    reden: 'journaalbestand.js laat de migratie van datzelfde append-only journaal per inhoudsdigest atomair voltooien voordat de schrijver opent; migratie bezit geen ander domein of opslagcontract' },
  { van: 'domein:journaalbestand', naar: 'domein:doorgeefjournaal', soort: 'EIGEN_DATA',
    reden: 'r.165: het doorgeven van datzelfde journaal naar een volgende bestemming' },
  { van: 'domein:doorgeefjournaal', naar: 'domein:journaalvorm', soort: 'EIGEN_DATA',
    reden: 'r.57 gebruikt padVorm en bestemmingVorm: de vorm van een journaalregel, uit hetzelfde onderwerp' },
  { van: 'domein:doorgeefjournaal', naar: 'domein:journaalverhuizing', soort: 'EIGEN_DATA',
    reden: 'r.80 verhuist oude journalen; eenmalige migratie van hetzelfde onderwerp' },
  { van: 'domein:handelsregelwacht', naar: 'domein:handelsregelbronnen', soort: 'EIGEN_DATA',
    reden: 'de wacht leest zijn eigen bronnenlijst; een onderwerp over twee bestanden' },
  { van: 'domein:handelsregelbronnen', naar: 'domein:internationalehandel', soort: 'EIGEN_DATA',
    reden: 'r.4: de internationale tak van diezelfde handelsregels' },
  { van: 'domein:appbieb', naar: 'domein:appcatalogus-data', soort: 'EIGEN_DATA',
    reden: 'r.12 leest CATEGORIEEN en APPS: de bieb toont de catalogus, en die staat als gegevens apart' },
  { van: 'domein:atelierweb', naar: 'domein:webmaker-schoon', soort: 'DOMEINRELATIE',
    reden: 'r.27: het atelier gebruikt de schoonmaak van de Website-maker. CREATE.md par. 3: die twee delen aantoonbaar een kern, en dat is de bedoelde richting -- de maker bezit de bloktaal, het atelier gebruikt hem' },

  /* ---- DOMEINEN DIE ELKAAR NODIG HEBBEN, TWEEDE RONDE ---- */
  { van: 'domein:appgids', naar: 'domein:wereldroutes', soort: 'DOMEINRELATIE',
    reden: 'r.8 gebruikt wereldVanRoute: in welke wereld een scherm hoort staat op een plek (WERELDEN.md), en de gids leest hem' },
  { van: 'domein:bank', naar: 'domein:motorverbinding', soort: 'DOMEINRELATIE',
    reden: 'bank/motorklant.js r.18: de bank praat met de Rust-geldmotor via de gedeelde verbinding' },
  { van: 'domein:code-inventaris', naar: 'domein:bestuursroutes', soort: 'BEWIJS',
    reden: 'r.5 gebruikt redenVoor(): de inventaris moet per bestuursroute de reden kunnen tonen, en die reden woont bij de route' },
  { van: 'domein:command', naar: 'domein:payroll', soort: 'DOMEINRELATIE',
    reden: 'command/lagen.js r.35 leest payroll/valuta naast fiscaal/landen: de cockpit toont bedragen in de juiste munt en rekent zelf niet' },
  { van: 'domein:directpay', naar: 'domein:betaalwaarheid', soort: 'BELEID',
    reden: 'directpay/betalen.js r.3 leest betaalwaarheid/staten: welke betaalstaten er bestaan is een waarheid van het huis en niet van een betaalweg (WAARDE.md: een poort waar elke betaling langs gaat)' },
  { van: 'domein:doelen', naar: 'domein:herkomst', soort: 'BEWIJS',
    reden: 'doelen.js r.21 gebruikt magHerkomst en BESCHIKBAAR: een doel toont waar zijn getal vandaan komt (BESTUUR.md, bewijsgraad)' },
  { van: 'domein:ervaring', naar: 'domein:reservering', soort: 'DOMEINRELATIE',
    reden: 'ervaring/tafels.js r.4 leest reservering/beleid: of een tafel te reserveren is, is beleid van de reservering en niet van de tafel' },
  { van: 'domein:facturatie', naar: 'domein:regelsom', soort: 'DOMEINRELATIE',
    reden: 'facturatie/motor.js r.6: de som over factuurregels staat op een plek, zodat een bedrag nooit twee keer wordt uitgerekend (COMMERCIE.md)' },
  { van: 'domein:gemeente', naar: 'domein:stadsweefsel', soort: 'DOMEINRELATIE',
    reden: 'gemeente/index.js r.27 leest CATS en PLOEG: waar de stad uit bestaat is een eigenschap van het stadsweefsel, en de gemeente werkt erop' },
  { van: 'domein:gemeente', naar: 'domein:dubbelemelding', soort: 'DOMEINRELATIE',
    reden: 'gemeente/meldingen.js r.8: of dezelfde melding kort geleden al binnenkwam is een eigen vraag, en hij wordt gedeeld met wie meldingen aanneemt' },
  { van: 'domein:incidentcontrole', naar: 'domein:beschermstand', soort: 'BELEID',
    reden: 'incidentcontrole.js r.11 maakt de beschermstand: bij een incident gaat het huis naar een strengere stand, en die stand is beleid' },
  { van: 'domein:leerstof-vervolg', naar: 'domein:schooladvies', soort: 'DOMEINRELATIE',
    reden: 'r.11 gebruikt uitspraak() en volledig(): wat een leerling hierna kan doen leunt op het advies, dat zijn eigen grenzen draagt' },
  { van: 'domein:leverancier', naar: 'domein:pda', soort: 'DOMEINRELATIE',
    reden: 'leverancier/state.js r.11 leest modulesVoor uit pda/modules: welke werkstanden een zaak heeft, bepaalt wat de leverancier ziet (HORECA.md, de zes werkstanden)' },

  /* ---- DERDE RONDE: nog eens vierentwintig, per stuk nagelezen ---- */
  { van: 'domein:lid', naar: 'domein:lidmaatschap', soort: 'EIGEN_DATA',
    reden: 'lid.js r.11: een lid en zijn lidmaatschap zijn een onderwerp, geknipt op de omvangsgrens' },
  { van: 'domein:lidacties', naar: 'domein:servicekosten', soort: 'DOMEINRELATIE',
    reden: 'lidacties/bestellen.js r.8: wat een bestelling aan servicekosten draagt staat op een plek (COMMERCIE.md: catalogusprijs is niet factuurbedrag)' },
  { van: 'domein:lidacties', naar: 'domein:activiteitendicht', soort: 'DOMEINRELATIE',
    reden: 'lidacties.js r.46: of een activiteit op die datum dicht is, is een eigen vraag met eigen regels' },
  { van: 'domein:life', naar: 'domein:metingen', soort: 'DOMEINRELATIE',
    reden: 'life.js r.32 leest ONDERWERPEN: waarover een mens iets over zichzelf kan bijhouden, staat in de metingen (LIFE.md par. 4: er komt geen score op het leven)' },
  { van: 'domein:metingen', naar: 'domein:herkomst', soort: 'BEWIJS',
    reden: 'metingen.js r.26 gebruikt magHerkomst en rangVan: elke meting draagt haar bewijsgraad (BESTUUR.md)' },
  { van: 'domein:magnaat-dekkingsmatrix', naar: 'domein:bestuursroutes', soort: 'BEWIJS',
    reden: 'r.7 leest dezelfde redenVoor() als code-inventaris: de dekkingsmatrix moet per bestuursroute zeggen waarom hij er niet in zit' },
  { van: 'domein:magnaatwereld', naar: 'domein:magnaat-werkroutefabriek', soort: 'EIGEN_DATA',
    reden: 'magnaatwereld.js is 58 KB en is opgeknipt in magnaat-*; dit is een van die delen (GAMEHALL.md)' },
  { van: 'domein:magnaatwereld', naar: 'domein:magnaat-capabilities', soort: 'EIGEN_DATA',
    reden: 'zelfde opknipping van magnaatwereld.js' },
  { van: 'domein:magnaatwereld', naar: 'domein:magnaat-oefeneconomie', soort: 'EIGEN_DATA',
    reden: 'zelfde opknipping van magnaatwereld.js: de economie van het Oefenkantoor, sinds ronde A1 een consument van de economische motor (MAGNAAT.md)' },
  { van: 'domein:magnaatwereld', naar: 'domein:magnaat-trainingslobby', soort: 'EIGEN_DATA',
    reden: 'zelfde opknipping van magnaatwereld.js' },
  { van: 'domein:magnaatwereld', naar: 'domein:magnaat-controle', soort: 'EIGEN_DATA',
    reden: 'zelfde opknipping van magnaatwereld.js' },
  { van: 'domein:mailauth', naar: 'domein:mailspf', soort: 'EIGEN_DATA',
    reden: 'mailauth.js r.18: SPF is een van de drie lagen van mailauthenticatie (met DKIM en DMARC), geknipt op de omvangsgrens' },
  { van: 'domein:mailinkomend', naar: 'domein:mailmime', soort: 'EIGEN_DATA',
    reden: 'mailinkomend.js r.31: het uitpakken van een MIME-bericht hoort bij het inlezen ervan' },
  { van: 'domein:mall', naar: 'domein:leverancier', soort: 'DOMEINRELATIE',
    reden: 'mall/aanbod.js r.59 leest bezorgtNu: of een zaak nu bezorgt, weet de leverancier -- de mall toont het alleen' },
  { van: 'domein:mall', naar: 'domein:reisbureau', soort: 'DOMEINRELATIE',
    reden: 'mall/aanbodrtg.js r.30: reizen zijn een van de dingen die in de mall te koop staan (COMMERCE.md: 437 koopbare vormen in 100 domeinen)' },
  { van: 'domein:mall', naar: 'domein:logies', soort: 'DOMEINRELATIE',
    reden: 'r.60: zelfde reden -- logies is een koopbare vorm die in de mall verschijnt' },
  { van: 'domein:mall', naar: 'domein:markt', soort: 'DOMEINRELATIE',
    reden: 'r.94 leest advertentieOpenbaar: wat er van een advertentie openbaar mag, beslist de markt' },
  { van: 'domein:mall', naar: 'domein:winkelcatalogus', soort: 'DOMEINRELATIE',
    reden: 'mall/index.js r.14: de winkelcatalogus is de bron van producten; de mall is de etalage' },
  { van: 'domein:motorverbinding', naar: 'domein:motorzekering', soort: 'EIGEN_DATA',
    reden: 'motorverbinding.js r.27: de zekering hoort bij de verbinding met de geldmotor, geknipt op de omvangsgrens' },
  { van: 'domein:mutatiecontract', naar: 'domein:mutatie', soort: 'BELEID',
    reden: 'mutatiecontract/keuring.js r.12: de keuring toetst tegen kern/mutatie.js, het enige huis van de mutatiesemantiek (MUTATIECONTRACT.md: vijf assen met elk precies een huis)' },
  { van: 'domein:onboarding', naar: 'domein:paseis', soort: 'BELEID',
    reden: 'onboarding/meebouwen.js r.32 gebruikt heeftPas: of iets een pas vereist is beleid en staat op een plek' },
  { van: 'domein:onderneming', naar: 'domein:agendatijd', soort: 'DOMEINRELATIE',
    reden: 'onderneming/capaciteit.js r.29: rekenen met tijd in een agenda staat op een plek en niet in elke capaciteitsmotor opnieuw' },
  { van: 'domein:onderneming', naar: 'domein:aanmeldingen', soort: 'DOMEINRELATIE',
    reden: 'onderneming/intake.js r.23 leest GENRES: welke soorten zaak zich kunnen aanmelden staat bij de aanmeldingen, met hun vergunningseisen (CLAUDE.md: acht genres houden de zaak tegen)' },
  { van: 'domein:onderneming', naar: 'domein:klantenboek', soort: 'DOMEINRELATIE',
    reden: 'onderneming/lagen.js r.30: het klantenboek van een zaak, gemaakt met de opslag van die zaak' },

  /* ---- VIERDE RONDE: de staart ----

     TWEE GROEPEN SPRINGEN ERUIT, en ze zeggen allebei iets over de vorm van dit
     huis. server/school/ is het School-subsysteem dat BUITEN kern/ woont en zijn
     eigen kern-modules gebruikt: een onderwerp over twee mappen, en de meter kan
     dat niet zien omdat de ene `domein:school` heet en de andere `domein:bijles`.
     En een route-bestand dat een zuster-route ophangt is geen ingang die een
     andere ingang nodig heeft, maar dezelfde ingang in twee bestanden. */
  { van: 'domein:school', naar: 'domein:toetsvoorwaarden', soort: 'DOMEINRELATIE',
    reden: 'tijdslimiet, pogingen en extra tijd zijn pure regels; de toetsroutes, de aandachtslijst, de werkdruk, de omroep en het gezinsoverzicht vragen daar of een toets klaar is, zodat dat overal hetzelfde betekent' },
  { van: 'domein:school', naar: 'domein:opdracht', soort: 'DOMEINRELATIE',
    reden: 'stand, uitstel en inlevering van een opdracht zijn pure regels; de opdrachtroutes, het dagplan, de planner, de aandachtslijst en de werkdruk lezen dezelfde stand. De klas en haar opslag blijven van School' },
  { van: 'domein:school', naar: 'domein:rubric', soort: 'DOMEINRELATIE',
    reden: 'de rubric keurt criteria en rekent een voorstel uit; server/school/ bewaart hem bij de opdracht en de leraar stelt het cijfer vast' },
  { van: 'domein:school', naar: 'domein:oefenbedrijf', soort: 'DOMEINRELATIE',
    reden: 'het oefenbedrijf rekent een week van een verzonnen zaak uit; server/school/oefenbedrijf*.js bewaart de bedrijven in de klas en bewaakt wie erbij mag' },
  { van: 'domein:school', naar: 'domein:oefenbedrijf-beeld', soort: 'DOMEINRELATIE',
    reden: 'het beeld bepaalt wat leraar en leerling van een week zien en kijkt de eigen som na; School geeft het door zonder zelf te rekenen' },
  { van: 'domein:school', naar: 'domein:lescasus', soort: 'DOMEINRELATIE',
    reden: 'de lescasus keurt een praktijkcasus en speelt de keuzes na; server/school/lesmateriaal*.js bewaart hem in de module en bewaakt wie erbij mag' },
  { van: 'domein:school', naar: 'domein:lesroute', soort: 'DOMEINRELATIE',
    reden: 'de lesroute bepaalt wanneer een module open en een stuk af is; server/school/lesmateriaal*.js bewaart de modules en bewaakt wie erbij mag' },
  { van: 'domein:school', naar: 'domein:lesconcept', soort: 'DOMEINRELATIE',
    reden: 'lesconcept maakt van een leerdoel een voorstel en zegt welk stuk nog niemand las; school vraagt het aan en houdt een les dicht tot de leraar alles nakeek' },
  { van: 'domein:school', naar: 'domein:leerplan', soort: 'DOMEINRELATIE',
    reden: 'de leerplanroute controleert de leraar en geeft de klas door; het leerplan vergelijkt haar met de leerlijn en schrijft niets' },
  { van: 'domein:school', naar: 'domein:leerplan-officieel', soort: 'DOMEINRELATIE',
    reden: 'de leerplanroutes bewaken wie een klas of school mag inzien; leerplan-officieel legt het lesprogramma naast de eisen en schrijft niets' },
  { van: 'domein:school', naar: 'domein:leerstof-officieel', soort: 'DOMEINRELATIE',
    reden: 'een toets legt bij het maken vast tegen welke officiele uitgave hij toetst; welke eis bij welk leerdoel hoort, weet alleen het register' },
  { van: 'domein:lesmaker-leerlijn', naar: 'domein:schoolbieb', soort: 'DOMEINRELATIE',
    reden: 'de Lesmaker zoekt een leerdoel dat bij de gekozen groep past; welke doelen bij welke groep horen, staat alleen in de schoolbibliotheek' },
  { van: 'domein:leerplan', naar: 'domein:lesroute', soort: 'DOMEINRELATIE',
    reden: 'lesmateriaal waarvan het gebruiksrecht voorbij is, telt niet als aanbod; of dat zo is, blijft een regel van de lesroute' },
  { van: 'domein:leerplan-officieel', naar: 'domein:leerstof-officieel', soort: 'DOMEINRELATIE',
    reden: 'de vergelijking leest de officiele eisen en hun koppeling uit het register en houdt er geen eigen lijst van bij' },
  { van: 'domein:lesroute', naar: 'domein:opdracht', soort: 'DOMEINRELATIE',
    reden: 'een module met een opdracht erin is af als die is ingeleverd; de lesroute vraagt de inzending op bij de eigenaar in plaats van een eigen vinkje bij te houden' },
  { van: 'domein:lesroute', naar: 'domein:toetsvoorwaarden', soort: 'DOMEINRELATIE',
    reden: 'een module met een toets erin is af als die klaar is; wanneer dat zo is, blijft een regel van de toetsvoorwaarden' },
  { van: 'domein:school', naar: 'domein:belasting', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/belasting: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:bijles', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/bijles: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:opvolging', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/opvolging: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:overdracht', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/overdracht: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:koppelvlak', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/koppelvlak: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:taalcheck', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/taalcheck: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:betekenis', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/betekenis: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:toetsbouw', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/toetsbouw: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:toetsspiegel', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/toetsspiegel: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'domein:school', naar: 'domein:leerstof-denkfout', soort: 'DOMEINRELATIE',
    reden: 'server/school/ gebruikt zijn eigen kernmodule kern/leerstof-denkfout: een onderwerp dat buiten kern/ woont en zijn kern daar wel heeft staan' },
  { van: 'ingang:geld', naar: 'ingang:geldrahul', soort: 'PRESENTATIE',
    reden: 'routes/geld.js r.118 hangt de Rahul-kant van dezelfde ingang op' },
  { van: 'ingang:kantoren', naar: 'ingang:papieren-deur', soort: 'PRESENTATIE',
    reden: 'routes/kantoren/regie.js r.28: dezelfde papierendeur wordt door meerdere ingangen opgehangen, en dat is precies een deur en geen kopie' },
  { van: 'ingang:magnaatwereld', naar: 'ingang:magnaatstad', soort: 'PRESENTATIE',
    reden: 'routes/magnaatwereld.js r.22 hangt de stadkant van dezelfde ingang op (samen in een Oudwijk); apart omdat magnaatwereld.js op de 10 kB-grens staat, en met alleen app, auth, geenGast en magnaatWereld zodat het geen tweede domein op de kern wordt' },
  { van: 'ingang:leven', naar: 'ingang:levenmentor', soort: 'PRESENTATIE',
    reden: 'routes/leven.js r.61 hangt de mentorkant van dezelfde ingang op' },
  { van: 'ingang:sociaal', naar: 'ingang:socialerahul', soort: 'PRESENTATIE',
    reden: 'routes/sociaal.js r.45 hangt de Rahul-kant van dezelfde ingang op' },
  { van: 'ingang:techniek', naar: 'ingang:papieren-deur', soort: 'PRESENTATIE',
    reden: 'routes/techniek/papieren.js r.21: zie kantoren -- dezelfde deur, tweede ingang' },
  { van: 'ingang:vakbewijs-kantoor', naar: 'ingang:office', soort: 'PRESENTATIE',
    reden: 'routes/vakbewijs-kantoor.js r.32 gebruikt office/wiekijkt: wie er in een dossier kijkt wordt op een plek bepaald en overal hetzelfde gelogd (CLAUDE.md: het inzagejournaal)' },
  { van: 'ingang:werving', naar: 'ingang:supplier', soort: 'PRESENTATIE',
    reden: 'routes/werving.js r.45 gebruikt de uitnodiging van de leverancierskant: de wervingslink hoort bij de zaak die werft' },
  { van: 'domein:onderneming', naar: 'domein:regelsom', soort: 'DOMEINRELATIE',
    reden: 'offertebouw.js r.37: dezelfde som over regels als de facturatie gebruikt -- een bedrag wordt niet twee keer uitgerekend' },
  { van: 'domein:overheid', naar: 'domein:dubbelemelding', soort: 'DOMEINRELATIE',
    reden: 'overheid/regio.js r.7: zelfde vraag als bij de gemeente -- kwam deze melding kort geleden al binnen' },
  { van: 'domein:pay', naar: 'domein:motorverbinding', soort: 'DOMEINRELATIE',
    reden: 'pay/motorklant.js r.18: de betaalpoort praat met de Rust-geldmotor via dezelfde gedeelde verbinding als de bank' },
  { van: 'domein:reisbureau', naar: 'domein:lid', soort: 'DOMEINRELATIE',
    reden: 'reisbureau.js r.36 maakt het reisdossier van een lid; het dossier woont bij het lid en niet bij het reisbureau (REIZEN.md: de Reis bezit geen boeking maar een verwijzing)' },
  { van: 'domein:rendezvous', naar: 'domein:ontmoetpoort', soort: 'BELEID',
    reden: 'rendezvous.js r.19: de 18+-poort met geverifieerd paspoort staat op EEN plek en wordt door beide datingapps gedeeld (ONTMOETEN.md par. 4)' },
  { van: 'domein:vonk', naar: 'domein:ontmoetpoort', soort: 'BELEID',
    reden: 'vonk/index.js r.26: zelfde gedeelde poort als bij rendez-vous -- dat is de bedoelde vorm en geen dubbeling' },
  { van: 'domein:rendezvous', naar: 'domein:beschikbaar', soort: 'DOMEINRELATIE',
    reden: 'rendezvous.js r.28: aanwezigheid is zelf opgegeven en wordt nooit afgeleid (ONTMOETEN.md); die regel woont in beschikbaar' },
  { van: 'domein:vonk', naar: 'domein:beschikbaar', soort: 'DOMEINRELATIE',
    reden: 'vonk/index.js r.28: zelfde reden als bij rendez-vous' },
  { van: 'domein:rtfbieb', naar: 'domein:rtfappcatalogus-data', soort: 'EIGEN_DATA',
    reden: 'rtfbieb.js r.12 leest zijn eigen catalogusgegevens, apart gezet omdat het een tabel is' },
  { van: 'domein:salon', naar: 'domein:mediaopruim', soort: 'DOMEINRELATIE',
    reden: 'salon/index.js r.28: media die bij een verwijderde post horen, worden door een gedeelde opruimer weggehaald' },
  { van: 'domein:webmaker-fotos', naar: 'domein:mediaopruim', soort: 'DOMEINRELATIE',
    reden: 'webmaker-fotos.js r.23: zelfde opruimer, tweede gebruiker' },
  { van: 'domein:staffseed-papieren', naar: 'domein:persoonseis', soort: 'BELEID',
    reden: 'staffseed-papieren.js r.33 leest EISEN: welk vakbewijs een beroep vraagt is beleid en staat op een plek (CLAUDE.md: server/kern/persoonseis.js)' },
  { van: 'domein:initdata', naar: 'domein:staffseed', soort: 'EIGEN_DATA',
    reden: 'initdata/demo-accounts.js r.27 leest wie er in de demo op het rooster stond, zodat de opruiming bij de eerste productiestart precies die accounts vindt' },
  { van: 'domein:initdata', naar: 'domein:staffseed2', soort: 'EIGEN_DATA',
    reden: 'initdata/demo-accounts.js r.27: de tweede helft van datzelfde rooster (staffseed.js was vol)' },
  { van: 'domein:initdata', naar: 'domein:staffseed-papieren', soort: 'EIGEN_DATA',
    reden: 'initdata/demo-accounts.js r.22: het adres dat staffseed-papieren.js aan een demo-account gaf (adresVan), op een plek' },
  { van: 'domein:taalcheck', naar: 'domein:leerstof-taalvorm', soort: 'DOMEINRELATIE',
    reden: 'taalcheck.js r.29: de vorm van een taalvraag hoort bij de leerstof, de controle erop is een eigen onderwerp' },
  { van: 'domein:theater', naar: 'domein:ondertitels', soort: 'DOMEINRELATIE',
    reden: 'theater/video.js r.7: zelfde ondertitellaag als clips-studio -- een onderwerp, twee gebruikers' },
  { van: 'domein:uploadquarantaine', naar: 'domein:clamd', soort: 'DOMEINRELATIE',
    reden: 'uploadquarantaine.js r.11: elke upload gaat langs de losse ClamAV-container (LIVEGANG.md); de client daarvoor staat apart' },
  { van: 'domein:vakwerk', naar: 'domein:agendatijd', soort: 'DOMEINRELATIE',
    reden: 'vakwerk/index.js r.25: rekenen met tijd staat op een plek, zie ook onderneming' },
  { van: 'domein:webmaker', naar: 'domein:webdomein', soort: 'DOMEINRELATIE',
    reden: 'webmaker.js r.43: een gemaakte site en zijn domeinnaam zijn twee onderwerpen die elkaar nodig hebben' },
  { van: 'motor:local-ai', naar: 'motor:openai', soort: 'DOMEINRELATIE',
    reden: 'local-ai.js r.18: de lokale server spreekt het OpenAI-protocol, dus hij hergebruikt die client. Dat is een PROTOCOL en geen verbinding naar buiten -- RTG_EXTERNE_AI_UIT=1 raakt de lokale weg niet' },
  { van: 'motor:log', naar: 'domein:doorgeefjournaal', soort: 'DOMEINRELATIE',
    reden: 'log.js r.119 laadt het doorgeefjournaal pas bij gebruik (lui): wat gelogd wordt kan worden doorgegeven, en die keten hoort niet bij het loggen zelf' },
  /* DE EFFECTBON LEENT DE STANDMETING EN BOUWT HEM NIET NA. server/staatlog.js weet als
     enige hoe je vaststelt of de opslag is veranderd -- in de ondiepe stand `.length` per
     array, in de diepe ook een inhoudsafdruk. server/effectbon.js heeft precies dat nodig
     om een effectbon te maken, en een tweede implementatie ervan zou twee lezers van "wat
     is er gebeurd" opleveren: LAT.md regel 4 op de plek waar het het duurst is. De rand
     loopt dus met opzet, en hij loopt EEN kant op. */
  { van: 'motor:effectbon', naar: 'motor:staatlog', soort: 'DOMEINRELATIE',
    reden: 'de effectbon stelt met staatlog.stand()/verschil() vast welke collecties bewogen; ' +
      'een eigen implementatie zou een tweede waarheid over "wat is er gebeurd" zijn' },
  { van: 'motor:mail-bezorgen', naar: 'motor:smtp-direct', soort: 'DOMEINRELATIE',
    reden: 'mail-bezorgen.js r.22: bezorgen zonder tussenpartij is een van de wegen; de andere loopt via een relay' },
  { van: 'motor:mail-opstellen', naar: 'motor:smtp', soort: 'DOMEINRELATIE',
    reden: 'mail-opstellen.js r.38 gebruikt de kop- en datumvorm van SMTP: hoe een kop eruitziet staat in het protocol' },
  { van: 'motor:mail', naar: 'motor:smtp', soort: 'DOMEINRELATIE',
    reden: 'mail.js r.50: de transporter van de mail; een onderwerp over meerdere bestanden' },
  { van: 'motor:mail', naar: 'motor:smtp-direct', soort: 'DOMEINRELATIE',
    reden: 'zelfde bestand: de tweede bezorgweg, zonder relay' },
  { van: 'motor:mail', naar: 'motor:post-vanger', soort: 'DOMEINRELATIE',
    reden: 'mail.js leest of de postvanger van de testwereld aan staat (BETROUWBAARHEID.md par. 4): de vanger is de laatste meter van de bezorging, niet een eigen domein' },
  { van: 'motor:papieren', naar: 'motor:bewaarveger', soort: 'DOMEINRELATIE',
    reden: 'papieren/huidig.js r.15 leest STANDAARD: welke termijn standaard geldt staat bij de veger die hem uitvoert' },
  { van: 'motor:pg', naar: 'motor:pgwire', soort: 'EIGEN_DATA',
    reden: 'pg/index.js r.28: pgwire is het draadprotocol onder de eigen PostgreSQL-client; een onderwerp, twee lagen' },
  { van: 'motor:pg', naar: 'domein:antivirus', soort: 'DOMEINRELATIE',
    reden: 'pg/verzoekscanner.js voegt de tellers van de virusscanner samen als twee verzoeken tegelijk een foto bewaren, en leest LAATSTE uit kern/antivirus/melden.js: hoeveel treffers er blijven staan beslist de scanner en niet de opslag. Een eigen getal hier zou na de eerste wijziging uiteenlopen' },
  { van: 'motor:pgaccounts', naar: 'motor:pgwire', soort: 'DOMEINRELATIE',
    reden: 'pgaccounts.js r.49: de identiteitskluis gebruikt hetzelfde draadprotocol' },
  { van: 'motor:seed', naar: 'domein:muziek-stijlen', soort: 'DOMEINRELATIE',
    reden: 'seed/media.js r.32: de zaaiset maakt voorbeelden met de echte stijlenlijst in plaats van met verzonnen waarden' },
  { van: 'motor:techniek-basis', naar: 'motor:trio-stand', soort: 'DOMEINRELATIE',
    reden: 'techniek-basis.js r.105: de technische pagina toont de stand van het failover-trio' },

  /* ---- DRIE RANDEN DIE MET DE MERGE VAN 2 SEPTEMBER 2026 MEEKWAMEN ----
     Ze staan hier niet om het getal weg te krijgen maar omdat het alle drie
     dezelfde vorm is: EEN plek waar een regel woont, en meerdere domeinen die
     hem lezen. Dat is precies wat regel 4 van de lat vraagt; een tweede kopie
     zou de bevinding zijn, niet deze rand. */
  { van: 'domein:identiteit', naar: 'domein:totp', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'kern/totp.js is RFC 6238 in pure Node-crypto zonder enige afhankelijkheid; kern/identiteit/tweefactor.js r.31 leest er alleen totpOk uit. Een tweede TOTP-implementatie naast deze zou betekenen dat twee deuren van dit huis een code anders valideren' },
  { van: 'domein:rtfos', naar: 'domein:machtiging', soort: 'BELEID',
    reden: 'kern/machtiging.js draagt met opzet DE REGELS en niet de opslag: wat een geldige SEPA-machtiging is (een maximum, geen volledig rekeningnummer, altijd per direct in te trekken) is een ding, ook al hangt hij bij een school aan een leerling en bij een gift aan de gever. kern/rtfos/gift-machtiging.js r.55 leest die regels' },
  { van: 'domein:school', naar: 'domein:machtiging', soort: 'BELEID',
    reden: 'zelfde regels, andere houder: server/school/machtiging.js r.34 leest kern/machtiging.js. Dit IS het register waar die regels vandaan komen -- het schoolregister was er eerst, en de gift kreeg geen kopie maar dezelfde bron (SEMANTIEK.json noemt twee registers onder een naam duur)' },
  /* ---- DE NADEN VAN DE SAMENVOEGING VAN 3 SEPTEMBER 2026 ----
     Zes randen uit vijf takken die elk eerder vertakten dan de meter bestond
     (#174 bracht hem mee). Geen ervan is nieuw werk van de samenvoeging; ze
     staan hier omdat de meter ze nu voor het eerst ziet. */
  { van: 'domein:ai', naar: 'domein:service', soort: 'DOMEINRELATIE',
    reden: 'kern/ai.js r.27 leest service/mens: de ondergrens "ik wil een mens" (SERVICE.md). Het gesprek van de RTG Pass zet een servicezaak KLAAR in plaats van needsConcierge hard op false te houden; de AI opent zelf niets en leent geen machtiging' },
  { van: 'domein:isolatie', naar: 'domein:beschermstand-lijst', soort: 'DOMEINRELATIE',
    reden: 'kern/isolatie/leesset.js r.61 leest de UITZONDERINGEN van de beschermstand op de plek waar die wonen. De isolatielaag ligt BOVEN de vijf incidentstanden (ISOLATIE.md) en mag de leeslijst niet met een eigen kopie van die uitzonderingen vullen -- dan lopen twee lijsten uiteen op de dag dat er een stand bijkomt' },
  { van: 'domein:isolatie', naar: 'domein:sessies', soort: 'DOMEINRELATIE',
    reden: 'kern/isolatie/sessiedragers.js r.27 gebruikt tokenHash uit het sessieregister: de drager "sessie" wijst een sessie aan met DEZELFDE hash als het register zelf. Een tweede hash zou een sessie op twee manieren identificeren, en dan houdt een stand op de ene sleutel de andere niet tegen (SEC-LOCK-003)' },
  { van: 'domein:mailaanname', naar: 'domein:mailontvanger', soort: 'DOMEINRELATIE',
    reden: 'kern/mailaanname.js r.49 vraagt de ontvangertoets of een adres een postvak heeft (550 zo niet). De aanname bewaakt de buitenpoort, de ontvanger weet wie er woont; dat zijn twee vragen en ze horen niet in een module' },
  { van: 'domein:rtfos', naar: 'domein:beschermzaak', soort: 'DOMEINRELATIE',
    reden: 'kern/rtfos/index.js r.134 monteert de beschermlaag (HDI.md) op de context van de RTFoundation: de beschermzaak is een onderdeel van de stichting en geen vreemd domein, maar hij houdt met opzet een eigen dataklasse die velden WEIGERT -- vandaar een eigen module en geen tak in rtfos/' },
  /* ---- HET EIGENAARSHERSTEL (EIGENAAR.md par. 5) ---- */
  { van: 'domein:eigenaarherstel', naar: 'domein:herstelquorum', soort: 'DOMEINRELATIE',
    reden: 'kern/eigenaarherstel.js leest de rekenkant uit kern/herstelquorum.js. De splitsing is met opzet: het quorum REKENT (delen munten, samenvoegen, verifieren) en weet niets van wachttijden, meldingen of afbreken; de ceremonie doet dat en rekent zelf niets. Zou de ene de andere overnemen, dan zit de crypto in een bestand dat ook over de klok gaat, en dan is de eerste plek onbeproefbaar zonder de tweede' },
  { van: 'ingang:techniek', naar: 'ingang:eigenaarherstel', soort: 'DOMEINRELATIE',
    reden: 'routes/techniek.js monteert routes/eigenaarherstel.js op zijn gedeelde context. Die context draagt techAuth en eigenaarAlleen, en die twee horen bij de technische pagina en niet op de kern -- ze daarheen tillen zou elk domein toegang geven tot de eigenaarscontrole. De publieke helft van dat bestand (/api/herstel/*) heeft alleen `app` nodig en reist mee' },
  { van: 'domein:rtgid-bewijs', naar: 'domein:persoonseis-lijst', soort: 'DOMEINRELATIE',
    reden: 'kern/rtgid-bewijs.js r.54 leest SOORTEN uit de persoonseislijst: de bewijsmap toont dat een lid aan een persoonseis voldoet zonder het registratienummer af te geven, en welke eisen er bestaan staat op EEN plek (kern/persoonseis-lijst.js), niet nog eens in de map' },
  /* ---- DE VERSMALLING (REPRESENTATIE.md REP-03, stap 2) ----
     Twee randen naar dezelfde module, uit twee domeinen die niets met elkaar te
     maken hebben. Dat is hier geen toeval maar de vorm: kern/namens/ draagt EEN
     wet die overal geldt waar iemand namens een ander handelt, en de prijs
     daarvan is dat elk mechanisme dat hem gebruikt een rand naar hem heeft. De
     rand loopt met opzet maar EEN kant op -- de wet kent geen enkel domein, en
     test/namensversmalling-bedrading.test.js toets 8 laat zakken zodra
     kern/namens/ iets anders requiret dan zijn eigen buren plus kern/envelop.js.
     Een tweede doorsnede per domein zou de rand weghalen en de wet slopen: dan
     kan elk mechanisme zijn eigen definitie van "versmallen" krijgen, en juist
     dat is waar privilege-amplification binnenkomt. */
  { van: 'domein:appstore', naar: 'domein:namens', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'kern/appstore/gevermacht.js leest versmalNamens: wat een lid aan een app van derden verleent is de doorsnede van wat hij aanvinkt, wat hij ZELF mag, wat het manifest vroeg en wat de context toelaat. De vier bronnen vult de App Store; de rekensom hoort niet per domein opnieuw geschreven te worden' },
  { van: 'domein:fiscaal', naar: 'domein:namens', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'kern/fiscaal/gateway/mandaat.js r.27 leest dezelfde versmalNamens. Hier sluit hij een gat dat de kop van die module al jaren beschreef: "wie dat controleert staat buiten deze module (de route)" was een belofte zonder grendel, en een aanroeper die geen geverEffectief opgeeft krijgt sindsdien geen mandaat maar een verklaarde weigering' },
  /* DE AFRONDREGEL VAN DE BTW. Deze rand is er gekomen om er een weg te halen:
     de btw op een regel werd op TWEE plekken uitgerekend met twee
     granulariteiten -- de aangifte per factuurregel, de maandboekhouding over de
     opgetelde omzet van een categorie. Bij 9% liep dat een cent uit elkaar, en
     een aangifte die een cent van het grootboek afwijkt laat een boekhouder het
     hele systeem wantrouwen. De som staat nu in kern/afgeleid.js, waar btwSplit
     al stond, en beide kanten tellen dezelfde afgeronde centen op. */
  { van: 'domein:fiscaal', naar: 'domein:kassa', soort: 'DOMEINRELATIE',
    reden: 'kern/fiscaal/maandomzet.js en kern/fiscaal/rapporten.js lezen bonomzet uit kern/kassa/bonregels.js: de korting op een hele bon wordt op EEN plek over de artikelen verdeeld, dezelfde plek die de factuurregels maakt. Met een eigen verdeling zouden boekhouding, dagrapport en btw-aangifte over dezelfde bon verschillen. De functie is puur: zij leest geen opslag en kiest geen tarief' },
  { van: 'domein:fiscaal', naar: 'domein:afgeleid', soort: 'DOMEINRELATIE',
    reden: 'kern/fiscaal/index.js en kern/fiscaal/btwtelling.js lezen allebei btwCenten uit kern/afgeleid.js. Dat is met opzet EEN plek: de aangifte telt per factuurregel en de maandboekhouding per bestelregel, en alleen met dezelfde afrondregel komen die twee op hetzelfde getal uit. Stond de som in het fiscale domein zelf, dan had de boekhouding hem opnieuw geschreven -- wat zij deed, en wat de cent opleverde' },

  /* ---- CONNECTION OS ----
     Vonk en Rendez-vous delen uitsluitend de bewezen kernelmechanismen. De
     productmodules bezitten hun eigen regels en presentatie; media,
     communicatie en state-resolution bestaan juist eenmaal zodat consent,
     blocking en implemented:false niet per product uiteen kunnen lopen. */
  { van: 'domein:rendezvous-connection-setup', naar: 'domein:connection-profile-media', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Rendez-vous monteert de gedeelde, purpose-gebonden profielmedia op zijn eigen routes; de kernel bewaakt tickets, disclosure en blokkeren zodat Rendez-vous geen tweede media-autoriteit krijgt' },
  { van: 'domein:rendezvous-connection-setup', naar: 'domein:connection-communication', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Rendez-vous monteert dezelfde consent- en block-veilige transportprimitieven als Vonk, terwijl zijn productpolicy onafhankelijk bepaalt welke communicatiecapability mag bestaan' },
  { van: 'domein:rendezvous-state', naar: 'domein:connection-product-state', soort: 'BELEID',
    reden: 'de Rendez-vous-state vraagt de gedeelde resolver om capabilities uit policy, consent, blockstatus en revision af te leiden; de client en het productdomein mogen die veiligheidsbeslissing niet zelf reconstrueren' },
  { van: 'domein:vonk', naar: 'domein:connection-profile-media', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Vonk gebruikt de gedeelde profielmedialaag voor purpose-gebonden, kortlevende levering; eigendom, disclosure en blokkeren horen niet nogmaals in de Vonk-route te worden geïmplementeerd' },
  { van: 'domein:vonk', naar: 'domein:connection-communication', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'Vonk gebruikt de gedeelde communicatieprimitieven voor tekst, media en bewezen realtime capabilities; de Vonk-policy bepaalt afzonderlijk wat in iedere productstate beschikbaar is' },
  { van: 'domein:vonk', naar: 'domein:connection-product-state', soort: 'BELEID',
    reden: 'Vonk laat availableCapabilities en Edge-projecties door de centrale state-resolver bepalen, zodat stale clients en zelfverzonnen acties nooit productbeleid kunnen omzeilen' },
  { van: 'domein:vonk', naar: 'domein:connection-state-vonk', soort: 'EIGEN_DATA',
    reden: 'connection-state-vonk is de uitgeknipte Vonk-state-machine: hetzelfde productonderwerp in een kleiner bestand, met server-authoritative transitions en revisioncontrole' },
  /* DE CONCIERGE-LUS REKENT MET DE KLOK VAN DE AVOND (30 september 2026).
     kern/bureau/lus-regels.js zet de onderdelen van een case op de klok, met de
     knip op 04:00 zodat een avond over middernacht niet achterstevoren loopt.
     Die klok bestond al in kern/avond/klok.js; een tweede zou op een dag
     middernacht anders lezen. De lus leest alleen `min` en `klok`, geen stand. */
  { van: 'domein:bureau', naar: 'domein:avond', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'kern/bureau/lus-regels.js gebruikt min() en klok() uit kern/avond/klok.js voor de tijdlijn van een case; een tweede klok zou middernacht anders lezen (CONCIERGE.md par. 2.11)' },
  /* EEN TOEGANGSMODULE VOOR TWEE SAMEN-KAMERS (UITVOERINGSPLAN par. 7.1). De
     FoundationOS-kamer had een kopie van de LivingOS-toegang die alleen in
     constanten verschilde; die kopie is opgeheven en samenrtf.js vraagt het
     profiel 'rtf'. De gezins- en vriendschapscontrole blijft in samenrtf.js. */
  { van: 'domein:samenrtf', naar: 'domein:samen-toegang', soort: 'GEDEELDE_PRIMITIEF',
    reden: 'samenrtf.js gebruikt de levensloop van het deelgeheim uit kern/samen-toegang.js met het profiel rtf (eigen doel, scope, geldigheid en voorvoegsels); een tweede kopie liep uiteen zodra er een van de twee werd gerepareerd' }
];
