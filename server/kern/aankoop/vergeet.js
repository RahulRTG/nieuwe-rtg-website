/* "Verwijder mijn gegevens" op een zakelijke aankoop. Het domein roept dit aan per rij, voor de
   lidsleutel eraf gaat. Wat het bedrijf kocht en welke factuur erbij hoort blijft: dat is zijn
   administratie. Wie het was en wat hij erbij schreef niet. */
'use strict';
module.exports = z => { if (z) { z.staffId = null; z.reden = null; z.toelichting = null; if (z.bezwaar) z.bezwaar.reden = null; } };
