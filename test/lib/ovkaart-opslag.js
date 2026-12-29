/* De gerichte OV-fixtures delen de echte collectiepoort. De schrijver is
   gecontroleerd; dit bewijst geen fysieke databasecommit. `bewaren` telt
   wijzigingen van uitgegeven kaarten, niet het vooraf bewaren van koopwerk. */
'use strict';
const maakCollectie = require('../../server/db/collectie-bewerken');
module.exports = (staat, kaartGewijzigd) => {
  const db = { writable: true, data: { mobKaartjes: staat.kaarten, mobKaartAankopen: staat.aankopen || {} } };
  let vorige = JSON.stringify(staat.kaarten);
  return maakCollectie({ store: 'json', db, saveDuurzaam() {
    staat.kaarten = db.data.mobKaartjes; staat.aankopen = db.data.mobKaartAankopen;
    const huidig = JSON.stringify(staat.kaarten);
    if (huidig !== vorige) kaartGewijzigd();
    vorige = huidig;
    return { duurzaam: true };
  }, save() { throw Error('Kaartkoop vereist duurzame opslag'); } });
};
