/* Het oefenbedrijf: de soorten zaken, het nieuws en de reclame. De regels staan
   in ./oefenbedrijf.js. De getallen zijn oefengetallen van RTG en zeggen niets
   over een echte zaak; het btw-tarief komt uit de tabel van het huis. */
'use strict';
const TARIEVEN = require('./fiscaal/landen').LANDEN.NL.tarieven;
const SOORTEN = { __proto__: null,
  lunchroom: { naam: 'Lunchroom', wat: 'broodje', meer: 'broodjes', btw: 'eten', bederft: true,
    startCenten: 200000, prijs: 600, inkoop: 180, klanten: 300, perUur: 10, loon: 1700, vast: 35000,
    over: 'Je verkoopt verse broodjes. Wat aan het eind van de week over is, gooi je weg.' },
  webwinkel: { naam: 'Webwinkel in T-shirts', wat: 'T-shirt', meer: 'T-shirts', btw: 'standaard', bederft: false,
    startCenten: 150000, prijs: 2420, inkoop: 900, klanten: 60, perUur: 4, loon: 1700, vast: 20000,
    over: 'Je koopt T-shirts in en verstuurt ze zelf. Wat overblijft, ligt volgende week nog op de plank.' },
  reparatie: { naam: 'Telefoonreparatie', wat: 'reparatie', meer: 'reparaties', btw: 'standaard', bederft: false,
    startCenten: 200000, prijs: 4840, inkoop: 1000, klanten: 40, perUur: 1, loon: 1700, vast: 30000,
    over: 'Je repareert telefoons. Voor elke reparatie heb je een set onderdelen en een uur werk nodig.' }
};
const NIEUWS = { __proto__: null,
  regen: { naam: 'Regenweek', tekst: 'Het regent de hele week. Er komt een kwart minder klanten.', klanten: 0.75 },
  feest: { naam: 'Feest in de buurt', tekst: 'Er is feest in de buurt. Er komen 30 procent meer klanten.', klanten: 1.3 },
  duur: { naam: 'Inkoop duurder', tekst: 'Je leverancier vraagt deze week 20 procent meer.', inkoop: 1.2 },
  ziek: { naam: 'Iemand is ziek', tekst: 'Een medewerker is ziek. Van de uren die je inroostert, vallen er 10 uit. Je betaalt ze wel door.', urenWeg: 10 },
  kapot: { naam: 'Iets gaat kapot', tekst: 'Er is een apparaat kapot. De reparatie kost 150 euro.', extra: 15000 }
};
const RECLAME = { __proto__: null, geen: { naam: 'Geen reclame', centen: 0, klanten: 1 },
  flyers: { naam: 'Flyers', centen: 2500, klanten: 1.1 }, actie: { naam: 'Grote actie', centen: 10000, klanten: 1.25 } };
const euro = (c) => '€ ' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
module.exports = { TARIEVEN, SOORTEN, NIEUWS, RECLAME, euro };
