/* App-gids voor belasting, rechtspraak en publieke loketten. */
const G = require('./entry');
module.exports = {
  '/apps/belastingkantoor.html': G('Het belastingkantoor: de inspecteurskant van de belastingtool.',
    ['Bekijk aangiften en aanslagen', 'Controleer en keur goed of af', 'Beantwoord vragen van ondernemers'],
    'Duidelijk uitleggen waarom iets niet klopt, scheelt drie brieven heen en weer.'),
  '/apps/rechtbank.html': G('De Rechtspraak (griffie): zaken, zittingen en uitspraken.',
    ['Beheer de rol en de zittingen', 'Verwerk stukken van partijen', 'Publiceer uitspraken'],
    'Een nette griffie is het halve vonnis: orde in de stukken, rust in de zaal.'),
  '/apps/gemeente.html': G('RTG Gemeente: het loket van een aangesloten gemeente voor inwoners.',
    ['Regel documenten en aanvragen', 'Meld iets in de openbare ruimte', 'Volg de status van je zaak'],
    'Alles wat hier kan, hoeft niet meer aan een balie; en de status is altijd eerlijk.'),
  '/apps/gemeenteloket.html': G('Het gemeente-loket: de medewerkerskant van de gemeente.',
    ['Behandel aanvragen van inwoners', 'Zet zaken door naar de buitendienst', 'Koppel de status terug'],
    'De inwoner ziet letterlijk de status die jij zet; houd hem actueel.'),
  '/apps/gemeentepda.html': G('De gemeente-PDA: de buitendienst op straat.',
    ['Pak meldingen op in de wijk', 'Leg vast met foto en plek', 'Meld af als het klaar is'],
    'Een foto bij de afmelding maakt het loket en de melder allebei blij.'),
  '/apps/overheid.html': G('De Overheid: de weg naar de juiste landelijke instantie.',
    ['Zie welke instantie waarover gaat', 'Ga rechtstreeks naar de officiële site', 'Regel het daar met je eigen inlog'],
    'RTG is niet aangesloten op de overheid en neemt dus geen aangifte of aanvraag voor je aan.'),
  '/apps/overheidspda.html': G('De overheids-PDA: de ambtenaar in het veld.',
    ['Bekijk je werkvoorraad', 'Handel zaken op locatie af', 'Leg vast voor het dossier'],
    'Het dossier is het geheugen van de overheid; schrijf voor je opvolger.'),
  '/apps/rijksloket.html': G('Het Rijks-loket: de ambtenarenkant van de landelijke overheid.',
    ['Behandel aanvragen en berichten', 'Werk dossiers bij', 'Koppel besluiten netjes terug'],
    'Een besluit in gewone taal is ook een besluit; liever begrijpelijk dan deftig.')
};
