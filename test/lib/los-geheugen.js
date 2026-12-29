/* EEN MODULE LOS VAN DE SERVER, met de echte collectiepoort (server/db/collectie-bewerken.js) op een
   opslag in het geheugen. `opSave` hoort elke vastlegging, zodat een toets ze kan tellen. */
'use strict';
module.exports = (data = {}, opSave = () => {}) => {
  const db = { data, writable: true }, save = sleutels => opSave(sleutels);
  return { db, save, bewerkCollectie: require('../../server/db/collectie-bewerken')({ store: 'memory', db, save }) };
};
