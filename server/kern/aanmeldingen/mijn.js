/* De eigen aanmeldingen van een account: waar staat het, en mist er nog een bewijsstuk.
   Alleen lezen, en alleen wat van de aanvrager is: geen naam van wie op kantoor besliste
   en geen notitie van het kantoor. */
'use strict';
module.exports = ({ A, PASSEN, bewijsStand }) => (accountId) => {
  const lijst = (accountId == null ? [] : A() || []).filter(a => Number(a.accountId) === Number(accountId)).slice(0, 20).map(a => {
    const b = bewijsStand(a);
    return { id: a.id, pasNaam: (PASSEN[a.pas] || {}).naam || a.pas, status: a.status, at: a.at,
      besluitOp: (a.besluit || {}).at || null,
      bewijs: b.nodig ? { stand: b.stand, vraag: b.vraag || null, geldigTot: (b.bewijs || {}).geldigTot || null,
        uitleg: b.stand === 'gezien' ? 'Een medewerker heeft het stuk gezien.' : b.uitleg } : null };
  });
  return { ok: true, aanmeldingen: lijst };
};
