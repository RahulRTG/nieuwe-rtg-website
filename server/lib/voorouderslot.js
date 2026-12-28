/* HET VOOROUDERSLOT: een naam uit een verzoek vindt alleen wat er echt staat.

   WAAR HET OM GAAT. Dit huis gebruikt gewone objecten als kaart: `kaart[naam]`.
   Zo'n object heeft naast zijn eigen vakken een voorouder die ELK object in dit
   proces deelt. Een paar namen vinden die voorouder, of een functie die eraan
   hangt, in plaats van een eigen vak. Dan lijkt er een rij te bestaan die
   niemand heeft aangelegd, en wat een route daarop zet staat niet bij die ene
   rij maar bij iedereen, tot de herstart.

   WAAROM HIER EN NIET PER REGEL. `eigenVeld` (kern/util.js) is het antwoord per
   opzoeking en blijft de regel. Maar er wordt op honderden plekken met een
   meegestuurde naam gezocht, en een vergeten plek is er een te veel. Dit slot
   geldt voor het hele proces, dus ook voor de plek die nog geschreven moet
   worden. Het staat in server.js vóór er een andere module geladen is.

   WAT HET DOET, twee dingen:

     1. De oude doorgang van een object naar zijn voorouder is weg. Node biedt
        precies dit zelf aan (--disable-proto=delete); hier staat het in de
        code, zodat het niet afhangt van hoe iemand de server start. De
        schrijfwijze `{ __proto__: null }` is taal en geen doorgang, en werkt.
        db/audit-vorm.js legt de basis van de taal naast een verse kopie en
        weet dat deze ene naam weg hoort te zijn.
     2. Aan de gedeelde voorouder komt niets bij en er gaat niets af, en de
        functies die eraan hangen (met wat er op `Object` zelf staat) zijn
        bevroren: daar valt ook niets te vervangen. Wie het toch probeert krijgt
        een fout in zijn eigen verzoek (en in een bestand zonder 'use strict'
        gebeurt er niets). De volgende bezoeker merkt er niets van, en de
        storingswachter telt zo'n fout niet mee (middleware/functieschakelaars.js).

   WAT HET NIET DOET. De voorouder zelf is verzegeld en niet bevroren: anders kon
   geen enkel object nog een eigen `toString` krijgen. En een naam als
   `constructor` vindt nog steeds een functie in plaats van niets; een plek die
   daarop kan stuiten hoort eigenVeld te gebruiken.

   EEN METER DIE Object.assign INWIKKELT om te zien wie wat op de kern zet
   (scripts/lib/routeherkomst.js) sluit zelf, nadat hij de zijne terugzette.

   Gemeten op 28 december 2026: opzoeken, kopieren, JSON heen en terug, sorteren
   en lopen over 200.000 rijen kost met en zonder dit slot hetzelfde. */
'use strict';

function sluit() {
  delete Object.prototype.__proto__;
  for (const naam of Object.getOwnPropertyNames(Object.prototype)) {
    const waarde = Object.prototype[naam];
    if (typeof waarde === 'function') Object.freeze(waarde);
  }
  Object.seal(Object.prototype);
}

module.exports = { sluit };
