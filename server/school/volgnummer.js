/* EEN VOLGNUMMER VAN EEN SCHOOL KOMT EEN KEER VOOR (../db/hoogstens.js).

   "Tel de facturen van de school en geef de volgende het volgende nummer": twee die dat op hetzelfde moment doen,
   tellen hetzelfde, en de opslag voegt hun rijen daarna samen. `lijst` is de lijst van DIE school waarin het nummer
   telt (facturen, machtigingen); dezelfde F00001 bij een andere school staat niemand in de weg. Wie als tweede
   vastlegt botst, begint opnieuw en krijgt het volgende nummer. */
'use strict';
const hoogstens = require('../db/hoogstens');
const { eigenVeld } = require('../kern/util');

module.exports = (sch, lijst, veld, nummer) => hoogstens.eenKeer('foundation',
  (deel, k) => (k === 'scholen' ? (eigenVeld(deel, sch.code) || {})[lijst] : null), veld, nummer);
