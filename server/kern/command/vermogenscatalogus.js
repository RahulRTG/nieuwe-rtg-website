/* De vermogens op de gezondheidskaart. De eigenaar vermogens.js controleert
   categorieen, afhankelijkheden en alarmen en weigert een ongeldige kaart. */
'use strict';
const VERMOGENS = [
  { id: 'bereikbaar', naam: 'Bereikbaar', laag: 'fundament', leuntOp: [],
    mens: 'Het platform antwoordt.',
    waarvoor: 'Staat dit niet, dan doet niets het -- ook niet wat hieronder groen staat.',
    categorieen: [], bronnen: ['sonde', 'slo'], proefHoudbaarUren: 6,
    alarmen: ['doel-gezakt', 'budget-bijna-op', 'niets-van-buiten', 'sonde-storing'] },

  { id: 'binnenkomen', naam: 'Binnenkomen', laag: 'fundament', leuntOp: ['bereikbaar'],
    mens: 'Mensen kunnen inloggen en zijn wie ze zeggen.',
    waarvoor: 'Inloggen, sleutels, SSO, het paspoort en de identiteitskluis.',
    categorieen: ['Toegang en identiteit', 'Identiteit en veiligheid'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'betalen', naam: 'Betalen', laag: 'dienst', leuntOp: ['binnenkomen'],
    mens: 'Geld komt binnen en gaat de goede kant op.',
    waarvoor: 'De rekening, de wallet, SEPA, incasso, de kaart en de verificatie eromheen.',
    categorieen: ['Betalen & verificatie', 'Geld'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'leden', naam: 'De ledenkant', laag: 'dienst', leuntOp: ['binnenkomen'],
    mens: 'Leden kunnen boeken, bestellen en hun diensten gebruiken.',
    waarvoor: 'De RTG-app, de diensten eronder, de genres, het gezelschap.',
    categorieen: ['Leden (RTG-app)', 'Diensten (leden)', 'Genres & diensten', 'Cultuur en gezelschap'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'sociaal', naam: 'Het sociale', laag: 'dienst', leuntOp: ['binnenkomen'],
    mens: 'Mensen bereiken elkaar.',
    waarvoor: 'De Salon, ontmoetingen, de sociale laag en de familiekoppeling.',
    categorieen: ['Sociaal (De Salon)'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'apps', naam: 'De eigen apps', laag: 'dienst', leuntOp: ['binnenkomen'],
    mens: 'De eigen apps en de winkel doen het.',
    waarvoor: 'Spelen, podium, media, mall, bestanden, notities.',
    categorieen: ['Eigen apps', 'Winkel en media'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'zaken', naam: 'De zakenkant', laag: 'dienst', leuntOp: ['binnenkomen', 'betalen'],
    mens: 'Partners en personeel kunnen werken.',
    waarvoor: 'De kassa, de zaak-app, personeel, payroll en werving.',
    /* Festival hoort bij de zakenkant: terrein en diensten zijn werk van een
       zaak, en het gastzicht is een venster daarop. */
    categorieen: ['Partners (leveranciers)', 'Werk (zaken en personeel)', 'Personeel & integraties', 'Festival'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'foundation', naam: 'De RTFoundation', laag: 'dienst', leuntOp: ['binnenkomen'],
    mens: 'De stichting draait.',
    waarvoor: 'Het RTF-kantoor, de school, het lab en het levend laboratorium.',
    categorieen: ['RTFoundation'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24 },

  { id: 'kantoor', naam: 'Het kantoor', laag: 'dienst', leuntOp: ['binnenkomen'],
    mens: 'Wij kunnen bij onze eigen bediening.',
    waarvoor: 'De backoffice, RTG Command zelf, de bedrijven- en tenantlaag.',
    categorieen: ['RTG-Backoffice'],
    bronnen: ['meting', 'schakelaars'], proefHoudbaarUren: 24,
    alarmen: ['canary-teruggerold'] },

  { id: 'gegevens', naam: 'De gegevens', laag: 'fundament', leuntOp: [],
    mens: 'De gegevens hangen aan elkaar.',
    waarvoor: 'Wezen, dubbele sleutels, verwijzingen die nergens aankomen.',
    categorieen: [], bronnen: ['kwaliteit'], proefHoudbaarUren: 24,
    alarmen: ['gegevens-kapot'] },

  { id: 'sporen', naam: 'De sporen', laag: 'fundament', leuntOp: [],
    mens: 'Wat er gebeurde is achteraf terug te lezen.',
    waarvoor: 'De hashketen van het journaal van RTG Command.',
    categorieen: [], bronnen: ['journaal'], proefHoudbaarUren: 24,
    alarmen: ['journaal-gebroken'] },

  { id: 'bewaren', naam: 'Het bewaren', laag: 'fundament', leuntOp: [],
    mens: 'Er staat een back-up, en er zit iets in.',
    waarvoor: 'De dagback-up: de marker van de schrijver, de bestanden, db.json.',
    categorieen: [], bronnen: ['backup'], proefHoudbaarUren: 30 * 24,
    /* HET PLAFOND. Dit komt niet op `bewezen`, ook niet na een controleronde:
       backupstand.js kijkt na of de bestanden er zijn en of db.json opent, en
       dat is geen terugzetproef -- die bestaat platformbreed niet (zie
       kern/tenant/bewijs-sla.js). Het staat hier en niet bij de bron, zodat er
       een plek is waar het weggaat op de dag dat die proef er wel is. */
    graadPlafond: 'gemeten' }
];
module.exports = { VERMOGENS };
