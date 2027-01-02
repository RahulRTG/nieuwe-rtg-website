/* De eigen geldregels en hun aansluiting op betalen en vooruitkijken.
   Wordt op dezelfde plaats in de opbouw uitgevoerd, vóór de levenslijn. */
'use strict';
module.exports = (kern, hulp) => {
  const { db, save } = hulp;

/* Geldbeleid (kern/geldbeleid/): het beleid van het LID over zijn eigen geld --
   regels, potten en het append-only actielog (GELD.md par. 3-5). Aan db/save
   zoals geldregie in kernlaag4, want dit is een schrijvende opslaglaag en geen
   projectie. Ze staan in DIT bestand omdat kernlaag3.js tegen de omvangregel
   aan zit, en bij de levensgraaf hierboven horen ze inhoudelijk thuis: de
   geldgraaf is daar de financiele evenknie van. VOOR de graaf gemount, want
   de graaf krijgt deze laag als argument mee -- een thunk zou die echte
   afhankelijkheid alleen maar verstoppen. */
Object.assign(kern, require('../kern/geldbeleid').maakGeldbeleid({ db, save, bijeen: hulp.bijeen, inBundel: hulp.inBundel }));
/* DE EIGEN GELDGRENS AANSLUITEN OP DE BETAALWEG. Zonder deze regel bestaat
   `grensVoor` wel en vraagt niemand hem, en dan is een grens die het lid stelt
   een instelling die nergens bijt -- precies de fout die het besluit
   WALLET_SALDO maakte met zijn plafond (zie WAARDE.md par. 3). Late binding,
   want geldbeleid wordt na pay gemount en pay hoeft niets van geldbeleid te
   weten om te bestaan. */
if (kern.pay && kern.pay.koppelGrens) kern.pay.koppelGrens(kern.geldbeleid.grensVoor,
  wie => kern.bank && kern.bank.bankBesteed ? kern.bank.bankBesteed(wie) : { dag: 0, maand: 0 });
/* De geldgraaf (kern/geldgraaf/): de alleen-lezen projectielaag over de
   gelddomeinen, met de vooruitblik (GELD.md par. 1). Leest de kern LAAT zoals
   kern/geldwereld.js, zodat de mountvolgorde van de bronnen er niet toe doet;
   alleen het geldbeleid gaat expliciet mee, omdat het hierboven net is
   gemonteerd en de graaf er zichtbaar van afhangt (potten trekken van het
   vrij besteedbare af). */
Object.assign(kern, require('../kern/geldgraaf')({ kern, geldbeleid: kern.geldbeleid }));
};
