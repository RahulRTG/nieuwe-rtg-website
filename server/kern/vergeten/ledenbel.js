/* Vergeten, deelbestand "ledenbel": DE BEL VAN EEN ANDER LID (AVG art. 17), gevraagd door
   ./eigenladen.js. Zijn eigen meldingen gaan in ./eigen.js.

   "<codenaam> reageerde op je bericht", "u heeft een match met <codenaam>", en bij een alarm ook
   een kaartje van waar hij toen was: zo'n melding bleef nog een half jaar bij de ander staan.

   Dezelfde keuze als bij de bel van een zaak (../leverancier/meldingvergeten.js, daar staat
   waarom): alleen de naam eruit laat zijn woorden staan, dus blijft alleen DAT de melding er
   was, op haar eigen plek en met een vaste regel. Of zij gelezen is blijft kloppen. */
'use strict';
const doorgang = require('./doorgang');
const heelnaam = require('../../lib/heelnaam');
const { NEUTRAAL } = require('../leverancier/meldingvergeten');

module.exports = ({ db }) => function ledenbelVergeet(key, codenaam) {
  const tak = doorgang(db);
  const naam = heelnaam(codenaam);
  const overHem = (n) => n.van === key || (!!codenaam && n.vanCodenaam === codenaam) ||
    ['title', 'body', 'text'].some((v) => naam.noemt(n[v]));
  for (const [wie, lijst] of Object.entries(tak('notifications') || {})) {
    if (wie === key || !Array.isArray(lijst)) continue;
    lijst.forEach((n, i) => {
      if (n && overHem(n)) lijst[i] = { id: n.id, read: !!n.read, at: n.at, ...(n.scope ? { scope: n.scope } : {}), ...NEUTRAAL };
    });
  }
};
