/* De bestaande basiscomponenten van Payroll. Validatie en wijzigingen van
   sectorcomponenten blijven bij componenten.js; sleutels en regels blijven gelijk. */
'use strict';
const BASIS = [
  { sleutel: 'basissalaris', naam: 'Basissalaris', soort: 'bruto', belast: true,
    grondslagen: ['loonheffing', 'premies', 'zvw'], pensioengevend: true, vakantiegeldgevend: true,
    invoerbron: 'contract', goedkeuring: 'geen', grootboek: '4000' },
  { sleutel: 'gewerkte_uren', naam: 'Gewerkte uren', soort: 'bruto', belast: true,
    grondslagen: ['loonheffing', 'premies', 'zvw'], pensioengevend: true, vakantiegeldgevend: true,
    invoerbron: 'klok', goedkeuring: 'manager', grootboek: '4000' },
  { sleutel: 'overuren_125', naam: 'Overuren 125%', soort: 'bruto', belast: true,
    grondslagen: ['loonheffing', 'premies', 'zvw'], pensioengevend: false, vakantiegeldgevend: true,
    invoerbron: 'klok', goedkeuring: 'manager', grootboek: '4010' },
  { sleutel: 'nachttoeslag', naam: 'Nachttoeslag', soort: 'bruto', belast: true,
    grondslagen: ['loonheffing', 'premies', 'zvw'], pensioengevend: false, vakantiegeldgevend: true,
    invoerbron: 'klok', goedkeuring: 'manager', grootboek: '4011' },
  /* Vakantiegeld is BIJZONDER loon: het hoort niet bij deze maand. Zonder die
     vlag wordt het meeherleid naar een jaarloon -- maal twaalf -- en jaagt een
     enkele uitbetaling de hele strook een schijf omhoog. Zie loonheffing.js. */
  { sleutel: 'vakantiegeld', naam: 'Vakantiegeld', soort: 'bruto', belast: true, bijzonder: true,
    grondslagen: ['loonheffing', 'premies', 'zvw'], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'motor', goedkeuring: 'geen', grootboek: '4020' },
  /* Loondoorbetaling bij verzuim: ziekte, zwangerschap, zorgverlof. Een eigen
     component en niet "minder basissalaris", want op de strook hoort te staan
     WAAROM er een ander bedrag staat. Het percentage komt uit de verlofsoort
     (kern/payroll/verzuim.js), niet van hier -- deze rij zegt wat het IS. */
  { sleutel: 'loondoorbetaling', naam: 'Loondoorbetaling bij verzuim', soort: 'bruto', belast: true,
    grondslagen: ['loonheffing', 'premies', 'zvw'], pensioengevend: true, vakantiegeldgevend: true,
    invoerbron: 'motor', goedkeuring: 'geen', grootboek: '4050' },
  { sleutel: 'fooi', naam: 'Fooi', soort: 'bruto', belast: true,
    grondslagen: ['loonheffing'], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'handmatig', goedkeuring: 'manager', grootboek: '4030' },
  { sleutel: 'pensioen_werknemer', naam: 'Pensioen (werknemersdeel)', soort: 'inhouding', belast: false,
    grondslagen: [], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'motor', goedkeuring: 'geen', grootboek: '4100' },
  { sleutel: 'loonbeslag', naam: 'Loonbeslag', soort: 'inhouding', belast: false,
    grondslagen: [], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'handmatig', goedkeuring: 'administrateur', grootboek: '4110' },
  { sleutel: 'kilometervergoeding', naam: 'Kilometervergoeding', soort: 'netto', belast: false,
    grondslagen: [], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'handmatig', goedkeuring: 'manager', grootboek: '4200' },
  { sleutel: 'maaltijdinhouding', naam: 'Maaltijdinhouding', soort: 'netto', belast: false,
    grondslagen: [], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'handmatig', goedkeuring: 'manager', grootboek: '4210' },
  { sleutel: 'werkgeverslasten', naam: 'Werkgeverslasten', soort: 'werkgever', belast: false,
    grondslagen: [], pensioengevend: false, vakantiegeldgevend: false,
    invoerbron: 'motor', goedkeuring: 'geen', grootboek: '4300' }
];
module.exports = { BASIS };
