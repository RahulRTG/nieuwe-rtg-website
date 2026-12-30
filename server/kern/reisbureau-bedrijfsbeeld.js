/* Afgeleide werkvoorraad uit ALLEEN de reeds geautoriseerde reisprojecties.
   Geen dashboarddatabase, geldstand, conversieclaim of leveranciersranking. */
'use strict';
module.exports = (reizen, nu) => {
  const categorieen = {};
  const opvolging = [], voorbereiding = { geraamdMinuten: 0, gemeldMinuten: 0, vergelekenProgrammas: 0 };
  const voeg = (r, reden) => opvolging.push({ ref: r.ref, titel: r.titel, reden });
  for (const r of reizen) {
    const c = categorieen[r.status] || (categorieen[r.status] = { reizen: 0, offerteCenten: 0, leveranciersCenten: 0,
      programmas: 0, geraamdeBijdrageCenten: 0, zonderKostenraming: 0 });
    c.reizen++;
    if (r.offerte) {
      c.offerteCenten += r.offerte.totaalCenten;
      c.leveranciersCenten += r.offerte.onderdelen.reduce((s, p) => s + p.verschuldigdCenten, 0);
      if (r.economie) { c.programmas++; c.geraamdeBijdrageCenten += r.economie.geraamdeBijdrageCenten; }
      else c.zonderKostenraming++;
    }
    if (r.status === 'aangevraagd') voeg(r, 'Reiswens wacht op een offerte.');
    if (r.status === 'aangeboden' && Date.parse(r.offerte.geldigTot) <= Date.parse(nu)) voeg(r, 'Offerte verlopen; opnieuw beoordelen.');
    if (r.status === 'herstel-vereist') voeg(r, 'Een aanbieder heeft geweigerd; menselijke herstelcoördinatie nodig.');
    if (r.betaling && r.betaling.status === 'bezig') voeg(r, 'Betaaluitkomst onzeker; controleer dezelfde inning, niet opnieuw innen.');
    const open = (r.nazorg || []).filter(v => v.status === 'aangevraagd').length;
    if (open) voeg(r, open + ' open nazorgvraag/vragen.');
    if ((r.nazorg || []).some(v => v.teruggave && v.teruggave.status === 'open')) voeg(r, 'De reiziger wacht op zijn terugbetaling; controleer uw tegoed bij RTG.');
    if (r.economie && r.economie.geraamdeBijdrageCenten < 0) voeg(r, 'Kostenraming hoger dan verkoop; beoordeel de bijdrage.');
    if (r.status === 'geleverd' && r.offerte.programma && !r.programmaEvaluatie) voeg(r, 'Evalueer voorbereiding en structuur voor hergebruik.');
    if (r.programmaEvaluatie && r.offerte && r.offerte.programma) {
      voorbereiding.geraamdMinuten += r.offerte.programma.kosten.voorbereidingMinuten;
      voorbereiding.gemeldMinuten += r.programmaEvaluatie.minuten; voorbereiding.vergelekenProgrammas++;
    }
  }
  return { gelezenOp: nu, reizen: reizen.length, categorieen, opvolging, voorbereiding,
    uitleg: 'Alleen de getoonde eigen werkvoorraad, per reisstatus. Offertebedragen zijn geen omzet, inning of uitbetaalbaar saldo. Bijdragen betreffen uitsluitend programma’s met kostenraming, vóór onbekende kosten en belastingen. Tijd is zelf gerapporteerd; geen bewezen besparing.' };
};
