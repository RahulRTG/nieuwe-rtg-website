/* Vastgelegde vertrouwenszones en uitgangspunten voor terugval. De registratie
   van oefeningen en de noodkaart gebruiken dezelfde beleidsbron. */
'use strict';

/* De vertrouwenszones. Dit is geen firewall -- die hoort in de infrastructuur
   en niet in een applicatie -- maar wel de VASTGELEGDE indeling waar die
   firewall naar hoort te luisteren, met per zone wat er nooit rechtstreeks bij
   mag. De vloot (server/vloot.js) draait de domeinen al als losse processen;
   dit zegt welke van die processen elkaar zouden mogen zien. */
const ZONES = [
  { zone: 'publiek', wat: 'de leden- en bewonersapps', paden: ['/api/stad/bewoner', '/api/stad/melding', '/api/stad/raadpleging'],
    nooit: 'rechtstreeks bij sensorinname, verkeers- of energieregie' },
  { zone: 'sensorinname', wat: 'de Stadsdoos-poorten', paden: ['/api/stad/doos/'],
    nooit: 'iets anders dan metingen en hartslagen; een apparaatsleutel opent nergens anders een deur' },
  { zone: 'stadsregie', wat: 'de boardroom: scenario, regimes, energie-opdrachten', paden: ['/api/office/stad', '/api/office/weefsel'],
    nooit: 'bereikbaar zonder kantoorinlog, en nooit vanaf het publieke net' },
  { zone: 'hulpdiensten', wat: 'meldkamer en rampbeeld', paden: ['/api/office/rampbeeld', '/api/supplier/hulpdienst'],
    nooit: 'afhankelijk van de stadsregie: de meldkamer draait door als de stad plat ligt' },
  { zone: 'geld', wat: 'RTG Pay en de bank', paden: ['/api/pay', '/api/bank'],
    nooit: 'aan te sturen vanuit een stadsroute of een sensormelding' }
];

/* De systemen die een terugvalstand HOREN te hebben. De lijst hangt aan de
   objectsoorten van het register, zodat hij meegroeit met wat de stad heeft
   in plaats van een losse opsomming te blijven. */
const STANDAARD = {
  verkeerslicht: { terugval: 'knippert geel; de kruising werkt als voorrangskruising',
    lokaal: 'handkast in de regelkast naast de mast (sleutel bij de wegbeheerder)',
    papier: 'noodmap Verkeer, tabblad 3' },
  gemaal: { terugval: 'draait autonoom door op de lokale vlotterschakelaar',
    lokaal: 'schakelkast in het gemaalgebouw; handbediening met de rode knop',
    papier: 'noodmap Water, tabblad 1' },
  brug: { terugval: 'blijft in de laatste veilige stand staan (dicht voor het wegverkeer)',
    lokaal: 'bediening in het brugwachtershuis; handslinger in de kast',
    papier: 'noodmap Verkeer, tabblad 5' },
  transformator: { terugval: 'valt terug op het net van de netbeheerder; onze regie doet niets meer',
    lokaal: 'alleen door de netbeheerder; wij hebben hier geen knop',
    papier: 'contactblad Netbeheer' },
  lantaarn: { terugval: 'brandt op het vaste schema van de schemerschakelaar',
    lokaal: 'groepenkast per straat', papier: 'noodmap Openbare ruimte, tabblad 2' },
  laadpaal: { terugval: 'blijft laden op het basisvermogen; geen sturing meer',
    lokaal: 'stekker eruit', papier: 'noodmap Energie, tabblad 4' }
};

module.exports = { ZONES, STANDAARD };
