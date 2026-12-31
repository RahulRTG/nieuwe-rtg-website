/* WISSEN GAAT OOK OVER HET DRAADJE. noteerBeurt zet Rahuls beurten in de chat van
   de app; "vergeet alles" liet die staan, met het gewiste erin. Alleen beurten
   van de assistent: wat het lid aan RTG schreef, is een ander gesprek. Lukt het
   niet, dan is het antwoord geen "gewist". Geeft anders `r` ongewijzigd terug. */
'use strict';
module.exports = ({ accounts, broadcastSync }) => function wisDraad(user, r) {
  if (!user) return r;
  try {
    const md = { ...(accounts.getMemberState(user.id) || {}) }, alle = md.conversation || [];
    md.conversation = alle.filter(b => b.channel !== 'assistent');
    // Ook een lege historie kan nog een wachtende modelaanroep hebben.
    md.aiGesprekVersie = require('node:crypto').randomUUID();
    accounts.saveMemberState(user.id, md);
  } catch (e) {
    return { status: 503, error: 'Onze eerdere beurten in uw chat zijn nog niet gewist. Geef de opdracht "vergeet alles" opnieuw.' };
  }
  broadcastSync([user.tier], 'chat');
  if (r.antwoord) r.antwoord += ' Ook onze beurten in uw chat in de app zijn weg; wat u aan RTG zelf schreef, blijft staan.';
  return r;
};
