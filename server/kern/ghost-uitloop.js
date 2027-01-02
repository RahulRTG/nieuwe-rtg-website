/* De uitloop onder de Ghost Driver (./ghost.js): wat een evenement een uur
   na zijn tijdslot op een knooppunt zet, geteld uit de verkochte tickets van
   de activiteitenzaken daar. Hier wordt niets bewaard: elke aanroep leest de
   boekingen opnieuw, en ./ghost.js bepaalt hoe vaak dat per beeld gebeurt
   (een keer per knooppunt van een stad). Apart van ./ghost.js omdat tellen
   en wegen twee zaken zijn, en omdat de motor anders tegen de omvangsgrens
   van de keuring aan groeit. */
'use strict';

function maakUitloop({ boekingenVanZaak }) {
  /* uitloop van echte evenementen: verkochte tickets per tijdslot; publiek
     vertrekt rond het einde van het slot (+1 uur) en drukt dan op het
     knooppunt. Per knooppunt een keer geteld voor alle uren van het beeld:
     uur -> { druk, bronnen }, in de volgorde zaak, activiteit, tijdslot. */
  function uitloopPerUur(punt, datum, uren) {
    const per = new Map();
    for (const s of punt.zaken) {
      if (!Array.isArray(s.activiteiten) || !s.activiteiten.length) continue;
      const kaartjes = (boekingenVanZaak(s.code) || []).filter(b => b.kind === 'ticket' && b.paid && !b.refunded && (!b.datum || b.datum === datum));
      for (const a of s.activiteiten) for (const tijd of (a.tijden || [])) {
        const slotUur = Number(String(tijd).slice(0, 2));
        if (!Number.isFinite(slotUur) || !uren.has(slotUur + 1)) continue;
        const verkocht = kaartjes.filter(t => t.activiteitId === a.id && (!t.tijd || t.tijd === tijd))
          .reduce((n, t) => n + (t.personen || 1), 0);
        if (!(verkocht > 0)) continue;
        if (!per.has(slotUur + 1)) per.set(slotUur + 1, { druk: 0, bronnen: [] });
        const e = per.get(slotUur + 1);
        e.druk += Math.min(40, verkocht * 2);
        e.bronnen.push(a.name + ' (' + verkocht + ' gasten, uitloop ' + tijd + ')');
      }
    }
    return per;
  }

  return uitloopPerUur;
}

module.exports = { maakUitloop };
