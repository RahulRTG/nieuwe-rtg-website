/* Migratie en bewaartermijn van Foundation Samen-kamers. Verwijdert
   oude gezinscodes, sluit verlopen toegang en bewaart de bestaande termijn. */
'use strict';
module.exports = ({ gezinHash, veiligPad, toegang, tijd, iso, BEWAAR_MS }) => {
  function normaliseer(k) {
    if (!k || typeof k !== 'object') return;
    if (k.gastheerGezin && !k.gastheerGezinHash)
      k.gastheerGezinHash = gezinHash(k.gastheerGezin);
    delete k.gastheerGezin;
    if (!k.gastheerNaam) k.gastheerNaam = k.gastheer || 'Gezinslid';
    k.leden = Array.isArray(k.leden) ? k.leden : [];
    for (const lid of k.leden) {
      if (lid.gezin && !lid.gezin_hash) lid.gezin_hash = gezinHash(lid.gezin);
      delete lid.gezin;
    }
    if (k.pad && !veiligPad(k.pad)) { k.pad = null; k.titel = null; }
    k.chat = Array.isArray(k.chat) ? k.chat : [];
  }

  function onderhoud(kamers) {
    toegang.migreerLegacy(kamers);
    const nu = tijd();
    for (const [id, k] of Object.entries(kamers)) {
      if (!k) { delete kamers[id]; continue; }
      normaliseer(k);
      const reden = !k.gesloten_at && toegang.reden(k);
      if (reden && reden !== 'ingetrokken' && reden !== 'opgebruikt') {
        k.gesloten_at = iso();
        toegang.intrekken(k, 'systeem', 'verlopen');
      }
      if (k.gesloten_at && nu - Date.parse(k.gesloten_at) > BEWAAR_MS)
        delete kamers[id];
    }
  }

  return { onderhoud };
};
