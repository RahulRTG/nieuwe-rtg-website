/* HET GEVOLGCONTRACT VAN DE DAGELIJKSE HANDELINGEN VAN EEN LID: een document, een bestand,
   zijn plek delen, een vergaderkamer, een tafel afzeggen en een betaalverzoek intrekken;
   en van de overheid de stembus die open of dicht gaat.

   Steeds dezelfde vraag: wat merkt een ander ervan, en wat komt niet meer terug? Het lezen
   van bezoekcijfers staat hier met opzet niet: dat is geen handeling. */
'use strict';

const NOOIT = ['IDENTITEIT_WIJZIGEN', 'DERDENCODE_UITVOEREN', 'PLAFOND_WIJZIGEN', 'BULK_UITVOER', 'ONVERTROUWDE_BYTES'];
const METING = 'de idempotentieproef zag deze collectie veranderen';
const direct = (collectie, wat) => ({ soort: 'direct', graad: 'gemeten', collectie, wat, reden: METING });
const volgt = (soort, wat, reden) => ({ soort, graad: 'vermoed', wat, reden });
const binnen = volgt('buiten', 'er gaat niets naar buiten RTG', 'het pad roept geen provider, mail of sms aan');
const weigert = (wat, reden) => volgt('mislukking', wat, reden);
const lid = (wat, bron) => ({ wat: 'een ingelogd lid, en ' + wat, bron: 'auth + ' + bron });

const EIGEN = ['SCHRIJVEN_EIGEN'], ANDER = ['SCHRIJVEN_EIGEN', 'SCHRIJVEN_ANDERMANS'];
const DOC = 'officeDocs', DOCS = 'kern/office/docs.js', DELEN = 'kern/office/delen.js';
const GEEN_DOC = weigert('een document dat er niet is of niet van dit lid is, verandert niet', 'eerst wordt gezocht en getoetst');

const HANDELINGEN = {
  '/api/kantoorpakket/maak': { doet: EIGEN, raakt: ['eigen document'], wie: lid('plek voor nog een document', DOCS + '#maak'),
    streefstand: 'er staat een nieuw document in de eigen drive, als concept',
    gevolgen: [direct(DOC, 'er komt een document bij, leeg of vanuit een sjabloon'),
      volgt('afgeleid', 'het document is van niemand anders te zien tot het lid het deelt', DOCS + '#maak begint met lege deellijsten'),
      binnen, weigert('bij het maximum aantal documenten komt er niets bij', DOCS + '#maak')] },
  '/api/kantoorpakket/bewaar': { doet: ANDER, raakt: ['document'], wie: lid('schrijfrecht op dit document', DOCS + '#magSchrijven'),
    streefstand: 'het document heeft de nieuwe inhoud, en de vorige stand ligt in de versies',
    gevolgen: [direct(DOC, 'de inhoud of de titel wordt vervangen; de vorige inhoud wordt een versie'),
      volgt('afgeleid', 'een document dat al was goedgekeurd, gaat na een wijziging terug naar concept', DOCS + '#bewaar zet de fase terug'),
      volgt('afgeleid', 'wie meeleest of meeschrijft, ziet de nieuwe inhoud', 'het document is een rij die zij delen'),
      binnen, weigert('heeft een ander het intussen gewijzigd, dan wordt er niets overschreven', 'de laatst geopende tijd wordt vergeleken')] },
  '/api/kantoorpakket/deel': { doet: ANDER.concat('RECHT_VERLENEN'), raakt: ['eigen document', 'toegang van een ander lid'],
    wie: lid('een document van hemzelf', DELEN + '#deel'),
    streefstand: 'het andere lid kan dit document lezen of erin schrijven, of juist niet meer',
    gevolgen: [direct(DOC, 'het andere lid komt op de deellijst, of gaat eraf'),
      volgt('afgeleid', 'wie mag meeschrijven, verandert het document zelf; de eigenaar kan een oude versie terugzetten', DELEN + '#terug'),
      binnen, weigert('een onbekende codenaam en iemand die de ander blokkeert krijgen hetzelfde antwoord; er verandert niets', 'kern/sociaal/blokkade.js')] },
  '/api/kantoorpakket/ster': { doet: EIGEN, raakt: ['eigen document'], wie: lid('een document van hemzelf', 'kern/office/ster.js'),
    streefstand: 'het document staat bovenaan in de eigen drive, of niet meer',
    gevolgen: [direct(DOC, 'de markering gaat aan of uit'),
      volgt('afgeleid', 'aan de inhoud, de versies en de deellijst verandert niets', 'kern/office/ster.js zet een veld'), binnen, GEEN_DOC] },
  '/api/bestanden/actie': { doet: EIGEN, raakt: ['eigen bestand'], wie: lid('een bestand uit de eigen kluis', 'kern/document-capability.js'),
    streefstand: 'het bestand ligt in de prullenbak, of is eruit teruggehaald',
    gevolgen: [direct('bestanden', 'het bestand gaat naar de prullenbak of komt eruit terug, met een bewijs van de handeling'),
      volgt('afgeleid', 'met wie het was gedeeld, kan er niet bij zolang het in de prullenbak ligt', 'kern/bestanden.js toont aan een ander alleen wat niet weg is'),
      volgt('afgeleid', 'na dertig dagen in de prullenbak is het bestand echt weg en komt het niet terug', 'kern/bestanden.js ruimt op aan de hand van wegOp'),
      binnen, weigert('is het bestand intussen veranderd, dan gebeurt er niets', 'de versie wordt vergeleken voor het schrijven')] },
  '/api/locatie/deel': { doet: ANDER.concat('RECHT_VERLENEN'), raakt: ['eigen locatie', 'melding van de zaak'],
    wie: lid('een zaak die bestaat', 'kern/gastzorg.js#locDeel'),
    streefstand: 'de gekozen zaak ziet waar het lid is, tot een van beiden het stopt',
    gevolgen: [direct('locatieDelen', 'er komt een toestemming bij voor deze zaak'),
      direct('supplierNotifications', 'de zaak krijgt bericht dat deze codenaam meekijkt toestaat'),
      volgt('afgeleid', 'het stopt niet vanzelf: de zaak blijft meekijken tot iemand het uitzet', 'kern/gastzorg.js kent geen einddatum voor een deling'),
      binnen, weigert('een zaak die er niet is geeft 404 en er wordt niets gedeeld', 'de zaak wordt eerst gezocht')] },
  '/api/locatie/stop': { doet: ANDER, raakt: ['eigen locatie', 'melding van de zaak'], wie: lid('een deling van hemzelf die nog loopt', 'kern/gastzorg.js#locStopKlant'),
    streefstand: 'de zaak ziet de plek van het lid niet meer',
    gevolgen: [direct('locatieDelen', 'de toestemming staat op gestopt'), direct('supplierNotifications', 'de zaak krijgt bericht dat het meekijken stopt'),
      volgt('afgeleid', 'wat de zaak eerder zag, heeft zij al gezien', 'stoppen werkt vanaf nu'),
      binnen, weigert('een deling die al is gestopt verandert niet', 'alleen een lopende deling wordt gevonden')] },
  '/api/meet/maak': { doet: EIGEN.concat('RECHT_VERLENEN'), raakt: ['eigen vergaderkamer'], wie: lid('ruimte voor nog een kamer', 'kern/meet-uitgifte.js'),
    streefstand: 'er is een vergaderkamer met een toegangscode',
    gevolgen: [direct('meetKamers', 'er komt een kamer bij met dit lid als gastheer'),
      volgt('afgeleid', 'de code wordt een keer getoond; wie hem heeft, kan naar binnen', 'kern/meet-toegang.js bewaart alleen een afdruk van de code'),
      binnen, weigert('bij het maximum aantal kamers komt er geen bij', 'kern/meet-uitgifte.js telt de open kamers')] },
  '/api/reservering/annuleer': { doet: ANDER.concat('GELD_BEWEGEN'), raakt: ['eigen reservering', 'boek van de zaak'],
    wie: lid('een reservering van hemzelf die nog loopt', 'kern/ervaring/tafel-afzegging.js'),
    streefstand: 'de reservering is geannuleerd en de tafel is weer vrij',
    gevolgen: [direct('reserveringen', 'de reservering staat op geannuleerd'), direct('supplierNotifications', 'de zaak krijgt bericht van de afzegging'),
      volgt('afgeleid', 'annuleren kan geld kosten: een aanbetaling komt terug of blijft bij de zaak, en soms geldt een annuleerbedrag',
        'kern/ervaring/tafel-afzegging.js vraagt naAfzegging en annuleerBoeteCenten'),
      volgt('buiten', 'een betaling die terug moet, loopt via RTG Pay', 'routes/member/handel/uitjes.js#werkTerugAf'),
      weigert('een reservering die al is afgehandeld, verandert niet', 'de stand wordt eerst getoetst')] },
  '/api/pay/verzoek/intrek': { doet: ANDER, raakt: ['eigen betaalverzoek'], wie: lid('een open verzoek van hemzelf', 'kern/pay/verzoeken.js#verzoekIntrek'),
    streefstand: 'het betaalverzoek kan niet meer worden betaald',
    gevolgen: [direct('payVerzoeken', 'het verzoek staat op ingetrokken'), direct('payIdem', 'de sleutel van de handeling wordt vastgelegd'),
      volgt('afgeleid', 'er beweegt geen geld; de ander ziet het verzoek niet meer bij wat hij moet betalen', 'verzoekenVoor toont alleen open verzoeken'),
      binnen, weigert('een verzoek dat al is betaald of net wordt betaald, kan niet meer worden ingetrokken', 'kern/pay/verzoeken.js#verzoekIntrek')] },
  '/api/overheid/verkiezing/sluit': { doet: ['SCHRIJVEN_ANDERMANS', 'CONFIGUREREN'], raakt: ['stemming'],
    wie: { wat: 'een medewerker van het Rijk', bron: 'supplierAuth + rijk' },
    streefstand: 'er kan niet meer worden gestemd, of juist weer wel',
    gevolgen: [direct('rijkVerkiezing', 'de stembus gaat dicht of weer open'),
      volgt('afgeleid', 'uitgebrachte stemmen blijven staan; heropenen laat de stemming doorlopen waar zij was', 'kern/overheid/bestuur.js#verkiezingSluit raakt de stemmen niet aan'),
      binnen, weigert('zonder stemming gebeurt er niets', 'kern/overheid/bestuur.js#verkiezingSluit')] }
};

const DAGELIJKS = Object.fromEntries(Object.entries(HANDELINGEN).map(([pad, h]) => [pad, {
  capability: pad, classificatie: pad.startsWith('/api/overheid') ? 'intern' : 'persoonsgegeven', streefstand: h.streefstand, veroorzaakt: h.doet,
  nooit: NOOIT.concat(['GELD_BEWEGEN', 'RECHT_VERLENEN', 'UITGAANDE_AANROEP'].filter(w => !h.doet.includes(w) && !(w === 'UITGAANDE_AANROEP' && h.doet.includes('GELD_BEWEGEN')))),
  voorwaarden: [h.wie], gevolgen: h.gevolgen, onzeker: [], raakt: { objecten: h.raakt },
  herstel: { bron: 'HERSTELPROEF.json', reden: 'niet verklaard maar gemeten' },
  nagekeken: 'Claude, 2027-01-02: route en kern gelezen, de collecties komen uit IDEMPROEF.json; niet door een mens nagelezen' }]));

module.exports = { DAGELIJKS };
