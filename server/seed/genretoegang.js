/* De toegangsklassen van het genreregister. De genrekeuze, vergunningen
   en menselijke aftekening blijven bij hun bestaande eigenaren. */
'use strict';
/* ---- DE TOEGANGSSTANDEN ----

   Wie mag dit genre aanvragen? Vijf standen, en een genre heeft er precies een.

   Hiervoor was het antwoord een tweede lijst in kern/aanmeldingen/bedrijf.js:
   31 met de hand overgetypte namen, en `GENRES.includes(type) ? type : 'zzp'`
   voor de rest. Die stille omzetting is de reden dat dit veld bestaat. Een
   genre dat niet openstaat hoort "niet beschikbaar" te zeggen -- niet iets
   anders te worden. Een ondernemer die om een juwelier vraagt en een zzp-zaak
   krijgt, merkt dat pas als de verkeerde tools op zijn scherm staan.

   'binnenkort' is geen belofte met een datum, en zo hoort hij ook niet te
   klinken: het genre bestaat in het register (een zaak kan hem dragen, de
   sectorlaag kent hem), alleen de aanvraagweg staat nog niet open. */
const TOEGANG = {
  open: { mag: true,
    uitleg: 'Iedereen kan een zaak in dit genre aanvragen.' },
  /* STOND DICHT TOT DE BEWIJSSTAP ER WAS, EN STAAT NU OPEN. Deze acht genres
     (ziekenhuis, apotheek, kinderopvang, beveiliging en hun buren) mochten niet
     open met een `bewijsNodig`-vlag die niemand handhaafde -- dat is een open
     deur met een bordje ernaast.

     Die stap bestaat nu: de aanvraag komt binnen met `bewijsNodig` op de
     aanmelding (kern/aanmeldingen/bedrijf.js), en kern/aanmeldingen/bewijs.js
     houdt de provisioning tegen tot een MENS het stuk heeft gezien en
     afgetekend. De vlag doet dus werk, en daarom mag de deur open. */
  bewijs: { mag: true, bewijsNodig: true,
    uitleg: 'Aanvragen kan. RTG vraagt bewijs (vergunning, inschrijving of diploma) voordat de zaak live gaat; een medewerker beoordeelt dat stuk.' },
  uitnodiging: { mag: false, opUitnodiging: true,
    uitleg: 'Dit genre gaat alleen op uitnodiging van RTG open.' },
  intern: { mag: false,
    uitleg: 'Dit genre hoort bij de wereld zelf en wordt niet door een partner aangevraagd.' },
  /* HUIS is strenger dan INTERN, en het verschil is er een van AANTAL. Een
     gemeente is intern (RTG sluit er zoveel aan als er gemeenten zijn, via
     kern/instelling.js). Een genre op 'huis' is een rechtspersoon van RTG zelf
     waarvan er precies EEN bestaat -- de RTFoundation -- en die wordt niet
     aangesloten maar aangemaakt, op zijn eigen weg met zijn eigen grendel.
     Stond hij op 'intern', dan zou de instellingsweg hem in zijn lijst zetten
     en kon iemand er een tweede stichting naast maken. Twee posities waar
     giften kunnen landen is precies wat niet mag. */
  huis: { mag: false,
    uitleg: 'Dit genre is een rechtspersoon van RTG zelf. Er bestaat er precies een, en die wordt niet aangevraagd of aangesloten.' },
  binnenkort: { mag: false,
    uitleg: 'Dit genre staat in het register, maar de aanvraagweg is nog niet open.' }
};

module.exports = { TOEGANG };
