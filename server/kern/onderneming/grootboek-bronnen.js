'use strict';
const V = require('./grootboek-vorm');
const { saldoOpDatum, registratiedag } = require('../facturatie/saldo-op-datum');
// Factuurinvoer blijft strikt: geen tekst of fractiecent, met de grootboeklimiet.
const factuurNaarCenten = n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n * 100 - Math.round(n * 100)) < 0.00001 && V.bedrag(Math.round(n * 100)) ? Math.round(n * 100) : null;
const nummer = s => typeof s === 'string' ? s.normalize('NFKC').trim().toUpperCase() : '';
const regel = (rekening, n) => ({ rekening, debetMinor: Math.max(0, n), creditMinor: Math.max(0, -n) });
function grootboekBronnen({ facturen, werkruimtes, bank, code, entiteitId, tot }) {
  const bronnen = [];
  function voeg(soort, id, bron, velden) {
    bronnen.push({ soort, id, bronVersie: V.hash(bron), ...velden });
  }
  for (const f of facturen) {
    const verkoop = f.verkoper?.code === code, inkoop = f.koper?.supplierCode === code;
    if (!verkoop && !inkoop) continue;
    const bruto = factuurNaarCenten(f.totaal), btw = factuurNaarCenten(f.btwBedrag), netto = factuurNaarCenten(f.subtotaal);
    const geldig = typeof f.id === 'string' && !!f.id && (!f.valuta || f.valuta === 'EUR') &&
      verkoop !== inkoop && bruto !== null && bruto !== 0 && btw !== null && netto !== null && bruto === netto + btw &&
      (f.documentSoort === 'creditnota' ? bruto < 0 && btw <= 0 && netto <= 0 : bruto > 0 && btw >= 0 && netto >= 0) && V.datum(f.datum);
    const bron = { id: f.id, datum: f.datum, nummer: f.nummer, verkoper: f.verkoper?.code || null,
      koper: f.koper?.supplierCode || null, totaal: f.totaal, btw: f.btwBedrag, netto: f.subtotaal,
      creditVan: f.creditVan || null, regels: f.regels };
    voeg('factuur', 'f:' + f.id, bron, { datum: f.datum, nummer: f.nummer, naam: (verkoop ? 'Verkoop ' : 'Inkoop ') + f.nummer,
      richting: verkoop ? 'verkoop' : 'inkoop', documentSoort: f.documentSoort || 'factuur', geldig, bedragMinor: bruto,
      creditVan: f.creditVan?.id ? 'f:' + f.creditVan.id : null,
      controle: f.documentSoort === 'creditnota' ? null : { rekening: verkoop ? '1100' : '1600', ...saldoOpDatum(f, tot) },
      // Inkoop wordt bruto als kosten voorgesteld. Aftrekbaarheid wordt niet uit het btw-bedrag afgeleid.
      regels: geldig ? (verkoop ? [regel('1100', bruto), regel('8000', -netto), regel('1800', -btw)]
        : [regel('4000', bruto), regel('1600', -bruto)]).filter(r => r.debetMinor || r.creditMinor) : [],
      uitleg: verkoop ? 'Btw volgt de geboekte factuur; dit beoordeelt het gekozen tarief niet.' : 'Bruto kosten; eventuele voorbelasting vraagt een afzonderlijke gecontroleerde boeking.' });
  }
  const inkopen = bronnen.filter(r => r.richting === 'inkoop');
  for (const w of werkruimtes) {
    if (w.entiteitId !== entiteitId) continue;
    for (const uitgave of Object.values(w.uitgaven || {})) {
      const u = uitgave || {};
      const datum = registratiedag(u.at, 'UTC');
      const bron = { werkruimte: w.code, id: u.id, datum, bedragMinor: u.waardeCenten, factuur: u.factuur || null,
        omschrijving: u.omschrijving, begunstigde: u.begunstigde, contractId: u.contractId || null };
      const geldig = typeof u.id === 'string' && !!u.id && V.datum(datum) && V.bedrag(u.waardeCenten) && u.waardeCenten > 0;
      const onbetaald = u.betaald === undefined || u.betaald === null || u.betaald === false;
      const betaaldag = registratiedag(u.betaald?.at, 'UTC');
      const bekend = geldig && (onbetaald || (!!betaaldag && betaaldag >= datum));
      voeg('uitgave', 'u:' + w.code + ':' + u.id, bron, { datum, naam: u.omschrijving, nummer: u.factuur || null,
        geldig, bedragMinor: u.waardeCenten, werkruimte: w.code,
        controle: { rekening: '1600', bekend,
          saldoMinor: bekend ? (!onbetaald && betaaldag <= tot ? 0 : u.waardeCenten) : null },
        mogelijkeDubbelen: nummer(u.factuur) ? inkopen.filter(f => nummer(f.nummer) === nummer(u.factuur)).map(f => f.id) : [],
        regels: geldig ? [regel('4000', u.waardeCenten), regel('1600', -u.waardeCenten)] : [],
        uitleg: 'Bruto uitgave op registratiedatum. Factuurdatum en eventuele voorbelasting zijn hiermee niet vastgesteld.' });
    }
  }
  for (const r of bank?.regels || []) {
    voeg('bank', 'b:' + r.id, { iban: bank.iban, ...r }, { datum: r.datum, naam: r.omschrijving || r.soort,
      nummer: r.id, geldig: r.geldig, bedragMinor: r.mutatieMinor, regels: [],
      uitleg: 'Rekeningmutatie; kies zelf de boekhoudkundige tegenrekening. Dit wijzigt geen factuur- of betaalstatus.' });
  }
  const aantallen = new Map();
  for (const s of bronnen) aantallen.set(s.id, (aantallen.get(s.id) || 0) + 1);
  for (const s of bronnen) if (aantallen.get(s.id) > 1) s.geldig = false;
  return bronnen.sort((a, b) => String(a.datum).localeCompare(String(b.datum)) || a.id.localeCompare(b.id));
}
function bronControle(gb, bronnen, periode) {
  const actieve = V.actief(gb, periode), posten = new Map(actieve.filter(b => b.bron).map(b => [b.bron.id, b]));
  const uitsluitingen = gb.journaal.filter(r => r.soort === 'dubbele-bron');
  const toon = s => {
    const p = posten.get(s.id), u = uitsluitingen.findLast(r => r.bron.id === s.id);
    const dubbel = u && u.bron.bronVersie === s.bronVersie &&
      bronnen.some(x => x.id === u.verwijstNaar.id && x.bronVersie === u.verwijstNaar.bronVersie) &&
      posten.get(u.verwijstNaar.id)?.bron.bronVersie === u.verwijstNaar.bronVersie;
    const stand = !s.geldig ? 'ongeldige-bron' : p ? (p.bron.bronVersie === s.bronVersie ? 'geboekt' : 'bron-gewijzigd')
      : dubbel ? 'dubbele-bron' : 'te-boeken';
    return { ...s, stand, boekingId: p?.id || null, dubbeleBron: dubbel ? u.verwijstNaar.id : null };
  };
  const start = V.vanaf(gb);
  const alle = bronnen.map(toon);
  const ontbreekt = actieve.filter(b => b.bron && !bronnen.some(s => s.id === b.bron.id)).map(b => ({ id: b.bron.id, datum: b.datum,
    naam: b.omschrijving, stand: 'bron-ontbreekt', boekingId: b.id }));
  const selectie = [...alle, ...ontbreekt].filter(s => !V.datum(s.datum) || ((!start || s.datum >= start) && s.datum.slice(0, 7) <= periode));
  return { alle, selectie, open: selectie.filter(s => !['geboekt', 'dubbele-bron'].includes(s.stand)) };
}
module.exports = { grootboekBronnen, bronControle, factuurNaarCenten, regel };
