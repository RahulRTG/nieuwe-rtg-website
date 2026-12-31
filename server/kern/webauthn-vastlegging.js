/* Credentialcontrole en vastlegging blijven van WebAuthn. Verificatie van de
   handtekening verleent pas toegang als dezelfde, actuele credential onder
   het collectieslot haar teller kan bijwerken. Geen nieuw cryptoprotocol. */
'use strict';
const klok = require('../lib/klok');
const afwijzing = require('../db/collectie-afwijzing');
const stand = c => JSON.stringify([c.id, c.publicKey, c.registratieId || null,
  c.at || null, c.counter || 0, c.laatstGebruikt || null]);
module.exports = ({ bewerkCollectie }) => {
  function bewerk(werk, metSpoor = false) {
    if (typeof bewerkCollectie !== 'function') throw Error('De WebAuthn-collectiepoort is niet aangesloten.');
    const uit = bewerkCollectie({ webauthn: 'kaart', ...(metSpoor ? { webauthnSpoor: 'kaart' } : {}) }, s => {
      const r = werk(s);
      if (r === false || r?.error) afwijzing.weiger(r);
      return r;
    }, { duurzaam: true });
    const antwoord = r => afwijzing.afgewezen(r) ? afwijzing.uitkomst(r) : r;
    return uit && typeof uit.then === 'function' ? uit.then(antwoord) : antwoord(uit);
  }
  function bewijsVan(cred) {
    const verwacht = stand(cred), id = cred.id;
    let toegepast = false;
    return (rij, teller) => {
      const gevonden = Array.isArray(rij) ? rij.filter(c => c?.id === id) : [];
      if (toegepast || gevonden.length !== 1 || stand(gevonden[0]) !== verwacht) return false;
      toegepast = true;
      gevonden[0].counter = teller;
      gevonden[0].laatstGebruikt = klok.datum().toISOString();
      return true;
    };
  }
  const bevestig = (userId, pasToe, teller) => bewerk(s => pasToe(s.webauthn[userId], teller));
  return { bewerk, bewijsVan, bevestig };
};
