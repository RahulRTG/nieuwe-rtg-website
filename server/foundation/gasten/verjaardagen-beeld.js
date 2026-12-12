/* Leesbeeld van het verjaardagenboek. Geen opslagaanmaak, save of mutatie.
   De bestaande gezinsdeur beslist wie binnen mag; deze projectie verbergt
   reserveringen en het potje voor de jarige. Eén huiskalender per overzicht
   voorkomt dat twee rijen rond middernacht verschillende dagen gebruiken. */
'use strict';

module.exports = (s, v, kanBeheren, h = require('../../kern/tijdzone').huis()) => {
  const naamVan = (g, pid) => (pid && g.profielen[pid] ? g.profielen[pid].naam : '');
  // dagen tot de eerstvolgende verjaardag (0 = vandaag), en de leeftijd die je wordt
  function komend(dag, maand, jaar) {
    const nu2 = Date.UTC(h.jaar, h.maand - 1, h.dagVanMaand);
    let d = new Date(Date.UTC(h.jaar, maand - 1, dag));
    if (d < nu2) d = new Date(Date.UTC(h.jaar + 1, maand - 1, dag));
    const dagen = Math.round((d - nu2) / 86400000);
    const wordt = jaar ? d.getUTCFullYear() - jaar : null;
    return { dagenTot: dagen, vandaag: dagen === 0, wordt, opDatum: d.toISOString().slice(0, 10) };
  }

  const mensen = v.mensen.map(m => {
    const k = komend(m.dag, m.maand, m.jaar);
    const benIkDeJarige = !!(m.pid && m.pid === s.p.id);
    const wensen = v.wensen.filter(w => w.voorId === m.id).map(w => ({
      id: w.id, tekst: w.tekst, doorMij: w.door === s.p.id,
      // de jarige ziet NIET of iets gereserveerd is (verrassing bewaren)
      geclaimd: benIkDeJarige ? false : !!w.geclaimdDoor,
      doorMijGeclaimd: !benIkDeJarige && w.geclaimdDoor === s.p.id,
      claimerNaam: benIkDeJarige ? '' : (w.geclaimdDoor ? naamVan(s.g, w.geclaimdDoor) : '')
    }));
    const potBij = (v.potjes[m.id] && v.potjes[m.id].bijdragen) || [];
    const pot = benIkDeJarige ? null : {
      doel: (v.potjes[m.id] && v.potjes[m.id].doel) || 0,
      totaal: Math.round(potBij.reduce((a, b) => a + b.bedrag, 0) * 100) / 100,
      aantal: potBij.length,
      mijnInleg: Math.round(potBij.filter(b => b.pid === s.p.id).reduce((a, b) => a + b.bedrag, 0) * 100) / 100
    };
    return {
      id: m.id, naam: m.naam, dag: m.dag, maand: m.maand, jaar: m.jaar,
      dagenTot: k.dagenTot, vandaag: k.vandaag, wordt: k.wordt, opDatum: k.opDatum,
      benIkDeJarige, gekoppeld: !!m.pid, kanWeg: m.door === s.p.id || kanBeheren,
      wensen, pot
    };
  }).sort((a, b) => a.dagenTot - b.dagenTot);
  // gezinsleden die nog niet in het boek staan, om snel toe te voegen
  const inBoek = new Set(v.mensen.map(m => m.pid).filter(Boolean));
  const koppelbaar = Object.entries(s.g.profielen)
    .filter(([id, p]) => p.rol !== 'gast' && !inBoek.has(id))
    .map(([id, p]) => ({ pid: id, naam: p.naam }));
  return { mensen, koppelbaar, mijnId: s.p.id };
};
