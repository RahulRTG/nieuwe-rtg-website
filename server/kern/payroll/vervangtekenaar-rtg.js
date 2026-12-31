/* Payroll OS: RTG TEKENT NAMENS DE ZAAK, met de factuur erbij. Hoort bij ./vervangtekenaar.js;
   daar staat wie er mag tekenen en waarom, hier alleen de handtekening van RTG zelf. */
'use strict';

module.exports = ({ opslag, run, fout, wachtOpZaak, ikZelfInRun }) => {
  /* RTG tekent voor de zaak. Handtekening en factuur leggen samen vast: geen factuur
     zonder handtekening, en een tweede druk vindt een run die al getekend is. */
  async function tekenAlsRtg(runId, { door, lid, facturatie, zaaknaam }) {
    const keur = (w) => {
      const r = w.find(x => x.id === runId);
      if (!r) return fout(404, 'Deze loonrun kennen we niet.');
      if (!wachtOpZaak(r) || !r.vervanger || r.vervanger.soort !== 'rtg')
        return fout(409, 'De zaak heeft RTG niet gevraagd om deze loonrun te tekenen.');
      if (ikZelfInRun(r, lid)) return fout(403, 'U staat zelf in deze loonrun. Een collega moet tekenen.');
      return { r };
    };
    const vooraf = keur(opslag.bak('payrollRunsV2'));
    if (vooraf.error) return vooraf;
    const prijs = vooraf.r.vervanger.prijs;
    if (!(prijs.totaalCenten > 0)) return run.keurGoed(runId, 'manager', door, null, 'rtg');
    if (!facturatie || !facturatie.metCollecties) return fout(503, 'De facturen zijn nu niet beschikbaar. Er is niets getekend.');
    return facturatie.metCollecties({ payrollRunsV2: 'lijst' }, {}, (w, motor, naCommit) => {
      const g = keur(w.payrollRunsV2);
      if (g.error) return g;
      const uit = run.zetHandtekening(g.r, 'manager', door, null, 'rtg');
      if (uit.error) return uit;
      const f = motor.boekInBundel({ soort: 'dienst', verkoperCode: 'rtg:loonrun', verkoperNaam: require('../factuur').RTG.naam,
        koper: { supplierCode: g.r.code, naam: zaaknaam || g.r.zaak }, classificatie: 'zakelijk', methode: 'factuur', betaald: false,
        ref: 'loonrun ' + g.r.periode,
        regels: [{ omschrijving: 'Loonrun ' + g.r.periode + ' getekend namens de zaak', aantal: 1, stuk: prijs.totaalCenten / 100, btw: prijs.btwPct }] });
      if (f.uit.error) return f.uit;
      g.r.vervanger = { ...g.r.vervanger, factuur: { id: f.uit.factuur.id, nummer: f.uit.factuur.nummer } };
      naCommit(f.seinen);
      return { ...uit, factuur: g.r.vervanger.factuur };
    });
  }

  return { tekenAlsRtg };
};
