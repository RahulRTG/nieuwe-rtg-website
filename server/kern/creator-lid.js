/* Een ledenwerkruimte is privaat ledenwerk, geen verzonnen leverancier.
   De conditionele member_state-mutatie sluit de hele read/modify/write in de
   bestaande accounttransactie. Geen publicatie, vindbaarheid, tarieven of geld. */
'use strict';

module.exports = function maakCreatorLid({ accounts, crypto, klok }) {
  if (!accounts || typeof accounts.wijzigMemberState !== 'function') throw new Error('Creator-lid vereist conditionele ledenopslag.');
  const groei = require('./creator-groei')({ crypto, klok, opslag: {
    eigenaar: account => account.codename,
    mag: (account, actor) => !!account && account.id != null && typeof account.codename === 'string'
      && !!actor && actor.accountId === account.id,
    lees: account => (accounts.getMemberState(account.id) || {}).creatorWerkruimte?.groei,
    muteer: (account, werk) => {
      try {
        return accounts.wijzigMemberState(account.id, md => {
          let bewaar = false;
          const waarde = werk(md.creatorWerkruimte?.groei, g => {
            md.creatorWerkruimte = { ...(md.creatorWerkruimte || {}), groei: g }; bewaar = true;
          });
          return { bewaar, waarde };
        });
      } catch (e) {
        console.warn('[creator-lid] privéwerk niet vastgelegd:', e && e.message);
        return { status: 503, error: 'Dit is niet vastgelegd; probeer dezelfde handeling opnieuw.' };
      }
    }
  } });
  return {
    ...groei,
    overzicht(account) {
      return { prive: true, publiceren: false, financien: false, groei: groei.groeiOverzicht(account, { accountId: account.id }) };
    }
  };
};
