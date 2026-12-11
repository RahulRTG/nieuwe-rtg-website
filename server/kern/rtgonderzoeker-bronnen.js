/* De bestaande leesbronnen voor RTG-onderzoek: verkeer, partners, vracht
   en werkvloer. Analyse, onderzoeksgeschiedenis en uitvoering blijven apart. */
'use strict';
module.exports = ({ db }) => {
  /* ---- de bronnen: uitsluitend LEZEN, nooit schrijven ---- */
  const BRONNEN = {
    verkeer: { label: 'het verkeer op het platform', als: /verkeer|gebruik|druk|bezoek|api|systeem/i,
      lees() {
        const r = db.data.rtgai || { waarnemingen: 0, domeinen: {}, fouten: 0 };
        const top = Object.entries(r.domeinen || {}).sort((a, b) => b[1] - a[1]).slice(0, 5)
          .map(([d, n]) => d + ' (' + n + ')').join(', ') || 'nog geen';
        return { cijfers: { waarnemingen: r.waarnemingen || 0, fouten: r.fouten || 0, topDomeinen: top },
          tekst: (r.waarnemingen || 0) + ' waarnemingen, ' + (r.fouten || 0) + ' serverfouten; drukste domeinen: ' + top + '.' };
      } },
    partners: { label: 'de partners per sector', als: /partner|leverancier|sector|zaak|zaken|genre/i,
      lees() {
        const per = {};
        for (const p of db.data.suppliers || []) per[p.type] = (per[p.type] || 0) + 1;
        const totaal = (db.data.suppliers || []).length;
        const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, n]) => t + ' (' + n + ')').join(', ');
        return { cijfers: { totaal, sectoren: Object.keys(per).length },
          tekst: totaal + ' partners over ' + Object.keys(per).length + ' sectoren; grootste: ' + top + '.' };
      } },
    vracht: { label: 'de vrachtstromen', als: /vracht|zending|logistiek|transport|douane|expedit/i,
      lees() {
        let zendingen = 0, onderweg = 0, kilos = 0;
        for (const lijst of Object.values(db.data.vracht || {})) for (const z of lijst) {
          zendingen += 1;
          if (z.status !== 'afgeleverd') { onderweg += 1; kilos += z.gewichtKg || 0; }
        }
        return { cijfers: { zendingen, onderweg, kilos },
          tekst: zendingen + ' zendingen bij de expediteurs, waarvan ' + onderweg + ' lopend (' + kilos.toLocaleString('nl-NL') + ' kg onderweg).' };
      } },
    werkvloer: { label: 'de mensen op de werkvloer', als: /personeel|medewerker|team|werkvloer|rooster|mensen/i,
      lees() {
        let staf = 0, zaken = 0;
        for (const p of db.data.suppliers || []) { const n = (p.staff || []).length; if (n) { staf += n; zaken += 1; } }
        return { cijfers: { staf, zaken }, tekst: staf + ' medewerkers op het rooster, verdeeld over ' + zaken + ' zaken.' };
      } }
  };

  return { BRONNEN };
};
