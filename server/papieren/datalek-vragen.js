/* De bestaande rolvragen voor het datalek-draaiboek. Dit registreert de
   antwoorden van verantwoordelijke mensen en besluit of meldt zelf niets. */
'use strict';
module.exports = [
  // ---------- het datalek-draaiboek: wie doet wat ----------
  { id: 'rolBeslisser', groep: 'Bij een datalek', veld: 'rolBeslisser', soort: 'tekst', min: 6,
    vraag: 'Wie beslist bij een datalek of er gemeld wordt bij de toezichthouder, en hoe is die persoon buiten kantooruren bereikbaar?',
    waarom: 'De klok van 72 uur begint te lopen zodra iemand het lek ontdekt, niet zodra het uitkomt. Als op zondagavond niemand weet wie mag beslissen, is die klok al aan het tikken terwijl u zoekt.',
    voorbeeld: 'Naam Achternaam, 06-12345678, ook buiten kantooruren' },

  { id: 'rolTechniek', groep: 'Bij een datalek', veld: 'rolTechniek', soort: 'tekst', min: 6,
    vraag: 'Wie dicht bij een datalek het technische gat, en hoe is die bereikbaar?',
    waarom: 'Melden is de ene helft; het lek dicht krijgen is de andere. Die twee zijn zelden dezelfde persoon en moeten allebei bereikbaar zijn.',
    voorbeeld: 'Naam Achternaam, 06-12345678' },

  { id: 'rolCommunicatie', groep: 'Bij een datalek', veld: 'rolCommunicatie', soort: 'tekst', min: 6,
    vraag: 'Wie schrijft en verstuurt het bericht aan de leden als die geïnformeerd moeten worden?',
    waarom: 'Bij hoog risico moeten de betrokkenen zelf worden geïnformeerd, in gewone taal. Dat is werk dat iemand vooraf toegewezen moet krijgen, niet iets wat je op het moment zelf verdeelt.',
    voorbeeld: 'Naam Achternaam, 06-12345678' },

  { id: 'rolJurist', groep: 'Bij een datalek', veld: 'rolJurist', soort: 'tekst', min: 6,
    vraag: 'Welke jurist of DPO wordt bij een datalek gebeld, en op welk nummer?',
    waarom: 'De afweging of iets meldplichtig is, is juridisch. Die wilt u niet op het moment zelf zelf maken, en al helemaal niet met mij.',
    voorbeeld: 'Kantoornaam, mr. Naam, 010-1234567' }
];
