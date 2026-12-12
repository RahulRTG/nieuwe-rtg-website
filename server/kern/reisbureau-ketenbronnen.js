/* Momentopname uit de bestaande Commerce-projectie, nooit een tweede
   catalogus, prijsafspraak, voorraadclaim of leveranciersreservering. */
'use strict';
const { fout, hash, tekst } = require('./reisbureau-ketencontract');
module.exports = ({ commerceVan = () => null, toegang }) => {
  function lees() {
    let r;
    try { const c = commerceVan(); r = c && c.aanbod(); } catch (_) { /* gesloten bij bronuitval */ }
    if (!r || r.ok !== true || r.volledig !== true || !Array.isArray(r.koopbaren))
      return { beschikbaar: false, aanbiedingen: [], uitleg: 'De aanbodbronnen zijn niet volledig bereikbaar. Geen actuele selectie mogelijk.' };
    const aanbiedingen = [], gezien = new Set();
    for (const p of r.koopbaren) {
      if (!p || !p.aanbieder || p.aanbieder.soort !== 'zaak' || !tekst(p.id, 160) ||
          !tekst(p.titel, 160) || !tekst(p.bron, 80) || !tekst(p.type, 80)) continue;
      const zaak = toegang.leverancier(p.aanbieder.code);
      if (!zaak || zaak.error || zaak.supplierCode !== p.aanbieder.code) continue;
      // Duplicaten zijn niet eenduidig te selecteren: sluit de hele lezing.
      if (gezien.has(p.id)) return { beschikbaar: false, aanbiedingen: [], uitleg: 'De aanbodidentiteit is niet eenduidig.' };
      gezien.add(p.id);
      const prijs = p.prijs && Number.isFinite(p.prijs.bedrag) && p.prijs.bedrag >= 0 && p.prijs.valuta === 'EUR'
        ? { bedrag: p.prijs.bedrag, valuta: 'EUR', eenheid: tekst(p.prijs.eenheid, 80), vanaf: p.prijs.vanaf === true } : null;
      const grond = { id: p.id, bron: p.bron, type: p.type, titel: p.titel,
        supplierCode: zaak.supplierCode, org: zaak.org, naam: zaak.naam, prijs,
        prijsAard: tekst(p.prijsAard, 80), open: p.open === true,
        bronHash: hash({ prijsvraag: p.prijsvraag || null, beschikbaar: p.beschikbaar || null, ontbreekt: p.ontbreekt || [] }),
        beschikbaarheid: p.beschikbaar ? tekst(p.beschikbaar.tekst, 160) : '',
        werkwoorden: Array.isArray(p.werkwoorden) ? p.werkwoorden.filter(x => tekst(x, 80)).slice().sort() : [] };
      aanbiedingen.push({ ...grond, hash: hash(grond) });
    }
    return { beschikbaar: true, aanbiedingen, uitleg: 'Actuele bronverwijzingen, geen reserveringen. Prijzen zijn indicatief; spreek verkoop en leveranciersvergoeding afzonderlijk af.' };
  }
  function selecteer(p, stand) {
    if (!p.catalogus) return { ok: true };
    const s = stand || lees(), b = p.catalogus;
    if (!s.beschikbaar) return fout(503, 'De geselecteerde aanbodbron kan niet worden gecontroleerd. Er wordt niets bevestigd.');
    const actueel = s.aanbiedingen.find(x => x.id === b.id);
    if (!actueel || actueel.hash !== b.hash || actueel.supplierCode !== p.supplierCode || p.productRef !== b.id)
      return fout(409, 'Het geselecteerde aanbod is gewijzigd of ontbreekt. Kies de actuele bron en beoordeel de offerte opnieuw.');
    return { ok: true, catalogus: { id: actueel.id, hash: actueel.hash } };
  }
  function controleReisbronnen(o) {
    const delen = o.onderdelen.filter(p => p.catalogus);
    if (!delen.length) return { ok: true };
    const stand = lees();
    for (const p of delen) { const r = selecteer(p, stand); if (r.error) return r; }
    return { ok: true };
  }
  return { lees, selecteer, controle: controleReisbronnen };
};
