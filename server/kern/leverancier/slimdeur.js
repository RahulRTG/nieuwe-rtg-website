/* Slimme deuren (appartementen): openen is tijdelijk. Na tien seconden vergrendelt de
   deur zichzelf weer, zoals een echt smart lock.

   DAT VERGRENDELEN GEBEURT NA HET ANTWOORD, dus zonder verzoek dat het vastlegt: het
   krijgt zijn eigen vastlegging (../../lib/klokbeurt.js) en leest de deur opnieuw, zoals
   hij dan is. Lukt dat niet, dan probeert het slot het elke paar seconden opnieuw. Een deur
   die open blijft staan is erger dan een regel te veel in het log. */
'use strict';
const { klokbeurt } = require('../../lib/klokbeurt');

const OPNIEUW_MS = 3000;
const POGINGEN = 40; // twee minuten; daarna staat het in het log en vergrendelt een mens

module.exports = ({ save, findSupplier, sseToSupplier, DOOR_RELOCK_MS }) => {
  const sein = code => sseToSupplier(code, 'sync', { scope: 'doors' });

  function vergrendel(code, deurId, poging = 1) {
    return klokbeurt('slimme-deur', () => {
      const s = findSupplier(code), deur = s && (s.doors || []).find(d => d.id === deurId);
      if (!deur || deur.locked) return false;
      deur.locked = true;
      save();
      return true;
    }, {
      klaar: dicht => { if (dicht) sein(code); },
      fout: e => {
        console.warn('[slimme-deur] nog niet vergrendeld, poging ' + poging + ':', (e && e.message) || e);
        if (poging < POGINGEN) setTimeout(() => vergrendel(code, deurId, poging + 1), OPNIEUW_MS).unref();
      }
    });
  }

  function unlockDoor(s, door, who) {
    const code = s.code, deurId = door.id;
    door.locked = false;
    door.lastBy = who;
    door.lastAt = new Date().toISOString();
    save();
    sein(code);
    setTimeout(() => vergrendel(code, deurId), DOOR_RELOCK_MS);
  }

  return unlockDoor;
};
