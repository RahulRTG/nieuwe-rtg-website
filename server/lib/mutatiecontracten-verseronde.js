/* ============================================================================
   MUTATIECONTRACTEN -- WAT DE VERSE PROEFRONDE UIT DE WACHTRIJ HAALDE.

   Deel van ./mutatiecontracten.js. De websiteroutes uit dezelfde ronde staan
   in ./mutatiecontracten-weblezen.js en ./mutatiecontracten-webdaden.js.

   HOE DEZE ZESENTWINTIG BOVENKWAMEN. De vorige volle idempotentieronde was
   van 29 september 2026. De ronde van 17 december bereikt routes die toen op
   BLOCKED_BY_TEST_FIXTURE stonden ("de proef kwam er niet bij"), en een verse
   `--afleiden` laat ze dan terecht uit de afgeleide lijst vallen. Zonder een
   uitspraak hier stonden ze op LEGACY_PENDING_CLASSIFICATION, de enige stand
   die naar nul moet. Het is hetzelfde verhaal als in
   ./mutatiecontracten-afleidrest-e.js, nu met zesentwintig tegelijk.

   EENENTWINTIG ZIJN BESCHERMD, en de reden is een reparatie van oktober.
   Negentien /weg-routes van de Rechterhand, de stemming van de dag en het
   inrichten kregen na de vorige ronde een verklaring in lib/idemsleutels-*.js
   (zelfdeVerzoek; 6 en 18 oktober 2026). Deze ronde is de eerste die dat
   meet: de server merkte de herhaling zelf, zonder sleutel. Wat de proef NIET deed, is een bestaand
   object weghalen; bij de /weg-routes is dus de poort gemeten en de handler
   gelezen. Elke handler filtert op id en bewaart: wat al weg is, valt er niet
   nog een keer uit.

   EEN LEEST, TWEE ZIJN EEN BEWUSTE TWEEDE HANDELING, en bij TWEE kan de proef
   het antwoord nog niet geven. Die laatste twee staan hier met de hand op
   BLOCKED_BY_TEST_FIXTURE, omdat de afleidgang ze niet meer herkent en het
   voorstel dat hij voor een ervan deed (NOT_APPLICABLE) niet klopt:

     /api/office/salon/belang/beoordeel  doet zonder model niets en zegt dat
        ook. Met een model beoordeelt hij wachtende posts, bewaart en schrijft
        een auditregel. De proefwereld heeft geen model.
     /api/supplier/tijdzone  overschrijft een veld met wat in het lijf staat.
        De proef stuurde geen zone, dus er viel niets te overschrijven.
   ========================================================================== */
'use strict';

const OP = '2026-12-17';
const AFGETEKEND = {
  door: 'Claude, handler per route gelezen op 17 december 2026 naast de meting; niet door een mens nagelezen',
  op: OP
};
const auth = { klasse: 'AUTHENTICATED' };
const RONDE = 'volle idempotentieronde (IDEMPROEF.json)';

// Een tikker die in de meting van een route viel, staat in haar bewijszin.
const TIKKER = {
  rtgai: 'de AI-budgettikker die de proef zelf als nog tikkend meldt',
  schaduwregels: 'de schaduwteller van de contractpoort (opzet/contractstand.js), eens per venster per betalend lid'
};
const gemerkt = (bestand, tikker) => ({
  gemeten: RONDE + ', kale ronde zonder sleutel: de server merkte de herhaling zelf (herhaald: true), en dat ' +
    'kan alleen de idem-poort zijn, op grond van de verklaring in lib/' + bestand + '; ' + (tikker
    ? 'vier van de vijf oproepen lieten niets achter in de gemeten collecties. In oproep a van deze route staat `' +
      tikker + '`: dat is ' + TIKKER[tikker] + ', niet deze route'
    : 'geen van de vijf oproepen liet iets achter in de gemeten collecties'),
  op: OP
});

const dicht = (route, mutatieId, bestand, nagekeken, tikker) => [route, {
  mutatieId, herkomst: 'mens',
  semantiek: { klasse: 'idempotent' },
  toegang: auth,
  stand: 'PROTECTED',
  bewijs: gemerkt(bestand, tikker),
  nagekeken: 'Claude, ' + OP + ': ' + nagekeken,
  afgetekend: AFGETEKEND
}];

/* De negentien /weg-routes: het pad onder /api/member/rechterhand/, het bestand
   in kern/rechterhand/ en de functie die er is nagelezen. `mee` noemt wat de
   handler in dezelfde stap opruimt; ook dat is een filter op hetzelfde id. */
const WEG = [
  ['reis/weg', 'reisboek.js', 'reisWeg'], ['cellier/weg', 'cellier.js', 'celWeg'],
  ['table/weg', 'table.js', 'tableWeg'],
  ['maison/staf/weg', 'maison.js', 'maisonStafWeg', 'en maakt de taken van die medewerker los (voor: leeg)'],
  ['maison/taak/weg', 'maison.js', 'maisonTaakWeg'], ['maison/log/weg', 'maison.js', 'maisonLogWeg'],
  ['garderobe/stuk/weg', 'garderobe.js', 'gwStukWeg'], ['garderobe/vakman/weg', 'garderobe.js', 'gwVakmanWeg'],
  ['mecenaat/gift/weg', 'mecenaat.js', 'mecGiftWeg'],
  ['nalatenschap/doc/weg', 'nalatenschap.js', 'nlDocWeg'],
  ['nalatenschap/contact/weg', 'nalatenschap.js', 'nlContactWeg'],
  ['nalatenschap/wens/weg', 'nalatenschap.js', 'nlWensWeg'],
  ['logboek/object/weg', 'logboek.js', 'lbObjectWeg', 'en haalt de regels van dat object mee weg'],
  ['cercle/club/weg', 'cercle.js', 'crClubWeg'],
  ['hangar/toestel/weg', 'hangar.js', 'hgToestelWeg', 'en haalt de vluchten van dat toestel mee weg'],
  ['hangar/vlucht/weg', 'hangar.js', 'hgVluchtWeg'],
  ['entourage/persoon/weg', 'entourage.js', 'enPersoonWeg'],
  ['attenties/relatie/weg', 'attenties.js', 'atRelatieWeg', 'en haalt de giften van die relatie mee weg'],
  ['attenties/gift/weg', 'attenties.js', 'atGiftWeg', '', 'rtgai']
].map(([pad, bestand, functie, mee, tikker]) => dicht(
  'POST /api/member/rechterhand/' + pad, 'member.rechterhand.' + pad.replace(/\//g, '.'),
  'idemsleutels-rechterhand.js',
  functie + '() in kern/rechterhand/' + bestand + ' filtert de lijst op id' + (mee ? ' ' + mee : '') +
  ' en bewaart. Wat al weg is, valt er niet nog een keer uit: de filter laat dezelfde verzameling achter.', tikker));

const CONTRACTEN = Object.fromEntries([
  ...WEG,
  dicht('POST /api/member/wauw/stemming/zet', 'member.wauw.stemming.zet', 'idemsleutels-tweedelid.js',
    'stemmingZet() in kern/wauw.js zet de stemming van de dag op de emoji uit het lijf, of wist haar bij ' +
    'een leeg veld, en bewaart. Twee keer dezelfde emoji laat dezelfde stemming achter.'),
  dicht('POST /api/onboarding/inricht', 'onboarding.inricht', 'idemsleutels-werelden.js',
    'inrichtOp() in kern/onboarding/inrichten.js zet de bekende velden uit het lijf in het dossier en ' +
    'bewaart; herhalen zet dezelfde velden. Een telefoonnummer loopt via accounts.setPhone, dat een ' +
    'bestaand nummer niet vervangt zonder her-authenticatie.', 'schaduwregels'),

  ['POST /api/bedrijf/indienst', {
    mutatieId: 'bedrijf.indienst', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: { klasse: 'OBJECT_SCOPED', objectVeld: 'werkruimte' },
    stand: 'NOT_APPLICABLE',
    bewijs: { gemeten: RONDE + ': vijf geslaagde oproepen, drie met een sleutel en twee kaal, en geen van de ' +
      'vijf liet iets achter in de gemeten collecties; op de twee kale telde de effectmeter `geen`', op: OP },
    nagekeken: 'Claude, ' + OP + ': de handler in server/bedrijf/indienst.js gaat door werkPoort en rekent ' +
      'dan per actief lid de stand uit met stand(), die alleen leest (eigenVeld met een losse terugval, ' +
      'geen aanleg). Geen save(), geen bestand, geen mail en geen externe aanroep. De schrijvende zus is ' +
      '/api/bedrijf/indienst/stap.',
    afgetekend: AFGETEKEND
  }],

  ['POST /api/metier/ai/oefen', {
    mutatieId: 'metier.ai.oefen', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: auth,
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'een tweede oefenvraag is een tweede vraag: oefengesprek() in kern/metier/ai.js bewaart niets en ' +
      'gaat bij elke oproep opnieuw naar het model. Wie een andere vraag of nieuwe feedback wil, vraagt het ' +
      'opnieuw en hoort een vers antwoord te krijgen',
    bewijs: { gemeten: RONDE + ', kale ronde: twee geslaagde oproepen zonder spoor in de gemeten collecties, ' +
      'en de effectmeter telde op allebei `geen`. Dat zwijgen is hier geen nul: een externe aanroep staat ' +
      'in NIET_GEMETEN van server/effectmeter.js, en de proefwereld heeft geen model, dus gemeten is de ' +
      'handmatige terugval', op: OP },
    afgetekend: AFGETEKEND
  }],

  ['POST /api/supplier/paspoort/vraag', {
    mutatieId: 'supplier.paspoort.vraag', herkomst: 'mens',
    semantiek: { klasse: 'nietHerhaalbaar' },
    toegang: auth,
    stand: 'INTENTIONALLY_NON_IDEMPOTENT',
    waarom: 'elke controle van iemands verificatiestatus is een inzage: vraag() in ' +
      'kern/paspoort/verzoeken.js schrijft er een regel van in het paspoortjournaal en meldt haar aan het ' +
      'lid ("controleerde uw verificatiestatus"). Een tweede controle samenvouwen zou een inzage uit het ' +
      'journaal en uit het zicht van het lid halen. Niet gemeten: de niveaus idkaart en paspoort, waar elke ' +
      'oproep een eigen verzoek aan het lid aanmaakt',
    bewijs: { gemeten: RONDE + ', kale ronde op niveau bevestiging: twee woordelijk gelijke oproepen ' +
      'slaagden allebei en schreven allebei in `paspoortLog` en `notifications`', op: OP },
    afgetekend: AFGETEKEND
  }],

  ['POST /api/office/salon/belang/beoordeel', {
    mutatieId: 'office.salon.belang.beoordeel', herkomst: 'mens',
    semantiek: { klasse: 'onbekend' },
    toegang: auth,
    stand: 'BLOCKED_BY_TEST_FIXTURE',
    watErMoetKomen: 'een model in de proefwereld en Salon-posts die op een oordeel wachten. Zonder model ' +
      'antwoordt routes/kantoren/salon.js met de heuristiekstand en verandert er niets; dat is wat de ' +
      'ronde van 17 december 2026 mat (twee keer 200, geen spoor, effectmeter `geen`). Met een model ' +
      'beoordeelt hij de wachtende posts, bewaart en schrijft een auditregel, en over DAT pad zegt de ' +
      'meting niets.',
    afgetekend: AFGETEKEND
  }],

  ['POST /api/supplier/tijdzone', {
    mutatieId: 'supplier.tijdzone', herkomst: 'mens',
    semantiek: { klasse: 'idempotent' },
    toegang: auth,
    stand: 'BLOCKED_BY_TEST_FIXTURE',
    watErMoetKomen: 'een geldige zone in het proeflijf, bijvoorbeeld { tijdzone: "Europe/Madrid" }, in ' +
      'scripts/lib/idemwereld.js. De ronde van 17 december 2026 stuurde er geen: de handler in ' +
      'routes/supplier.js wiste een veld dat er niet was en riep save() aan zonder dat de zaak ' +
      'veranderde. Gelezen is dat de handler een veld overschrijft met de waarde uit het lijf, en dat is ' +
      'idempotent; gemeten is het pas als de eerste oproep iets schrijft.',
    afgetekend: AFGETEKEND
  }]
]);

module.exports = { CONTRACTEN };
