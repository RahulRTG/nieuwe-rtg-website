'use strict';
const V = require('./praktijk-vorm');
// Expliciete aannames, geen voorspelling, mutatie of automatische prijszetting.
module.exports = (opdracht, b) => {
  if (b.bronVersie !== opdracht.bronVersie) return V.fout('De brongegevens zijn gewijzigd. Vernieuw het overzicht en reken opnieuw.', 409);
  const milieu = require('./ondernemen-milieu')(b.milieu); if (milieu.error) return milieu;
  const g = opdracht.geld;
  if (!g) return V.fout('Financiële inzage is nodig voor deze berekening.', 403);
  if (!V.prijs(b.prijsMinor) || !V.prijs(b.uurtariefMinor) || !V.prijs(b.overigeKostenMinor) ||
      !Number.isSafeInteger(b.minuten) || b.minuten < 0 || b.minuten > 600000 ||
      !Number.isSafeInteger(b.inkoopWijzigingBp) || b.inkoopWijzigingBp < -10000 || b.inkoopWijzigingBp > 10000)
    return V.fout('Vul geldige bedragen, 0 tot 10.000 uur en een inkoopwijziging tussen -100% en +100% in.');
  const eigenBasis = b.inkoopBasisMinor !== undefined;
  if (eigenBasis && !V.prijs(b.inkoopBasisMinor)) return V.fout('Geef een geldige inkoopaanname.');
  if (!eigenBasis && (g.bekendeKostenMinor === null || g.onbekend.some(x => x.soort !== 'kostendekking')))
    return V.fout('Er ontbreekt een eenduidige kostenbasis. Vul voor dit scenario uw eigen inkoopaanname in.', 409);
  const basisKosten = eigenBasis ? b.inkoopBasisMinor : g.bekendeKostenMinor;
  const arbeidMinor = Math.round(b.minuten * b.uurtariefMinor / 60);
  const inkoopMinor = Math.round(basisKosten * (10000 + b.inkoopWijzigingBp) / 10000);
  const totaleKostenMinor = inkoopMinor + arbeidMinor + b.overigeKostenMinor;
  const ruimteMinor = b.prijsMinor - totaleKostenMinor;
  return { ok: true, soort: 'scenario', bron: opdracht.bron, bronVersie: opdracht.bronVersie,
    valuta: g.valuta, decimalen: g.decimalen, milieu: milieu.berekening,
    aannames: { prijsMinor: b.prijsMinor, minuten: b.minuten, uurtariefMinor: b.uurtariefMinor,
      overigeKostenMinor: b.overigeKostenMinor, inkoopWijzigingBp: b.inkoopWijzigingBp,
      inkoopBasisMinor: basisKosten, inkoopBron: eigenBasis ? 'eigen aanname' : 'bekende bronnen' },
    basis: { prijsMinor: g.voorstelMinor, bekendeKostenMinor: g.bekendeKostenMinor },
    uitkomst: { inkoopMinor, arbeidMinor, totaleKostenMinor, ruimteMinor,
      verschilMetBasisMinor: g.ruimteNaBekendeKostenMinor === null ? null : ruimteMinor - g.ruimteNaBekendeKostenMinor },
    nietBerekend: ['Btw-afwikkeling en fiscale winst', 'Kasdatum, banksaldo en betaaltermijnen',
      'Beschikbare personeelsuren, bezetting en verlof', 'Kosten die u niet in de aannames opneemt'],
    let: 'Een rekenvoorbeeld op uw aannames. Het verandert geen offerte, afspraak, taak, uitgave of betaling.' };
};
