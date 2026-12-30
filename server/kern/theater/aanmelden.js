/* RTG Theater, deelbestand "aanmelden": een lid begint een eigen kanaal, of past een
   geweigerd kanaal aan en meldt het opnieuw aan (../kanaalbesluit.js). Krijgt de
   gedeelde ctx van kern/theater/index.js. */
'use strict';
const { magOpnieuw, opnieuwAan } = require('../kanaalbesluit');

module.exports = (ctx) => {
  const { save, schoon, id, nu, lijsten, kanaalVan, eigenBeeld, sseToOffice, GENRES } = ctx;
  const T = ctx.opslag; // ./opslag.js

  /* ---- het kanaal: aanmelden, en pas open na een mens van kantoor ---- */
  return function theaterAanmelden(key, data) {
    lijsten();
    const eerder = kanaalVan(key);
    if (eerder && !magOpnieuw(eerder)) return { status: 409, error: 'U heeft al een kanaal.' };
    const naam = schoon(data.naam, 40); if (!naam) return { status: 400, error: 'Geef het kanaal een naam.' };
    const velden = { naam, genre: GENRES.includes(data.genre) ? data.genre : 'salon', bio: schoon(data.bio, 300) };
    const k = eerder || { id: id(), key, ...velden, status: 'wacht', volgers: [], at: nu() };
    if (eerder) opnieuwAan(k, velden, { nu }); else T.bak('theaterKanalen').push(k);
    save();
    sseToOffice('sync', { scope: 'theater' });
    return { status: 200, ok: true, kanaal: eigenBeeld(k) };
  };
};
