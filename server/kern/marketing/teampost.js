/* WELK RTMAIL-TEAMPOSTVAK BIJ DE ZAAK HOORT (MARKETING.md par. 6.6a).

   Een RTMAIL-team hangt aan het lid dat het oprichtte, niet aan een zaak. Het
   besluit van de eigenaar: de MANAGER koppelt een van zijn EIGEN teams aan de
   zaak. Hier staat alleen die koppeling -- een team per zaak -- met wie hem
   legde en wanneer, in een eigen collectie (../eigencollectie). Of het team van
   hem is, vraagt de route aan de smalle ingang (`teamIsVan`); deze module kent
   geen teams en geen post.

   Een koppeling geeft Support alleen leesrecht op wachtende draden en laat een
   goedgekeurd antwoord vanaf het teamadres vertrekken. Ontkoppelen kan altijd.

   DE KOPPELING IS EEN AANTEKENING VAN TOEN; OF ZIJ GELDT, IS VAN NU. Vertrekt de
   eigenaar van het team, dan staat de aantekening er nog. `stand` vraagt daarom bij
   elke lezing aan `teamNu` (opzet/kanalentoegang-post.js) of het team er nog is en
   zijn eigenaar nu beheerder van deze zaak is. Zo niet, dan is er geen koppeling en
   staat erbij waarom, zonder te zeggen wie er wegging. Zonder antwoord geldt zij niet.
   Wat al op de balie lag, verbergt ./balie-bron.js. */
'use strict';

const { eigenVeld } = require('../util');
module.exports = ({ db, save, teamNu }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/teampost', bezit: { marketingteampost: 'kaart' } });
  function stand(code) {
    const k = eigenVeld(eigen.kijk('marketingteampost'), code) || null;
    if (!k) return { koppeling: null, vervallen: null };
    const nu = typeof teamNu === 'function' ? teamNu(code, k.teamId) : null;
    if (nu && nu.ok === true) return { koppeling: k, vervallen: null };
    return { koppeling: null, vervallen: 'De koppeling met het teampostvak is vervallen: ' + ((nu && nu.waarom) || 'of zij nog geldt, is nu niet na te gaan') +
      '. Support leest die post niet meer en stuurt er geen antwoord meer uit.' };
  }
  /* Het team waarvan de post NU bij deze zaak hoort, of null. */
  const team = (code) => { const { koppeling } = stand(code); return koppeling ? koppeling.teamId : null; };
  function zet(code, teamId, door) {
    const z = String(code || '');
    if (!z) return { error: 'Voor welke zaak?', status: 400 };
    const alles = eigen.bak('marketingteampost');
    if (!teamId) delete alles[z];
    else alles[z] = { teamId: String(teamId), door: String(door || 'de leiding').slice(0, 80), op: new Date().toISOString() };
    save();
    return { ok: true, koppeling: alles[z] || null };
  }
  return { stand, team, zet };
};
