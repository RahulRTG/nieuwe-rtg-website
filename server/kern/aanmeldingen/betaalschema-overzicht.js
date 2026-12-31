/* Het kantooroverzicht van de lidmaatschapsbetalingen: alleen lezen. Apart van
   ./betaalschema.js, dat de termijnen maakt en verlengt. */
'use strict';
module.exports = ({ B, contracten, PASSEN, eur, nu }) => {
  /* Wat vraagt nu een mens: een termijn waarvan de dag er is, of een verbintenis die binnen
     zestig dagen afloopt. Gerekend bij het lezen, over ALLE rijen en voor de grens van 200. */
  const klok = () => Date.parse(nu());
  const openTermijn = t => !['voldaan', 'vervallen'].includes(t.status) && Date.parse(t.vervalt) <= klok();
  const vraagtVerlenging = c => !!c && !c.automatischAbonnement && ['ACTIEF', 'VERLENGBAAR'].includes(c.status) &&
    Date.parse(contracten.eindeVerbintenis(c)) <= klok() + 60 * 86400000;
  function vraagtAandacht(rij) {
    const c = rij.contractId ? contracten.vind(rij.contractId) : null;
    return !!c && !c.automatischAbonnement && ((rij.termijnen || []).some(openTermijn) || vraagtVerlenging(c));
  }
  function betalingBeeld(rij) {
    const c = rij.contractId ? contracten.vind(rij.contractId) : null;
    return { contract: c ? { stand: c.status, einde: contracten.eindeVerbintenis(c), automatisch: !!c.automatischAbonnement } : null, aanmeldingId: rij.aanmeldingId, pas: rij.pas, pasNaam: (PASSEN[rij.pas] || {}).naam || rij.pas,
      naam: rij.naam, gestart: rij.gestart,
      termijnen: (rij.termijnen || []).map(t => ({ maand: t.maand, opMaat: !!t.opMaat, status: t.status,
        bedrag: t.centen == null ? null : eur(t.centen), foundation: t.foundationCenten == null ? null : eur(t.foundationCenten),
        lokaal: t.lokaalCenten == null ? null : eur(t.lokaalCenten), rtf: t.rtfCenten == null ? null : eur(t.rtfCenten),
        vervalt: t.vervalt, open: !!(c && !c.automatischAbonnement) && openTermijn(t) })),
      verlengen: vraagtVerlenging(c) };
  }

  /* Het overzicht van de lopende lidmaatschapsbetalingen (kantoor), met het
     totaal dat over 12 maanden naar de foundation stroomt. */
  function betalingen(filter) {
    filter = filter || {};
    let rijen = B();
    if (filter.aanmeldingId) rijen = rijen.filter(r => r.aanmeldingId === String(filter.aanmeldingId));
    if (filter.aandacht) rijen = rijen.filter(vraagtAandacht);
    const alleTermijnen = B().flatMap(r => r.termijnen || []);
    const som = veld => alleTermijnen.reduce((s, t) => s + (t[veld] || 0), 0);
    return { ok: true, aantalLeden: B().length,
      totaal: { jaaromzet: eur(som('centen')), foundation: eur(som('foundationCenten')),
        lokaal: eur(som('lokaalCenten')), rtf: eur(som('rtfCenten')) },
      lidmaatschappen: rijen.slice(0, 200).map(betalingBeeld) };
  }

  return { betalingen };
};
