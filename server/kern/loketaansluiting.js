/* IS DIT LOKET ECHT? RTG is de overheid niet. Zonder aangesloten instantie
   komt een aangifte, inschrijving of melding nergens aan, en dan nemen we hem
   ook niet aan: het lid krijgt de weg naar de instantie zelf.

   Het rijksloket bestaat alleen in Magnaat Test (kern/demostand.js). Het
   gemeenteloket werkt zodra er een gemeente is aangesloten. */
'use strict';
const { demoAan } = require('./demostand');

const INSTANTIES = [
  { naam: 'MijnOverheid', wat: 'Je post van de overheid en je persoonlijke gegevens', url: 'https://mijn.overheid.nl' },
  { naam: 'Belastingdienst', wat: 'Aangifte doen, een aanslag bekijken of betalen', url: 'https://www.belastingdienst.nl' },
  { naam: 'Dienst Toeslagen', wat: 'Zorgtoeslag, huurtoeslag en kindgebonden budget', url: 'https://www.toeslagen.nl' },
  { naam: 'RDW', wat: 'Kenteken en APK controleren, een voertuig schorsen, rijbewijsgegevens', url: 'https://www.rdw.nl' },
  { naam: 'KVK', wat: 'Een onderneming inschrijven of een uittreksel opvragen', url: 'https://www.kvk.nl' },
  { naam: 'UWV', wat: 'Een WW-uitkering aanvragen', url: 'https://www.uwv.nl' },
  { naam: 'SVB', wat: 'AOW en kinderbijslag', url: 'https://www.svb.nl' },
  { naam: 'Waterschappen', wat: 'Zoek jouw waterschap voor belasting en meldingen', url: 'https://www.waterschappen.nl' },
  { naam: 'Officiële bekendmakingen', wat: 'Besluiten en vergunningen bij jou in de buurt', url: 'https://www.officielebekendmakingen.nl' }
];
const RIJK_DICHT = 'RTG is niet aangesloten op de overheid en neemt dit dus niet aan. Regel het bij de instantie zelf.';
const GEMEENTE_DICHT = 'Er is nog geen gemeente aangesloten bij RTG, dus dit komt nergens aan. Neem zelf contact op met je gemeente.';

const rijkPoort = (req, res, next) => demoAan() ? next()
  : res.status(409).json({ error: RIJK_DICHT, aangesloten: false, instanties: INSTANTIES });
const gemeentePoort = gemeente => (req, res, next) => gemeente.aangesloten() ? next()
  : res.status(409).json({ error: GEMEENTE_DICHT, aangesloten: false });

module.exports = { rijkPoort, gemeentePoort, rijkAangesloten: demoAan, INSTANTIES, GEMEENTE_DICHT };
