/* RTG Theater, deelbestand "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT
   VERWIJDEREN (AVG art. 17), gevraagd door ../vergeten/eigenladen.js.

   ZIJN KANAAL GAAT WEG, met zijn video's, de reacties eronder en de meldingen erover. De films
   bleven in de zaal staan, voor iedereen te bekijken, en het bestand bleef op schijf. Dezelfde
   keuze als bij zijn posts op De Salon (../vergeten/eigen.js).

   DE INTERNE BIBLIOTHEEK VAN EEN ZAAK BLIJFT (./zaak.js), ook wat hij er plaatste: dat is
   lesmateriaal van die zaak. Er staat alleen niet meer bij wie het maakte. Bij het kanaal van
   een ander is hij geen abonnee meer, en onder diens video's staat niet langer zijn codenaam.

   HET BESTAND VOLGT NA HET OPSLAAN (`teWissen`, zie ../vergeten/rest.js): mislukt dat, dan is
   er niets half weg. */
'use strict';
const { WEG } = require('../../lib/heelnaam');

module.exports = ({ db }) => function theaterVergeet(key, codenaam, teWissen) {
  const T = require('./opslag')({ db }), rijen = (naam) => T.kijk(naam).filter(Boolean);
  const reacties = T.kijk('theaterReacties');
  const zijnKanalen = new Set(rijen('theaterKanalen').filter((k) => k.key === key && !k.zaakCode).map((k) => k.id));
  const zijnVideos = rijen('theaterVideos').filter((v) => zijnKanalen.has(v.kanaalId));
  const weg = new Set(zijnVideos.map((v) => v.id));

  for (const v of zijnVideos) {
    delete reacties[v.id];
    if (v.ext && teWissen) teWissen.add({ soort: 'theater', wat: v.id + '.' + v.ext });
  }
  const houd = (naam, vanHem) => { if (rijen(naam).some(vanHem)) T.zet(naam, T.kijk(naam).filter((r) => !r || !vanHem(r))); };
  houd('theaterKanalen', (k) => zijnKanalen.has(k.id));
  houd('theaterVideos', (v) => weg.has(v.id));
  // ook een video die een medewerker weghaalde: die staat alleen nog in de melding (../moderatie-media.js)
  const uitDeZaal = (m) => !!(m.dossier && m.dossier.key === key);
  for (const m of rijen('theaterMeldingen')) {
    const v = uitDeZaal(m) && m.dossier.weg && m.dossier.weg.video;
    if (v && v.ext && teWissen) teWissen.add({ soort: 'theater', wat: v.id + '.' + v.ext });
  }
  houd('theaterMeldingen', (m) => weg.has(m.videoId) || uitDeZaal(m));

  for (const k of rijen('theaterKanalen')) {
    if (k.key === key) k.key = null;
    if (Array.isArray(k.volgers)) k.volgers = k.volgers.filter((w) => w !== key);
  }
  for (const v of rijen('theaterVideos')) if (v.key === key) v.key = WEG;
  if (!codenaam) return;
  for (const rij of Object.values(reacties)) for (const r of rij || []) if (r && r.codenaam === codenaam) r.codenaam = WEG;
  for (const m of rijen('theaterMeldingen')) if (m.van === codenaam) m.van = WEG;
};
