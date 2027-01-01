/* IDEM-VERKLARINGEN voor de zware poort en het eigenaarsherstel (EIGENAAR.md).

   Tien routes, en negen ervan zijn `nietIdempotent`. Dat is geen luiheid maar de
   uitkomst van de toetsvraag die dit register stelt: KRIJGT EEN HERHALING EEN
   ANDER ANTWOORD? Hier is dat negen keer ja, en de reden verschilt per route.

   WAAROM EEN FOUTE VERKLARING HIER DUURDER IS DAN GEEN. `zelfdeVerzoek` laat de
   idem-poort een tweede, woordelijk gelijk verzoek beantwoorden met het BEWAARDE
   antwoord. Op deze routes zou dat betekenen:

     - een challenge die twee keer geldig is (elk `.../bevestig/opties`), en dan
       is de binding aan actie en sessie waarvoor die ceremonie bestaat precies
       weg;
     - drie herstel-delen die van een OUDER quorum zijn (`herstel/inrichten`),
       terwijl de mens denkt dat hij de geldige set voor zich heeft;
     - een mislukte quorumpoging die niet meetelt (`herstel/start`), en dan remt
       de teller van vijf pogingen niets meer.

   Alle drie zijn stil: het scherm ziet een 200 en niemand merkt dat er niets is
   gebeurd. Vandaar per route een uitgeschreven `waarom` en niet een gedeelde
   zin -- een reden die op tien plekken past, is geen reden. */
'use strict';

const SLEUTELS = {
  /* Een leesroute. Apart van "geen verklaring": dit is een besluit. */
  'POST /api/techniek/herstel/stand': { leest: true },

  /* De loketten die een verse WebAuthn-uitdaging munten. */
  'POST /api/techniek/bevestig/opties': { nietIdempotent: true,
    waarom: 'munt een verse uitdaging voor een benoemde zware handeling; een bewaard antwoord ' +
      'zou dezelfde challenge twee keer geldig maken en de binding opheffen' },
  'POST /api/office/boardroom/bevestig/opties': { nietIdempotent: true,
    waarom: 'zelfde ceremonie achter de boardroomdeur, en om dezelfde reden: een herhaalde ' +
      'challenge is een herbruikbare challenge' },
  'POST /api/office/bank/incasso/opties': { nietIdempotent: true,
    waarom: 'de ceremonie voor de incassoronde, gebonden aan zijn grens; een herhaalde challenge is een herbruikbare challenge' },
  'POST /api/office/bank/afstemming/opties': { nietIdempotent: true,
    waarom: 'de ceremonie voor de afstemming van een onbekende uitbetaling, gebonden aan die opdracht; een herhaalde challenge is een herbruikbare challenge' },
  'POST /api/office/bank/handtekening/opties': { nietIdempotent: true,
    waarom: 'de ceremonie voor de tweede handtekening, gebonden aan die aanvraag; een herhaalde challenge is een herbruikbare challenge' },
  'POST /api/webauthn/bevestig/opties': { nietIdempotent: true,
    waarom: 'de ceremonie waarmee een lid het weghalen van een passkey bevestigt; herhaalbaar ' +
      'maken zou een onderschepte bevestiging een tweede sleutel laten verwijderen' },

  /* Het herstelquorum. */
  'POST /api/techniek/herstel/inrichten': { nietIdempotent: true,
    waarom: 'elke aanroep munt DRIE NIEUWE delen en maakt de vorige set ongeldig; een bewaard ' +
      'antwoord toont de delen van een quorum dat niet meer bestaat' },
  'POST /api/techniek/herstel/afbreken': { zelfdeVerzoek: true },   // tweede keer: 404, niets verandert
  'POST /api/herstel/eigenaar/start': { nietIdempotent: true,
    waarom: 'een geldige herhaling verandert niets, maar een ONGELDIGE telt een poging en kan het ' +
      'slot dichtzetten -- en juist die helft moet het raden remmen' },
  'POST /api/herstel/eigenaar/voltooien': { nietIdempotent: true,
    waarom: 'de eerste geslaagde aanroep sluit het lopende herstel, opent het venster en snijdt de ' +
      'sessies door; de tweede vindt geen lopend herstel meer' },
  'POST /api/herstel/eigenaar/passkey/opties': { nietIdempotent: true,
    waarom: 'verse registratie-uitdaging binnen het herstelvenster' },
  'POST /api/herstel/eigenaar/passkey': { nietIdempotent: true,
    waarom: 'zet de passkey en SLUIT het venster; herhaalbaar maken zou van een geslaagd herstel ' +
      'een kwartier lang een open deur maken' },
  /* De beleidsmotor (AUTHORITY.md fase 1): twee leeswegen. De tellers lopen via
     de gewikkelde poorten op res.finish en niet in deze handlers, dus twee keer
     opvragen verandert niets aan wat er geteld of besloten is. */
  'POST /api/office/beleidsmotor': { leest: true },
  'POST /api/office/beleidsmotor/waarom': { leest: true },
  /* De toegangsreview (fase 8) leest drie zetelbronnen. Elke aanroep laat bewust
     EEN journaalregel na: het journaal hoort elke inzage te zien, ook de tweede. */
  'POST /api/office/beleidsmotor/review': { leest: true },
  /* De kantooruitnodiging (fase 2): elke oproep ZONDER sleutel maakt een NIEUWE code en
     maakt de vorige van dezelfde mens ongeldig. Sinds 11 oktober 2026 vangt de
     domeinkern een herhaling MET dezelfde sleutel zelf af (409 met `herhaald`, zonder
     code); de generieke laag blijft er hoe dan ook af. Het overzicht leest alleen. */
  'POST /api/office/kantoor/uitnodiging': { nietIdempotent: true,
    waarom: 'een oproep zonder sleutel is een tweede uitnodiging: een nieuwe code, en de vorige vervalt; een laag die ' +
      'hem opslikt geeft de eigenaar een code terug waarvan hij denkt dat die de nieuwste is. Een herhaling met ' +
      'dezelfde sleutel vangt kern/kantoor/uitnodiging.js zelf af, zonder de code opnieuw te tonen' },
  'POST /api/office/kantoor/uitnodigingen': { leest: true },
  /* De simulator (fase 8) rekent en verandert niets; elke oproep laat bewust een
     journaalregel na. Uitgeven en intrekken van een doossleutel staan sinds
     B12 in ./idemsleutels-nooit-codes.js; de gedeelde-sleutelschakelaar blijft hier. */
  'POST /api/office/beleidsmotor/simulatie': { leest: true },
  /* De vier SCHAKELAARS van de eigenaar in deze lijst voeren altijd uit, om dezelfde
     reden als de vijf van een werkruimte verderop. */
  'POST /api/office/doos/gedeeld/zet': { nietIdempotent: true,
    waarom: 'een teruggespeeld "dicht" zou de gedeelde doos-sleutel ongemerkt open laten' },
  'POST /api/office/beleidsmotor/afdwingen': { leest: true },
  'POST /api/office/beleidsmotor/afdwingen/zet': { nietIdempotent: true,
    waarom: 'een teruggespeelde stand zou afdwingen melden bij een deur die in de schaduw staat' },
  'POST /api/concern/rekening': { leest: true },
  'POST /api/concern/rekening/open': { zelfdeVerzoek: true },
  'POST /api/bedrijf/uitgave/betaal': { zelfdeVerzoek: true },
  'POST /api/office/bank/entiteitrekening': { leest: true },
  'POST /api/office/bank/entiteitrekening/zet': { nietIdempotent: true,
    waarom: 'een teruggespeeld "dicht" zou rekeningen voor entiteiten ongemerkt open laten' },
  /* Zonder sleutel blijft indienen een nieuwe uitgave. Met idem controleert
     uitgave-indienen.js actuele rechten en de duurzame inhoudsafdruk op het object;
     generieke antwoordcaches blijven weg via eenmalig-geheim-routes.js. */
  'POST /api/bedrijf/uitgave/maak': { nietIdempotent: true,
    waarom: 'zonder domeinsleutel is een tweede oproep een tweede uitgave; met idem controleert de domeinschrijver eerst actuele rechten en de actor- en inhoudsgebonden bon. Dezelfde factuur/rekening wordt geweigerd. Generieke antwoordcaches zijn uitgesloten.' },
  'POST /api/bedrijf/uitgaven': { leest: true },
  'POST /api/bedrijf/uitgave/betaald': { zelfdeVerzoek: true },
  'POST /api/bedrijf/uitgave/heropen': { nietIdempotent: true,
    waarom: 'een overgang die een keer kan: de tweede druk vindt geen betaling meer en krijgt 409; een teruggespeeld antwoord zou een latere betaling heropend noemen' },
  /* Vijf SCHAKELAARS van een werkruimte. Ze stonden (de eerste vier) op zelfdeVerzoek,
     en dan speelt het venster van vijf seconden bij uit-aan-uit het antwoord van de
     eerste "uit" terug: het scherm zegt uit, de stand is aan. Herhalen is veilig,
     want elk zet een eindstand. */
  'POST /api/bedrijf/lid/tekengrens': { nietIdempotent: true,
    waarom: 'een teruggespeelde grens zou melden dat dit lid niets boven dat bedrag goedkeurt, terwijl de grens intussen weg is' },
  'POST /api/bedrijf/werkruimte/entiteit': { nietIdempotent: true,
    waarom: 'loskoppelen beeindigt ook dat de zaak meeleest; een teruggespeeld "losgekoppeld" zou de koppeling laten staan' },
  'POST /api/bedrijf/werkruimte/betaalwijze': { nietIdempotent: true,
    waarom: 'een teruggespeelde keuze zou een betaalwijze melden die intussen is omgezet' },
  'POST /api/bedrijf/werkruimte/tekenwijze': { nietIdempotent: true,
    waarom: 'een teruggespeelde keuze zou een andere tekenregel melden dan waarop een uitgave wordt getoetst' },
  'POST /api/bedrijf/werkruimte/zaakafdelingen': { nietIdempotent: true,
    waarom: 'een teruggespeeld "uit" zou de zaak laten doorlezen terwijl de werkruimte denkt van niet' },
  /* Dezelfde koppeling, losgemaakt door de eigenaar van de entiteit vanuit zijn concern. */
  'POST /api/concern/entiteit/werkruimte/los': { nietIdempotent: true,
    waarom: 'een teruggespeeld "losgemaakt" zou een werkruimte die intussen opnieuw is gekoppeld laten staan' },
  'POST /api/office/werkos/bankpad': { leest: true },
  'POST /api/office/werkos/bankpad/zet': { nietIdempotent: true,
    waarom: 'een teruggespeeld "uit" zou de betaalweg voor elke werkruimte aan laten staan' },
  'POST /api/office/doos/sleutels': { leest: true },
  'POST /api/supplier/doos/sleutels': { leest: true }, // de manager leest de dozen van zijn eigen zaak
  'POST /api/office/partnerkanaal/personeelscodes': { leest: true }, // metadata van de personeelscodes, nooit een code (B14)
  /* Een vrije naam duiden: de tweede keer is het oude feit al vervallen en weigert de route. */
  'POST /api/concern/feit/duid': { zelfdeVerzoek: true }
};

module.exports = { SLEUTELS };
