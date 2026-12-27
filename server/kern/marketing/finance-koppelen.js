/* DE PAYMENT MATCHER (MARKETING.md par. 6.5; de andere financeagents: ./finance.js).

   Een binnengekomen boeking op de RTG-rekening van de zaak naast de open facturen.
   Alleen een EENDUIDIGE koppeling wordt een voorstel: het factuurnummer staat in de
   omschrijving en het bedrag klopt op de cent, of het bedrag klopt en er is precies een
   open factuur en precies een boeking met dat bedrag. Al het andere telt als "niet
   eenduidig" en blijft handwerk: een gok die een factuur op betaald zet, laat een klant
   ten onrechte buiten de herinneringen vallen. Goedkeuren zet de factuur op betaald via
   de bestaande afboeking, die terug te draaien is. Een factuur met een deelbetaling,
   betaalafspraak of herinnering weigert die afboeking; de Matcher legt er dan geen
   voorstel voor neer maar telt hem in `inWerkOS`.

   De open facturen en de boekingen komen van de aanroeper (`stand`). Dit bestand leest
   geen collectie zelf. */
'use strict';
const tijdzone = require('../tijdzone');
const { PER_KEER } = require('./telling');
const { naarCenten, naarEuro } = require('../geld/eenheid');
const { euro, dag } = require('./woorden');
const { WEG } = require('./vorm');

/* Een betaling hoort bij het bedrag dat nog open staat, of bij een termijn daarvan. */
const past = (f, c) => naarCenten(f.totaal) === c || (!!f.historie && (f.posten || []).some((p) => naarCenten(p.bedrag) === c));

module.exports = ({ balie, stand }) => function koppelen(code) {
  const s = stand(code);
  const bezet = (balie.lijst(code).voorstellen || []).filter((v) => v.soort === 'afboeking' && v.factuur && v.status !== 'afgewezen');
  const open = s.open.filter((f) => !bezet.some((v) => v.factuur.id === f.id));
  const vrij = s.inkomend.filter((b) => !bezet.some((v) => v.factuur.boeking === b.id));
  let gemaakt = 0, nietEenduidig = 0, inWerkOS = 0, rest = 0;
  for (const b of vrij) {
    const zelfde = open.filter((f) => past(f, b.centen));
    const oms = String(b.oms || '').toLowerCase();
    const opNummer = zelfde.filter((f) => f.nummer && oms.includes(String(f.nummer).toLowerCase()));
    let f = null, grond = null;
    if (opNummer.length === 1) { f = opNummer[0]; grond = 'het factuurnummer staat in de omschrijving en het bedrag klopt'; }
    else if (!opNummer.length && zelfde.length === 1 && vrij.filter((x) => x.centen === b.centen).length === 1) {
      f = zelfde[0]; grond = 'alleen het bedrag klopt; kijk de omschrijving na';
    }
    if (!f) { if (zelfde.length) nietEenduidig++; continue; }
    if (f.historie) { inWerkOS++; continue; }
    if (gemaakt >= PER_KEER) { rest++; continue; }
    const concept = 'Betaling van ' + euro(naarEuro(b.centen)) + ' op ' + dag(b.at ? tijdzone.datumIn(new Date(b.at)) : '') +
      (b.oms ? ' ("' + String(b.oms).slice(0, 80) + '")' : '') + ' hoort waarschijnlijk bij factuur ' + f.nummer +
      (f.klant && f.klant !== WEG ? ' (' + f.klant + ')' : '') + '. Grond: ' + grond + '. Goedkeuren zet de factuur op betaald; terugdraaien kan bij Facturen.';
    const r = balie.voorstel(code, { soort: 'afboeking', uitgang: 'facturen', agent: 'payment-matcher', concept },
      'payment-matcher', { factuur: f.id, nummer: f.nummer, boeking: b.id });
    if (r.ok) { gemaakt++; open.splice(open.indexOf(f), 1); }
  }
  const waarom = [
    nietEenduidig && nietEenduidig + (nietEenduidig === 1 ? ' betaling past' : ' betalingen passen') + ' niet eenduidig: meer facturen of meer betalingen hebben hetzelfde bedrag. Koppel ze zelf bij Facturen.',
    inWerkOS && inWerkOS + (inWerkOS === 1 ? ' betaling hoort' : ' betalingen horen') + ' bij een factuur met een afspraak of een deelbetaling; die handelt u af in Werk OS.',
    rest && rest + (rest === 1 ? ' betaling volgt' : ' betalingen volgen') + ' als u deze voorstellen heeft behandeld en nog eens klikt.'
  ].filter(Boolean).join(' ');
  return { ok: true, gemaakt, nietEenduidig, ...(inWerkOS ? { inWerkOS } : {}), ...(rest ? { rest } : {}), ...(waarom ? { waarom } : {}) };
};
