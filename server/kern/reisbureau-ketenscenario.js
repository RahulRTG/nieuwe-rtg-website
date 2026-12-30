/* Een annuleringsberekening is een voorstel bij bestaande nazorg, geen
   restitutierecht, creditfactuur of leverancierskwijting. Hele centen. */
'use strict';
const { berichtHash: hash } = require('../lib/zegel');
const binnenCentengrens = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
function controleAnnuleringsscenario(data, vraag, offerte, antwoordSoort) {
  if (data === undefined) return { ok: true };
  const fout = { status: 400, error: 'Een annuleringsvoorstel vraagt precies de gevraagde onderdelen met gehele centbedragen binnen de oorspronkelijke verkoop- en leveranciersbedragen.' };
  if (!data || vraag.soort !== 'annulering' || antwoordSoort !== 'voorstel' ||
      !Array.isArray(data.regels) || data.regels.length !== vraag.onderdelen.length) return fout;
  const ids = new Set(), regels = [];
  for (const r of data.regels) {
    const p = r && offerte.onderdelen.find(x => x.id === r.id);
    if (!p || !vraag.onderdelen.includes(p.id) || ids.has(p.id) ||
        !binnenCentengrens(r.terugAanReizigerCenten, p.centen) || !binnenCentengrens(r.verminderingLeverancierCenten, p.verschuldigdCenten)) return fout;
    ids.add(p.id);
    regels.push({ id: p.id, terugAanReizigerCenten: r.terugAanReizigerCenten,
      verminderingLeverancierCenten: r.verminderingLeverancierCenten });
  }
  regels.sort((a, b) => a.id.localeCompare(b.id));
  const inhoud = { offerteHash: offerte.hash, nazorgId: vraag.id, valuta: 'EUR', regels,
    terugAanReizigerCenten: regels.reduce((s, r) => s + r.terugAanReizigerCenten, 0),
    verminderingLeverancierCenten: regels.reduce((s, r) => s + r.verminderingLeverancierCenten, 0),
    status: 'voorstel-niet-uitgevoerd' };
  return { ok: true, berekening: { ...inhoud, hash: hash(inhoud) } };
}
function publiek(b) {
  if (!b) return undefined;
  return { status: b.status, valuta: b.valuta, offerteHash: b.offerteHash, nazorgId: b.nazorgId,
    terugAanReizigerCenten: b.terugAanReizigerCenten,
    regels: b.regels.map(r => ({ id: r.id, terugAanReizigerCenten: r.terugAanReizigerCenten })) };
}
function verkoper(b) {
  if (!b) return undefined;
  return { ...publiek(b), hash: b.hash, verminderingLeverancierCenten: b.verminderingLeverancierCenten,
    regels: b.regels.map(r => ({ id: r.id, terugAanReizigerCenten: r.terugAanReizigerCenten,
      verminderingLeverancierCenten: r.verminderingLeverancierCenten })) };
}
/* Wat de verkoper zijn leverancier nog verschuldigd is. */
function verschuldigd(p) {
  const n = p.annulering;
  if (!n) return p.verschuldigdCenten;
  return n.stand === 'vervallen' ? 0 : p.verschuldigdCenten - (n.stand === 'aanvaard' ? n.verminderingCenten : 0);
}

module.exports = { verschuldigd, controle: controleAnnuleringsscenario, publiek, verkoper };
