/* RTG School, leerlijn voortgezet onderwijs: natuurkunde, scheikunde en biologie. Per FASE uit de niveauladder in plaats
   van per groep; vmbo is de gedeelde basis, havo bouwt erop voort en vwo weer
   op havo.

   Waarom hier het meeste te winnen viel: van de vierendertig vo-doelen
   draaiden er eenentwintig op 'mc' met vier handgeschreven vragen. Juist bij
   de exacte vakken is elke opgave uit te rekenen -- en dus te genereren. De
   `formule`-generator draagt hier snelheid, dichtheid, de wet van Ohm, arbeid,
   dichtheid en concentratie: een sjabloon met twee getallen en de som die
   daaruit volgt.

   De ids van bestaande doelen zijn ongewijzigd: het leerpaspoort verwijst
   ernaar, ook als de vorm van de opgave verandert. */

module.exports.VO_NATUURWET = [
  require('./vo-natuurkunde'),

  require('./vo-scheikunde'),

  require('./vo-biologie')
];
