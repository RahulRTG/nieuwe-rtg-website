/* Capaciteitsgrenzen weigeren nieuwe creatie; nooit oude websites verdringen.
   Een bestaande site moet ook bij volle opslag bijgewerkt kunnen worden. */
'use strict';
module.exports = (lijst, key, bestaand) => {
  if (bestaand) return null;
  if (lijst.filter(x => x.eigenaar === key).length >= 12)
    return { status: 400, error: 'Je hebt het maximum aantal websites bereikt. Verwijder er eerst een.' };
  if (lijst.length >= 20000)
    return { status: 503, error: 'Nieuwe websites zijn tijdelijk niet beschikbaar. Bestaande websites blijven bewaard.' };
  return null;
};
