/* ============================================================================
   MUTATIECONTRACTEN -- WAT DE VERSE PROEFRONDE UIT DE WACHTRIJ HAALDE.

   Deel van ./mutatiecontracten.js. De websiteroutes uit dezelfde ronde staan
   in ./mutatiecontracten-weblezen.js en ./mutatiecontracten-webdaden.js.

   HOE DEZE ZESENTWINTIG BOVENKWAMEN, eenentwintig hier en vijf in deel b. De
   vorige volle idempotentieronde was van 29 september 2026. De ronde van 17
   december bereikt routes die toen op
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

   DE VIJF ANDERE uit dezelfde ronde (een lezer, twee bewuste tweede
   handelingen en twee waar de proef het antwoord nog niet kan geven) staan in
   ./mutatiecontracten-verseronde-b.js.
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
    'bestaand nummer niet vervangt zonder her-authenticatie.', 'schaduwregels')
]);

module.exports = { CONTRACTEN, OP, AFGETEKEND, auth, RONDE };
