/* Het merkteken van de server (accounts.merkVoor) voor een toets zonder server:
   dezelfde twee functies uit server/accounts/kluis.js, met een sleutel van de
   toets in plaats van die van de kluis. */
'use strict';
const { afleidSleutel, signMet } = require('../../server/accounts/kluis');

const merkMet = (geheim) => (doel, tekst) => signMet(afleidSleutel(geheim, doel), tekst);
module.exports = { merkMet, merk: merkMet('sleutel van een toets') };
