/* DE TIJDLIJN VAN EEN BERAAD: hoe er een regel aan de hashketen komt. ./ronde.js
   bepaalt welke regel, en hangt hem eraan voordat het veld verandert.

   Wie er stemde of wat, staat er nooit in: anders is het geheim van de stem een
   kwestie van wie de opslag mag lezen. */
'use strict';

const { randomBytes } = require('crypto');
const keten = require('../../lib/keten');

function maakBeraadlijn({ nu }) {
  const iso = () => new Date(nu()).toISOString();
  const noteer = (b, regel) => { keten.noteerIn(b.tijdlijn, Object.assign({ at: iso() }, regel), 0); };
  /* Een regel waarvan ./zicht.js het aantal verzwijgt. Zonder zout is hij uit het
     hoofd na te bouwen, en rekent wie de top van de tijdlijn kent uit hoeveel er
     tussen staan. */
  const noteerStil = (b, regel) => noteer(b, { ...regel, zout: randomBytes(16).toString('hex') });
  return { iso, noteer, noteerStil };
}

module.exports = { maakBeraadlijn };
