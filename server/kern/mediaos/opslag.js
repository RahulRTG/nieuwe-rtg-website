'use strict';

/* De enige db.data-deur voor publieke aanwezigheden en hun momenten. */
module.exports = ({ db, save }) => ({
  aanwezigheid() {
    if (!db.data.mediaAanwezig || typeof db.data.mediaAanwezig !== 'object') db.data.mediaAanwezig = {};
    if (!db.data.mediaVolgt || typeof db.data.mediaVolgt !== 'object') db.data.mediaVolgt = {};
    return db.data;
  },
  momenten() {
    if (!Array.isArray(db.data.mediaMomenten)) db.data.mediaMomenten = [];
    return db.data.mediaMomenten;
  },
  /* De werkherkomst: wie maakte wat. PAKKEN maakt aan, PEILEN niet -- dat
     onderscheid staat hier en niet in ./werkherkomst.js, want een lezer die
     zijn eigen bak aanlegt laat de opslag groeien door ernaar te kijken. */
  werken() {
    if (!Array.isArray(db.data.mediaWerkherkomst)) db.data.mediaWerkherkomst = [];
    return db.data.mediaWerkherkomst;
  },
  peilWerken() {
    return Array.isArray(db.data.mediaWerkherkomst) ? db.data.mediaWerkherkomst : [];
  },
  begrensWerken(max) {
    const n = db.data.mediaWerkherkomst.length - max;
    if (n > 0) { db.data.mediaWerkherkomst = db.data.mediaWerkherkomst.slice(n); return n; }
    return 0;
  },
  begrensMomenten(max) {
    if (db.data.mediaMomenten.length > max) db.data.mediaMomenten = db.data.mediaMomenten.slice(-max);
  },
  /* Voor "verwijder mijn gegevens" (kern/vergeten/eigenladen.js). Zijn publieke aanwezigheid
     bleef met zijn codenaam te zoeken en te volgen, en zijn momenten droegen de eerste regel
     van een post die al weg was. Weg dus, ook bij wie hem volgde, met wie hij zelf volgde en
     de regel per werk dat hij maakte. */
  vergeet(key) {
    const ik = 'lid:' + key, d = db.data;
    if (d.mediaAanwezig) delete d.mediaAanwezig[ik];
    if (Array.isArray(d.mediaMomenten)) d.mediaMomenten = d.mediaMomenten.filter(m => !m || m.aanwezigheid !== ik);
    if (d.mediaVolgt) delete d.mediaVolgt[key];
    for (const [wie, lijst] of Object.entries(d.mediaVolgt || {}))
      if (Array.isArray(lijst) && lijst.includes(ik)) d.mediaVolgt[wie] = lijst.filter(id => id !== ik);
    if (Array.isArray(d.mediaWerkherkomst)) d.mediaWerkherkomst = d.mediaWerkherkomst.filter(w => !w || w.maker !== key);
  },
  bewaar: save
});
