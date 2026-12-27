/* Optimistische selectiecontrole voor een zichtbaar lijstnummer.
   Dit is geen autorisatie, geheim, anonimisering of bewijs van duurzaamheid.
   De versie hoort alleen in het eigen profiel en de bijbehorende wisaanvraag;
   niet in meldingen, analytics of logs. Geen opslagmutatie bij het lezen. */
'use strict';
const { createHash } = require('node:crypto');
module.exports = (key, weetjes) => createHash('sha256')
  .update(JSON.stringify(['rahul-wisversie-1', key, weetjes])).digest('hex');
