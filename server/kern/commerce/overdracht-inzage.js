/* Sleutelgebonden inzage van een handelsbriefje. Het eerste openen
   bewaart zijn ontvangsttijd; het publieke beeld bevat nooit de toegangssleutel. */
'use strict';
const { eigenVeld } = require('../util');
module.exports = ({ kijk, tekst, sleutelVan, klok, save }) => {
  /* KIJKEN ruimt niets op (dat doet wie een briefje maakt, en die bewaart); een verlopen briefje telt niet mee. */
  const leeft = (r) => !!r && r.vervalt > klok();
  /* Lezen kan alleen met de sleutel waarop hij is gemaakt. Een overdracht-id in
     een adresbalk is anders een leesbaar briefje voor wie het adres deelt, en
     daar staat in wat iemand koopt en voor hoeveel. */
  function lees(id, sleutel) {
    const r = eigenVeld(kijk(), tekst(id, 60));
    if (!leeft(r)) return { status: 404, error: 'Dit briefje bestaat niet meer. Een overdracht loopt na twee uur af.' };
    if (r.sleutel !== sleutelVan(sleutel)) return { status: 403, error: 'Dit briefje is niet van jou.' };
    if (!r.geopendOp) { r.geopendOp = klok(); save(); }
    return { ok: true, overdracht: publiek(r) };
  }

  const vanSleutel = (sleutel) => {
    const s = sleutelVan(sleutel); const p = kijk();
    return Object.keys(p).filter(k => leeft(p[k]) && p[k].sleutel === s)
      .map(k => publiek(p[k])).sort((a, b) => b.at - a.at);
  };

  /* Het beeld naar buiten. De sleutel gaat er nooit uit, en de twee zinnen over
     wat RTG hier NIET doet gaan er wel uit: een scherm dat ze zelf moet
     verzinnen, verzint ze een keer anders. */
  function publiek(r) {
    return {
      id: r.id, at: r.at, vervalt: r.vervalt, geopendOp: r.geopendOp || null,
      verkoper: r.verkoper, pagina: r.pagina,
      regels: r.regels, brutoCenten: r.brutoCenten, valuta: 'EUR',
      btw: r.btw, btwOnbekend: r.btwOnbekend,
      bedragVan: 'Dit bedrag rekende RTG uit toen je je mand verliet. Bevestigen doet ' + r.verkoper.naam + ', en die noemt zijn eigen bedrag.',
      rtgBevestigtNiet: 'RTG heeft hier niets besteld en niets betaald. Dit is je keuze, doorgegeven aan de plek waar hij bevestigd wordt.'
    };
  }

  return { lees, vanSleutel, publiek };
};
