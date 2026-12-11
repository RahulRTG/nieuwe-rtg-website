/* Reisoverzicht: landenregels, komende reizen en de bestaande wachtlezing.
   Deze interface krijgt geen boek-, wijzig-, uitnodig- of bevestighandeling.
   De opstarteigenaar levert late lezers omdat reisdomeinen later aansluiten. */
'use strict';
module.exports = ({ wijzer, landen, reizen, wereld, wacht }) => Object.freeze({
  wijzer, landen, reizen, wereld, wacht
});
