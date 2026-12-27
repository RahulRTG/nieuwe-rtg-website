/* RTG Theater, deelbestand "map": waar de video's op schijf staan. Op een plek, want twee
   lezen het: de bedrading (server/opzet/theater.js) en "verwijder mijn gegevens" (./vergeten.js). */
'use strict';
const path = require('path');

module.exports = () => path.join(process.env.RTG_DATA_DIR || path.join(__dirname, '..', '..', 'opzet', 'data'), 'theater');
