/* Uitlezen van sessie- en toestelcontext. Een sessie-id is alleen context;
   een toestelkenmerk vereist een geldige handtekening. De account- en
   intrekkingscontrole blijft in tokens.js. */
'use strict';
const kluis = require('./kluis');
const { veiligGelijk } = require('../kern/util');
module.exports = strikt => {
  /* De sid uit een token lezen. Doet NIET aan geldigheid: dat is verifyToken.
     Wie de context van een sessie ophaalt, hoort eerst te weten dat de sessie
     geldig is en pas daarna welke het is. Twee vragen, twee functies. */
  function sessieVan(token) {
    token = strikt(token);
    if (!token) return null;
    try {
      const b64 = String(token).split('.')[0];
      const sid = (require('./tokenvorm').sessieDelen(Buffer.from(b64, 'base64url').toString()) || [])[3];
      return sid && /^[A-Za-z0-9_-]{12}$/.test(sid) ? sid : null;
    } catch (e) { return null; }
  }

  /* De apparaatsleutel uit een token, NA verificatie van de handtekening. Zonder
     die volgorde zou een aanvaller een toestelkenmerk kunnen kiezen door het
     token te herschrijven -- en dan is de drager `apparaat` een veld uit het
     verzoek, precies wat de isolatielaag verbiedt. Vandaar ook het verschil met
     sessieVan hierboven: die leest een id, deze leest een BEVOEGDHEID. */
  function apparaatVanToken(token) {
    const t = strikt(token);
    if (!t) return null;
    try {
      const [b64, sig] = String(t).split('.');
      if (!b64 || !sig) return null;
      const body = Buffer.from(b64, 'base64url').toString();
      if (!veiligGelijk(kluis.sign(body), sig)) return null;
      const delen = body.split('.');
      return delen.length >= 5 && /^[a-f0-9]{1,32}$/.test(delen[4]) ? delen[4] : null;
    } catch (e) { return null; }
  }

  return { sessieVan, apparaatVanToken };
};
