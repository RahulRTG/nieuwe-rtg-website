/* Clips (deelmodule): WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT VERWIJDEREN (AVG
   art. 17), gevraagd door ./vergeten/eigenladen.js.

   ZIJN CLIPS GAAN WEG, met de affiche, de reacties eronder en de meldingen erover: precies wat
   er weggaat als het kantoor een clip verwijdert (./clips-kantoor.js). Het beeld zelf stond
   nooit bij RTG. Wat hij onder de clip van een ander schreef blijft staan zonder zijn naam. Een
   reactie en een melding dragen alleen een codenaam, dus daar wordt op die hele naam gezocht. */
'use strict';
const { WEG } = require('../lib/heelnaam');

module.exports = ({ eigen }) => function clipsVergeet(key, codenaam) {
  const reacties = eigen.kijk('clipsReacties'), volgt = eigen.kijk('clipsVolg');
  const zijn = new Set(eigen.kijk('clips').filter((c) => c && c.key === key).map((c) => c.id));
  eigen.ruim('clips', (c) => zijn.has(c.id));
  // ook wat een medewerker weghaalde: dat staat alleen nog in de melding (./moderatie-media.js)
  eigen.ruim('clipsMeldingen', (m) => zijn.has(m.clipId) || !!(m.dossier && m.dossier.key === key));
  for (const id of zijn) delete reacties[id];

  if (codenaam) {
    for (const rij of Object.values(reacties)) for (const r of rij || []) if (r && r.codenaam === codenaam) r.codenaam = WEG;
    for (const m of eigen.kijk('clipsMeldingen')) if (m && m.van === codenaam) m.van = WEG;
  }
  for (const [wie, makers] of Object.entries(volgt)) {
    if (Array.isArray(makers) && makers.includes(key)) volgt[wie] = makers.filter((m) => m !== key);
  }
};
