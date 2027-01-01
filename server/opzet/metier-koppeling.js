/* De beroepswereld koppelt profiel, bewijs, netwerk en advies. Identiteit
   blijft bij de kluis en de toestemming bij de bestaande bewijslaag. */
'use strict';
module.exports = (kern, hulp) => {
  const { db, save, liveCodename, findSupplier, accounts, keyVanCodenaam,
    notifySupplier, notify, anthropic } = hulp;
/* Métier (kern/metier/): de beroepskant. Het profiel draait op de codenaam, RTG
   bevestigt alleen wat het echt zag (de bewezen rollen komen uit de sleutelbos
   van kern/eenaccount.js) en de echte naam geeft het lid per werkgever vrij uit
   de kluis -- intrekbaar, met een eigen inzagelog. Zie kern/metier/bewijs.js. */
kern.metier = require('../kern/metier')({ db, save, liveCodename, codenaamVan: kern.codenaamVan, findSupplier });
kern.metierZoek = require('../kern/metier/zoek')({ codenaamVan: kern.codenaamVan, metier: kern.metier, PAGINA: kern.metier.PAGINA });
kern.metier.zoek = kern.metierZoek.zoek;
kern.metierBewijs = require('../kern/metier/bewijs')({ db, bewerkCollectie: hulp.bewerkCollectie, accounts, codenaamVan: kern.codenaamVan,
  keyVanCodenaam, findSupplier, notifySupplier, notify });
kern.metierNetwerk = require('../kern/metier/netwerk')({ db, save, codenaamVan: kern.codenaamVan,
  keyVanCodenaam, zijnVrienden: kern.sociaalRelaties.zijnVrienden, liveCodename, notify, metier: kern.metier });
kern.metierAI = require('../kern/metier/ai')({ anthropic, metier: kern.metier, netwerk: kern.metierNetwerk });
kern.metierLoon = require('../kern/metier/loon')({ db });

};
