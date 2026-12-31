/* RTFoundation (deelmodule): HET GEZIN VERDWIJNT, EN IEMAND VAN 18 IS NOG NIET KLAAR
   (besluit eigenaar, 30 december 2026).

   Wat van een jongvolwassene met een eigen ingang is, blijft gewoon. Wie 18 is en die ingang nog niet
   heeft, houdt zijn profiel DERTIG DAGEN: om het over te nemen of om het te wissen. Zolang is het
   dicht voor iedereen. Dat geldt ook voor wie het kantoor al om hulp vroeg met een document dat bij
   het profiel hoort. Zijn link, de gezinscode van zes tekens en zijn eigen codenaam blijven werken om
   het aan te wijzen. Daarna ruimt de uurronde het op (./gezinachttien-ronde.js). Veranderde de ouder de
   geboortedatum en was het kind volgens een eerdere 18, dan geldt hetzelfde.

   DE DERTIG DAGEN WACHTEN OP RTG, MAAR NIET EINDELOOS.
   - Is het profiel vrijgegeven, dan blijft het tot de dag die de jongere leest.
   - Ligt er een vraag die het kantoor nog kan toekennen, dan zestig dagen langer: de jongere kan er niets
     aan doen dat RTG nog niet besliste. Daarna gaat het weg, ook zonder besluit.
   Het uiterste is dus 120 dagen: 30, 60 wachten, en een vrijgave van 30 op de laatste dag. */
'use strict';
const { zelfstandig, ooitZelfstandig } = require('../lib/leeftijd');
const spullen = require('./gezinachttien-spullen');
const BEWAAR_MS = 30 * 86400000, WACHT_MS = 60 * 86400000;

module.exports = ({ G, save, nu, gezinstoken, db }, { hulp, leer, wisGezin, meld }) => {
  const wisSporen = require('../kern/vergeten/gezinsprofiel')({ db });
  const eigen = p => !!(p.zelfstandig && p.account);

  /* Geeft het gezin zoals het verder bestaat, of null. */
  function houd(g) {
    const blijft = Object.values(g.profielen || {}).filter(p => eigen(p) || (!p.account && (ooitZelfstandig(p) || hulp.loopt(g, p))));
    for (const p of blijft) if (!eigen(p) && !p.bewaardTot) {
      p.bewaardTot = new Date(Date.parse(nu()) + BEWAAR_MS).toISOString();
      delete p.pin; delete p.passkey;
      if (!zelfstandig(p)) gezinstoken.sluit(p);
      const vrij = hulp.lopendeVrijgave(g, p); // alleen wie al is vrijgegeven: een ander hoort niet dat er een profiel is
      if (vrij) meld(vrij.userId, { title: 'Neem uw profiel binnen dertig dagen over', body: 'Het gezin in FoundationOS is verwijderd. Uw profiel blijft nog dertig dagen staan. Open Mijn gezin om het over te nemen of te wissen.' });
    }
    return spullen.alleen(g, blijft, nu());
  }

  /* Een profiel met alles eraan, ook buiten het gezin. */
  function haalWeg(g, p) {
    for (const x of Object.values(spullen.SOORTEN)) x.wis(g, p);
    spullen.rest(g, p); leer.wis(g, p);
    wisSporen(g.code, p.id, p.codenaam);
    delete g.profielen[p.id];
    if (g.eigenaar && g.eigenaar.via === 'zelfstandig') {
      const over = Object.values(g.profielen), ander = over.find(x => x.account);
      if (!over.length) wisGezin(g, { alles: true });
      else g.eigenaar = { userId: ander ? ander.account.userId : null, at: nu(), via: 'zelfstandig' };
    }
    save();
  }
  // de ouder haalt een kind van jonger dan 18 uit het gezin (./gezin.js)
  const wisProfiel = (g, p) => { wisSporen(g.code, p.id, p.codenaam); delete g.profielen[p.id]; };
  // tot wanneer dit profiel blijft (zie de kop); de vraag wordt pas gewogen als de dertig dagen om zijn
  function bewaarEind(g, p) {
    const eind = Date.parse(p.bewaardTot);
    if (eind > Date.parse(nu())) return eind;
    const vrij = hulp.lopendeVrijgave(g, p);
    return vrij ? Math.max(eind, Date.parse(vrij.verlooptAt)) : eind + (hulp.loopt(g, p) ? WACHT_MS : 0);
  }
  function ruim() {
    let n = 0;
    for (const g of Object.values(G())) for (const p of Object.values(g.profielen || {}))
      if (p && p.bewaardTot && !p.account && bewaarEind(g, p) <= Date.parse(nu())) { haalWeg(g, p); n++; }
    return n;
  }
  return { houd, haalWeg, ruim, wisProfiel };
};
