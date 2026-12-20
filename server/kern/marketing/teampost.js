/* WELK RTMAIL-TEAMPOSTVAK BIJ DE ZAAK HOORT (MARKETING.md par. 6.6a).

   Een RTMAIL-team hangt aan het lid dat het oprichtte, niet aan een zaak. Het
   besluit van de eigenaar: de MANAGER koppelt een van zijn EIGEN teams aan de
   zaak. Hier staat alleen die koppeling -- een team per zaak -- met wie hem
   legde en wanneer. Of het team van hem is, vraagt de route aan de smalle
   ingang (`teamIsVan`); deze module kent geen teams en geen post.

   Een koppeling geeft Support alleen leesrecht op wachtende draden en laat een
   goedgekeurd antwoord vanaf het teamadres vertrekken. Ontkoppelen kan altijd;
   een voorstel dat dan nog wacht, stuurt niets meer (de uitgang kijkt opnieuw). */
'use strict';

module.exports = ({ db, save }) => {
  const K = () => { if (!db.data.marketingTeampost) db.data.marketingTeampost = {}; return db.data.marketingTeampost; };
  const koppeling = (code) => K()[String(code || '')] || null;
  function zet(code, teamId, door) {
    const z = String(code || '');
    if (!z) return { error: 'Voor welke zaak?', status: 400 };
    if (!teamId) { delete K()[z]; save(); return { ok: true, koppeling: null }; }
    K()[z] = { teamId: String(teamId), door: String(door || 'de leiding').slice(0, 80), op: new Date().toISOString() };
    save();
    return { ok: true, koppeling: K()[z] };
  }
  return { koppeling, zet };
};
