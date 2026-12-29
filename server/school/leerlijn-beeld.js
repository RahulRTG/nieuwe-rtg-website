/* School (deelmodule): wat een maker van een leerlijn te zien krijgt. `kort` is
   de regel in de lijst, `vol` het geopende werkstuk met de inhoud van de lessen,
   de eerdere versies en wat er bij het nakijken opvalt. Leest alleen. */
'use strict';
const R = require('./leerlijn-regels');

module.exports = ({ K }, vandaag) => {
  const kort = (sch, x) => { const v = R.huidig(x); return { id: x.id, naam: x.opzet.naam, soort: x.opzet.soort, voor: x.opzet.voor, vak: x.opzet.vak,
    blokken: x.opzet.blokken.length, lessen: R.lessenIn(x.opzet.blokken).length, stand: R.standVan(x), versie: v ? v.versie : 0, vastgesteldOp: v ? v.at : null, door: x.door,
    klassen: Object.values(K()).filter(k => k.schoolCode === sch.code && (k.leerlijnen || []).some(y => y.id === x.id)).length }; };
  const vol = (g, x) => { const v = R.huidig(x); return Object.assign(kort(g.sch, x), { rev: x.rev, opzet: x.opzet, magWeg: !v && (g.directie || x.doorId === g.p.id),
    inhoud: Object.fromEntries(R.lessenIn(x.opzet.blokken).map(id => { const l = x.lessen[id]; return [id, { titel: l.titel, intro: l.intro, door: l.door,
      stukken: l.stukken.map(s => ({ soort: s.soort, titel: s.titel, tekst: s.tekst || (l.opdrachten.find(o => o.id === s.ref) || {}).uitleg, url: s.url, gebruik: s.gebruik, casus: s.casus })) }]; })),
    versies: x.versies.map(y => ({ versie: y.versie, at: y.at, blokken: y.opzet.blokken.length, lessen: R.lessenIn(y.opzet.blokken).length })).reverse(),
    nakijken: R.nakijk(x.opzet, x.lessen, vandaag()) }); };
  return { kort, vol };
};
