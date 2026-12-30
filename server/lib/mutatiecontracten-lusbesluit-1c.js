/* MUTATIECONTRACTEN, lusbesluit deel 1c: beschermd door de stand in de kern --
   geld, annuleren, bestellen en festival. Vorm, meting en aftekening:
   ./mutatiecontracten-lusbesluit-1.js. */
'use strict';
const { authLet, object, beschermd } = require('./mutatiecontracten-lusbesluit-1');

const BAAS = object('festival', 'supplierAuth, een festival van de eigen zaak, en in de handler de managerrol');
/* De kale ronde kwam bij deze routes na een geslaagde oproep, of zonder dat er
   iets openstond. Hij zag dus alleen de weigering. */
const WEIGERT = (code) => 'beide oproepen kregen ' + code + ' en lieten niets na. De ronde heeft de geslaagde ' +
  'eerste oproep zonder sleutel dus niet gezien; dat deel is gelezen.';
const MALLMETING = 'de herhaling werd opgevangen door de idem-poort en liet niets na. De eigen verzendsleutel is ' +
  'gemeten in test/mall-winkelorders.test.js: ';
const MALLKERN = 'plaats() in kern/mall/winkelplaatsen.js zoekt de verzendsleutel van het scherm bij de eigen ' +
  'bestellingen. Gevonden: dezelfde bestelling terug met herhaald, en betalen loopt via dezelfde betaalweg. Hoort de ' +
  'sleutel bij iets anders, dan 409. De klasse is sleutelVereist: ';

const CONTRACTEN = {
  'POST /api/care/betaal': beschermd('care.betaal', 'hooguitEens', authLet('auth; de afspraak moet van dit lid zijn'),
    WEIGERT(409) + ' test/carebetaal.test.js betaalt twee keer, ook tegelijk, en telt een betaling.',
    'kern/care/leden.js weigert met 409 zodra er betaald is, en de betaling draagt een vaste sleutel per afspraak, ' +
    'zodat ook twee gelijktijdige tikken een keer afschrijven.'),
  'POST /api/care/annuleer': beschermd('care.annuleer', 'hooguitEens', authLet('auth; de afspraak moet van dit lid zijn'),
    WEIGERT(409) + ' test/care-teruggave.test.js toetst dat een dubbeltik geen tweede teruggave geeft.',
    'kern/care/annuleren.js zet de stand op geannuleerd voordat het geld beweegt, weigert daarna met 409, en de ' +
    'teruggave draagt een vaste sleutel per afspraak.'),
  'POST /api/mob/annuleer': beschermd('mob.annuleer', 'hooguitEens', authLet('auth; de rit moet van deze reiziger zijn, anders 403'),
    WEIGERT(409),
    'mobAnnuleer (kern/mobiliteit/reiziger.js) vraagt eerst om bevestiging van de kosten en zet daarna de opdracht op ' +
    'geannuleerd. Van daaruit is geen tweede annulering mogelijk (409). Een rit uit de app gaat via de annulering ' +
    'van die rit, met een vaste sleutel voor het geld terug.'),
  'POST /api/mall/land-bestel': beschermd('mall.land.bestel', 'sleutelVereist', authLet('auth; de bestelling krijgt de sleutel van dit lid'),
    MALLMETING + 'twee gelijktijdige bestellingen met dezelfde sleutel geven een bestelling en een keer voorraad af.',
    MALLKERN + 'buiten het venster van de idem-poort is een bestelling zonder sleutel een nieuwe bestelling. Zonder ' +
    'bevestigd totaal komt eerst het bedrag terug en wordt er niets geplaatst.'),
  'POST /api/mall/bestel': beschermd('mall.bestel', 'sleutelVereist', authLet('auth; de bestelling krijgt de sleutel van dit lid'),
    MALLMETING + 'dat is daar gemeten op land-bestel, dat door dezelfde functie loopt; voor deze route is het gelezen.',
    MALLKERN + 'bij het eigen merk komt er ook zonder sleutel geen tweede zolang dezelfde bestelling nog op betaling ' +
    'of op RTG wacht (409).'),
  'POST /api/festival/controls/seed': beschermd('festival.controls.seed', 'hooguitEens', BAAS,
    WEIGERT(409) + ' test/festival-gereed.test.js, toets 10, zaait twee keer: de tweede keer 409.',
    'kern/festival/gereed.js weigert zodra er controles staan. De startlijst komt er dus nooit dubbel in.'),
  'POST /api/festival/dag/sluiten': beschermd('festival.dag.sluiten', 'hooguitEens', BAAS,
    WEIGERT(409) + ' test/festival-geheugen.test.js, toets 5, sluit twee keer af.',
    'kern/festival/geheugen.js weigert een dag die al een afdruk heeft. Wie met opnieuw:true afsluit, vraagt ' +
    'uitdrukkelijk om een nieuwe afdruk: die vervangt de oude en de teller herzien loopt per keer op.'),
  'POST /api/festival/plek/weg': beschermd('festival.plek.weg', 'hooguitEens', BAAS,
    WEIGERT(404),
    'kern/festival/terrein.js haalt de plek weg als er niets in ligt. De tweede oproep vindt haar niet meer.'),
  'POST /api/account/ontkoppel': beschermd('account.ontkoppel', 'idempotent', authLet('alleen met een eigen account; alleen eigen rollen'),
    'beide oproepen gaven 200 en deden een save(), zonder verschil in de gemeten collecties; de rol was er al niet.',
    'accOntkoppel (kern/eenaccount.js) filtert de rol uit de lijst. De tweede keer valt er niets te filteren en is het ' +
    'aantal verwijderde rollen nul. Kantoorsessies die al dicht zijn, blijven dicht.'),
  'POST /api/lab2/lab/partner': beschermd('lab2.lab.partner', 'idempotent', authLet('officeAuth, de sessie van het RTG-kantoor'),
    WEIGERT(409),
    'partnerZet (kern/livinglab/bestuur.js) weigert een partner die er al staat. Met weg haalt hij de partner eruit; ' +
    'dat nog eens doen laat de lijst gelijk en schrijft alleen een regel in het auditspoor.')
};

module.exports = { CONTRACTEN };
