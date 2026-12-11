/* Overzicht en dossierselectie van de rechtbank. Registreert geen zaak,
   zitting of uitspraak en bewaart de bestaande afhandeling van bezwaren. */
'use strict';
module.exports = ({ zaken, dagen, vandaag, db, rbRol, ZAAKTYPEN, ZALEN, BESLISSINGEN, ZAAK_STATUS, publiek }) => {
  /* ---- de cockpit: het hele huis in een oogopslag ---- */
  function rbCockpit() {
    const alle = zaken();
    const perStatus = {}, perType = {};
    for (const z of alle) { perStatus[z.status] = (perStatus[z.status] || 0) + 1; perType[z.type] = (perType[z.type] || 0) + 1; }
    const klaar = alle.filter(z => z.uitspraak);
    const doorloop = klaar.length ? Math.round(klaar.reduce((s, z) => s + Math.max(0, (new Date(z.uitspraak.at) - new Date(z.at)) / 86400000), 0) / klaar.length) : 0;
    const signalen = [];
    for (const z of alle) {
      if (z.status === 'aangebracht' && dagen(z.at) > 30)
        signalen.push({ soort: 'rol', ref: z.ref, tekst: '"' + z.titel + '" wacht al ' + dagen(z.at) + ' dagen op een zittingsdatum.' });
      if (z.status === 'gepland' && z.zitting.datum === vandaag() && !z.zitting.klaargezet)
        signalen.push({ soort: 'bode', ref: z.ref, tekst: z.zitting.zaal + ' om ' + z.zitting.tijd + ' is nog niet klaargezet door de bode.' });
    }
    const beroepenWachtend = (db.data.rijkBezwaren || []).filter(b => b.status === 'ongegrond' && !b.beroepRef).length;
    return { ok: true, zaken: alle.length, perStatus, perType, doorloopDagen: doorloop,
      rolVandaag: rbRol().rol.length, beroepenWachtend, signalen: signalen.slice(0, 40),
      zaaktypen: ZAAKTYPEN, zalen: ZALEN, beslissingen: BESLISSINGEN };
  }
  function rbZaken(filter) {
    filter = filter || {};
    let lijst = zaken();
    if (ZAAK_STATUS.includes(filter.status)) lijst = lijst.filter(z => z.status === filter.status);
    if (ZAAKTYPEN[filter.type]) lijst = lijst.filter(z => z.type === filter.type);
    return { ok: true, zaken: lijst.slice(0, 200).map(publiek) };
  }

  return { rbCockpit, rbZaken };
};
