/* De naam van een doos, voor het register (./sleutels.js) en zijn schaduw (./sleutels-schaduw.js).
   Een naam die elk object al draagt (../util.js, ERFNAMEN) kan geen rij zijn: die vindt niemand meer terug. */
'use strict';
const { kanSleutel, NAAM_KAN_NIET } = require('../util');

const NAAM = /^[a-z0-9][a-z0-9-]{1,39}$/;
const naamVan = x => String(x || '').trim().toLowerCase();
// Wat er aan de naam scheelt, of null.
const naamFout = n => !NAAM.test(n) ? 'Een doosnaam is 2 tot 40 tekens: kleine letters, cijfers en streepjes.'
  : kanSleutel(n) ? null : NAAM_KAN_NIET;

module.exports = { naamVan, naamFout };
