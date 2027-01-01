/* De chat-eigenaar biedt bewaken en vastleggen samen aan de Rahul-route.
   Accountopslag en de bestaande bevoegdheidswacht blijven gezaghebbend. */
'use strict';
const { bevoegdheidswacht } = require('../../ai-context');
module.exports = ({ accounts, broadcastSync }) => {
  function bewaakGesprek(user) {
    const bevoegd = bevoegdheidswacht(), id = user.id; bevoegd();
    const bron = accounts.getMemberState(id) || {};
    const historie = JSON.stringify(bron.conversation || []), wisVersie = bron.aiGesprekVersie;
    return () => {
      bevoegd();
      const huidig = accounts.getMemberState(id) || {};
      if (huidig.aiGesprekVersie !== wisVersie || JSON.stringify(huidig.conversation || []) !== historie)
        throw Object.assign(new Error('Het gesprek is gewijzigd. Probeer opnieuw.'), { status: 409, code: 'AI_CONTEXT_GEWIJZIGD' });
      return huidig;
    };
  }

  // De assistent legt een voltooide beurt in dezelfde chat vast; concierge blijft van mensen.
  function noteerBeurt(user, vraag, antwoord, lang) {
    if (!user || user.tier !== 'rtg') return false;
    const v = String(vraag || '').trim(), a = String(antwoord || '').trim();
    if (!v || !a) return false;
    bevoegdheidswacht()();
    const bron = accounts.getMemberState(user.id) || {};
    const md = { ...bron, conversation: [...(bron.conversation || [])] };
    const nu = new Date().toISOString();
    md.conversation.push({ from: 'member', text: v.slice(0, 1000), lang: lang || 'nl', at: nu, channel: 'assistent' });
    md.conversation.push({ from: 'rahul', text: a.slice(0, 4000), lang: lang || 'nl', at: nu, channel: 'assistent' });
    md.conversation = md.conversation.slice(-120);
    accounts.saveMemberState(user.id, md);
    broadcastSync([user.tier], 'chat');
    return true;
  }

  return Object.freeze({ bewaak: bewaakGesprek, noteer: noteerBeurt });
};
