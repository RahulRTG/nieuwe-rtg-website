/* API-routes die bewust nooit achter een functieschakelaar staan.

   Dit is de herstel- en rechtenlaag: de eigenaar moet de kast kunnen bereiken,
   monitoring moet een eerlijke stand blijven geven en wettelijke privacyknoppen
   mogen niet door RTG worden uitgezet. Zowel de statische dekkingsmeting als de
   live code-inventaris lezen deze ene lijst. */
'use strict';

const REDENEN = [
  ['/api/webhooks/storingen', 'HMAC-beveiligde storingenontvangst blijft bereikbaar wanneer functies uitstaan; de ontvangst heeft een eigen rem en opslagpoort'],
  ['/api/techniek', 'het techniekbord zelf: de herstelknoppen mogen niet achter een knop'],
  ['/api/boardroom', 'de schakelkast zelf: anders sluit de eigenaar zichzelf buiten'],
  ['/api/health', 'de gezondheidscheck moet altijd antwoorden voor externe bewaking'],
  ['/api/ready', 'de startsignalering van de load balancer moet altijd antwoorden'],
  ['/api/rtc/stand', 'de afgeleide TURN-relaystand moet altijd antwoorden voor bewaking en de smoke na uitrol; uitzetten zou bellen niet sluiten maar alleen het zicht erop wegnemen (bellen zelf zet RTG_RTC_UIT dicht)'],
  ['/api/privacy', 'inzage, export en verwijdering zijn AVG-rechten en niet uitschakelbaar'],
  ['/api/bezwaar', 'bezwaar tegen een besluit over je eigen inhoud is een recht en moet altijd kunnen'],
  ['/api/mijn/aanmelding', 'wie iets aanvroeg, mag altijd zien hoe het daarmee staat'],
  ['/api/toestemming', 'toestemming intrekken is een recht en niet uitschakelbaar'],
  ['/api/inzagekaart', 'zien wie in uw gegevens keek is hetzelfde AVG-recht; een knop die dat dichtzet hoort niet te bestaan'],
  ['/api/toestel/meting', 'de toestelsleutel wordt door het lid zelf ingetrokken'],
  /* De ledenkant van de isolatiemodus. NIET het bredere `/api/isolatie`: het
     kantoorpad valt al onder /api/techniek hierboven, en een toekomstige
     /api/isolatie/<iets anders> hoort een eigen besluit te vragen in plaats van
     er gratis onder te vallen -- een te brede prefix is precies de sluipweg die
     dit gat maakte. */
  ['/api/isolatie/mijn', 'de uitgang van de stand zelf: een lid dat zichzelf heeft dichtgezet moet er ' +
    'langs de ceremonie weer uit kunnen, en een schakelaar daarop is een val'],
  /* MIJN RTG (MIJNRTG.md). Vier prefixen en geen blanco '/api/mijn': een blanco
     regel zou ook toekomstige routes onder dat pad meenemen die GEEN recht zijn,
     en dan is de uitzondering een achterdeur in plaats van een besluit. */
  ['/api/mijn/gegevens', 'wat RTG van u weet inzien is hetzelfde AVG-recht als /api/inzagekaart'],
  ['/api/mijn/post', 'de commerciele opt-in is toestemming, en toestemming intrekken is een recht'],
  ['/api/mijn/tweefactor', 'uw tweede factor aanzetten is uw eigen beveiliging; een knop waarmee RTG hem uitzet helpt alleen een aanvaller'],
  ['/api/mijn/sessies', 'een gekaapte sessie zelf kunnen sluiten is een noodrem en geen product'],
  ['/api/mijn/herstelkanaal', 'idem: het kanaal waarmee u zichzelf terugkrijgt hoort niet uitschakelbaar te zijn'],
  ['/api/mijn/toestel', 'de toestelbinding is dezelfde eigen beveiliging als /api/toestel/meting hierboven'],
  /* Zeven exacte rechten, geen vrijstelling voor toekomstige onderpaden.
     Aanbod en tekenen zijn instroom onder tg-aanmeld. Dezelfde begrenzing
     staat in platformregister/bediening-recht.js; zie AFSPRAAK.md par. 14.2. */
  ['/api/mijn/abonnement', 'een schakelaar op zien en opzeggen houdt een lid in een contract dat hij niet meer wil; ' +
    'dat is geen dienst die je uitzet maar de andere kant van een afspraak', { exact: true }],
  ['/api/mijn/abonnement/opzegvoorbeeld', 'een lid moet de gevolgen van zijn eigen opzegging kunnen lezen', { exact: true }],
  ['/api/mijn/abonnement/opzeggen', 'wie zich mag verbinden mag zich losmaken', { exact: true }],
  ['/api/mijn/abonnement/automatisch/betalen', 'de eigen getekende verplichting betalen mag niet afhangen van nieuwe instroom', { exact: true }],
  ['/api/mijn/abonnement/automatisch/herstel', 'een bestaande betaling controleren en herstellen blijft bereikbaar', { exact: true }],
  ['/api/mijn/abonnement/automatisch/intrekken', 'een eigen voorstel veilig intrekken voorkomt vastzitten bij gesloten instroom', { exact: true }],
  ['/api/mijn/abonnement/automatisch/stand', 'de eigen overeenkomst en betaalstand inzien blijft bereikbaar', { exact: true }],
  /* Zelf gast worden (besluit C5): dezelfde afweging, en ook hier staat hij in
     kern/platformregister/bediening-recht.js met dezelfde reden. */
  ['/api/mijn/pas/gast', 'een schakelaar op zelf gast worden houdt een lid vast aan een pas die hij niet meer wil'],
  ['/api/metrics', 'de meetlijn mag bij een incident niet blind worden gemaakt'],
  /* HET RUILLOKET VAN DE STROOMTICKETS (opzet/stroomtoegang.js, kern/sessiestroom.js).
     Het opent zelf niets: het ruilt een sessie in de kop voor een ticket, en de
     deur die het ticket opent heeft haar eigen schakelaar (kern-live voor
     /api/stream, en zo per stroom). Een knop hier zou ALLE live-stromen van alle
     soorten tegelijk dichtzetten -- ook die van het kantoor en de eigenaar, die
     hun stroom in onderhoud juist nodig hebben (middleware/remmen.js). */
  ['/api/stroom/ticket', 'het ruilloket van sessie naar stroomticket opent zelf niets; elke stroomdeur erachter ' +
    'heeft haar eigen schakelaar, en een knop hier zou alle stromen tegelijk dichtzetten, ook die van kantoor en eigenaar'],
  ['/api/cluster', 'de clusterlaag bestuurt instances en blijft buiten een instance-schakelaar'],
  ['/api/sat', 'de satellietping voorkomt dat een zaakdoos gezond verkeer als offline leest'],
  ['/api/test', 'de testhaak bestaat alleen in demostand en is geen productdienst'],
  /* DE ZWARE POORT EN HET HERSTEL VAN HET EIGENAARSACCOUNT (EIGENAAR.md).
     Deze horen NIET aan een functieschakelaar: het zijn de sloten op de
     bediening zelf. Een schakelaar die de bevestiging van een
     eigendomsoverdracht kan uitzetten, is de eerste knop waar iemand die
     binnen is naar zoekt. De herstelWEG is wel schakelbaar (functie
     `eigenaarherstel`) -- dat is een uitgang en geen slot. */
  ['/api/techniek/bevestig/opties', 'het loket dat een zware bevestiging start; uitschakelbaar maken zou de bevestiging zelf uitschakelbaar maken'],
  ['/api/office/boardroom/bevestig/opties', 'hetzelfde loket achter de boardroomdeur, en om dezelfde reden geen schakelaar'],
  ['/api/techniek/herstel', 'het inrichten, aflezen en AFBREKEN van een herstelquorum is bediening: afbreken moet altijd kunnen, ook als het huis half uitstaat'],
  /* DE TOESTELREKENLAAG (TOESTEL.md par. 10). Geen API-route, dus de
     functiepoort (middleware/functieschakelaars.js) raakt haar niet: een
     functie met dit pad zou een knop in de boardroom zijn die niets tegenhoudt.
     De echte uitknop is er wel en staat standaard UIT: zonder sleutel in
     public/shared/toestel/sleutels.js en zonder uitgerold manifest laadt geen
     toestel iets. Een boardroomschakelaar is een stap weg en vraagt dat de
     functiepoort ook /toestel afdwingt. */
  /* DE MEDIALEVERING (AUTHORITY.md B4). Net als /toestel geen API-route, dus
     een functieschakelaar zou niets tegenhouden. Wie wat mag zien beslist niet
     een knop maar server/media/toegang.js: alleen verklaard openbaar beeld via
     /media/:naam, al het andere via een kort geldige link die een domeinroute
     na haar eigen poort zet. Zelfde reden in kern/platformregister/bediening.js. */
  ['/media', 'de levering zelf is geen functie: de toegang staat in server/media/toegang.js (fail-closed), en wat je met media mag staat in de functies die ze maken en tonen'],
  ['/toestel', 'de afgesloten rekencel en haar ondertekende artefacten; uit zolang er geen modelsleutel en geen manifest is, en een schakelaar hier zou door de functiepoort (alleen /api) niet worden afgedwongen']
];

const BUITEN = new Map(REDENEN);
function redenVoor(pad) {
  for (const [prefix, reden, opties] of REDENEN)
    if (pad === prefix || !opties?.exact && pad.startsWith(prefix + '/')) return reden;
  return null;
}

module.exports = { BUITEN, redenVoor };
