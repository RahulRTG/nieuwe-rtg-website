/* RTG Theater, deelbestand "kantoor": WAT EEN MENS VAN RTG DOET.

   Een kanaal gaat pas open nadat iemand van RTG-kantoor ernaar heeft gekeken --
   de vaste regel van dit huis: het systeem keurt nooit zelf goed. Dat geldt ook
   voor een INTERNE bibliotheek van een organisatie: die is niet openbaar, maar
   hij draait wel op de opslag en de naam van RTG.

   Losgehouden van ./index.js omdat het een ander onderwerp is dan wat een lid of
   een zaak met een kanaal doet -- en omdat dat bestand er anders over de
   omvangregel gaat. */
'use strict';

const { besluitVast, besluitBericht } = require('../kanaalbesluit');

module.exports = ({ T, lijsten, kanaalMet, codenaamVan, save, notify, schoon, nu }) => {
  function officeLijst() {
    lijsten();
    return { wacht: T.bak('theaterKanalen').filter(k => k.status === 'wacht').map(k => ({ id: k.id, naam: k.naam, genre: k.genre, bio: k.bio, intern: k.zaakCode || null, codenaam: codenaamVan(k.key), at: k.at })),
      meldingen: T.bak('theaterMeldingen').slice(-50).reverse().map(({ dossier, ...m }) => m) };
  }
  function officeBeslis(kid, besluit, reden) {
    const k = kanaalMet(kid); if (!k) return { status: 404, error: 'Kanaal niet gevonden.' };
    const fout = besluitVast(k, { besluit, reden }, { schoon, nu }); if (fout) return fout;
    save();
    notify(k.key, { title: 'RTG Theater', body: besluitBericht(k, 'theater'), scope: 'theater' });
    return { status: 200, ok: true };
  }

  return { officeLijst, officeBeslis };
};
