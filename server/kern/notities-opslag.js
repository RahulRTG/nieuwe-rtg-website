/* Een opslagcontract voor Notities & Taken. ./notities.js bezit het gedrag en
   ./notities-vergeten.js wat er weg gaat; alleen deze deur bezit de collectie. */
'use strict';
module.exports = ({ db }) => require('./eigencollectie')({ db, domein: 'kern/notities', bezit: { notities: 'kaart' } });
