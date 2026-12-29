/* Eén productiebedrading voor uitvoering en herbevestiging. Geen tweede schrijver. */
'use strict';
module.exports = ({ db, save, accounts, broadcastSync }) => {
  const opslag = require('../db');
  return {
    wisDraad: require('../kern/ai/draad')({ accounts, broadcastSync }),
    wisVastleggen: require('../lib/duurzaam')({ bijeen: opslag.bijeen, save,
      schrijfbaar: () => db.writable, bron: 'rahul-wissen' }).antwoord,
    wisBevestigen: require('../kern/fluister/wisherstel')({ store: opslag.STORE,
      bewerkCollectie: opslag.bewerkCollectie })
  };
};
