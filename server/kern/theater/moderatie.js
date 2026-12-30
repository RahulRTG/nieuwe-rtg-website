/* RTG Theater, deelbestand "moderatie": de meldingen over een video, voor de wachtrij van de
   Ledenbalie (../moderatie-media.js). Een video weghalen neemt hem met zijn reacties uit de
   zaal en legt hem in het dossier; het bestand blijft op schijf tot het besluit vaststaat,
   want na een bezwaar moet het terug kunnen. De maker is wie de video plaatste. */
'use strict';
module.exports = ({ db, opslag: T, fs, path, mediaDir, codenaamVan, kanaalMet }) => {
  const video = vid => T.kijk('theaterVideos').find(v => v.id === vid) || null;
  require('../moderatie-bronnen').inschrijven(db, codenaamVan).set('video', { naam: 'RTG Theater', scherm: '/apps/theater.html',
    rijen: () => T.kijk('theaterMeldingen'), idVan: m => m.videoId,
    item: vid => { const v = video(vid); return v ? { key: v.key, codenaam: codenaamVan(v.key), tekst: v.titel } : null; },
    haal(vid) {
      const v = video(vid), reacties = T.bak('theaterReacties')[vid] || null;
      T.zet('theaterVideos', T.bak('theaterVideos').filter(x => x.id !== vid));
      delete T.bak('theaterReacties')[vid];
      return { video: v, reacties };
    },
    zet({ video: v, reacties }) {
      if (!kanaalMet(v.kanaalId)) return false; // het kanaal bestaat niet meer
      if (!video(v.id)) T.bak('theaterVideos').push(v);
      if (reacties) T.bak('theaterReacties')[v.id] = reacties;
      return true;
    },
    wis({ video: v }) { try { if (v.ext) fs.unlinkSync(path.join(mediaDir, v.id + '.' + v.ext)); } catch (e) { /* al weg: prima */ } } });
};
