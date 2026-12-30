/* WIE WACHT OP EEN KANS HOORT HET BESLUIT. De plaatser sluit zijn kans, met of zonder keuze uit
   de reacties; daarna krijgt iedereen die reageerde een bewaarde melding. De keuze staat op de
   reactie zelf (`gekozen`), dus zij verdwijnt mee als die weggaat. In een melding staat alleen
   de titel van de kans, geen naam. Een blokkade houdt ook dit bericht tegen. */
'use strict';
module.exports = ({ notify, sseToCustomer, blokkade, save, nu }) => {
  const LINK = '/apps/app.html#tab=salon';
  const meld = (key, k, zin) => notify(key, { icon: 'netwerk', title: 'Kansenbord', body: zin + ': "' + k.titel + '".', scope: 'zakelijk', link: LINK });

  function reactieGeplaatst(k, p) {
    sseToCustomer(k.key, 'social', { kind: 'kans', van: p.naam, titel: k.titel });
    meld(k.key, k, 'Er is een reactie op uw kans');
  }

  function sluit(k, keuze) {
    if (!k.open) return { status: 409, error: 'Deze kans is al gesloten.' };
    const wachtend = [...new Set(k.reacties.map(r => r.key).filter(Boolean))].filter(key => key !== k.key && !blokkade.tussen(k.key, key));
    if (keuze && !wachtend.includes(keuze)) return { status: 404, error: 'Diegene heeft niet op deze kans gereageerd.' };
    k.open = false; k.geslotenAt = nu();
    if (keuze) for (const r of k.reacties) if (r.key === keuze) r.gekozen = true;
    save();
    for (const key of wachtend) meld(key, k, key === keuze ? 'De plaatser koos u voor deze kans'
      : keuze ? 'Deze kans ging naar iemand anders' : 'Deze kans is gesloten zonder keuze');
    return { ok: true, gekozen: !!keuze };
  }
  return { reactieGeplaatst, sluit };
};
