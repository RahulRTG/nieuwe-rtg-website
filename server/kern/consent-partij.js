/* DE PARTIJSLEUTEL, naast de weergavenaam.

   `wie` is tekst die een mens leest, en daar mag je niet op groeperen. Twee
   redenen, en allebei zijn het echte fouten en geen theorie:

     - de lagen vullen hem als `supplierName || supplierCode`. Ontbreekt de naam
       een keer, dan valt DEZELFDE zaak in twee groepen -- een keer onder zijn
       naam en een keer onder zijn code;
     - twee verschillende partijen kunnen dezelfde naam dragen, en dan zou
       "sluit deze relatie" bij de verkeerde aankomen.

   Vandaar een aparte sleutel, met de CODE als bron en de naam alleen als
   terugval. Waar een laag helemaal geen partij kent, is de sleutel `null` --
   die rijen worden niet gegroepeerd en dat is eerlijker dan ze aan elkaar
   plakken omdat hun label toevallig gelijk is. */
'use strict';

const sleutel = (v) => {
  const t = String(v == null ? '' : v).trim().toLowerCase();
  return t ? t.slice(0, 80) : null;
};

module.exports = { sleutel };
