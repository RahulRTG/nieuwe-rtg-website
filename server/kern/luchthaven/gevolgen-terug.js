/* Een andere TERUGREIS: wat doet die met het eind van het verblijf? Dezelfde
   uitkomsten als ./gevolgen, maar van de andere kant: het vertrek uit de
   bestemming verschuift, en de aankomst daar niet. Puur rekenwerk. */
'use strict';

const tz = require('../tijdzone');
const DAG = 86400000, VOORAF_MS = 2 * 3600000;
const N = n => n + (n === 1 ? ' nacht' : ' nachten');
const nachten = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAG);
const zelf = uitleg => ({ uitkomst: 'zelf', uitleg }), klopt = { uitkomst: 'klopt', uitleg: 'Geen gevolg.' };

function weegTerug(x, oud, nieuw) {
  if (!nieuw) return klopt;
  if (x.soort === 'verblijf') {
    if (x.van >= oud.datum) return klopt;   // een andere reis, of een nacht onderweg
    if (x.van >= nieuw.datum) return zelf('U bent dan al vertrokken.');
    if (!x.tot) return klopt;
    if (x.tot > nieuw.datum && x.tot <= oud.datum) return zelf('U vertrekt ' + N(nachten(nieuw.datum, x.tot)) + ' eerder. Meld het hotel dat u eerder weggaat.');
    const uit = Number(String(oud.tijd || '12').slice(0, 2)) < 6 ? new Date(Date.parse(oud.datum) - DAG).toISOString().slice(0, 10) : oud.datum;
    if (nieuw.datum > oud.datum && x.tot >= uit && x.tot < nieuw.datum) return zelf('U blijft ' + N(nachten(x.tot, nieuw.datum)) + ' langer. Daarvoor heeft u nog geen kamer.');
    return klopt;
  }
  const o = Date.parse(oud.vertrekAt), n = Date.parse(nieuw.vertrekAt), land = nieuw.aankomstAt ? Date.parse(nieuw.aankomstAt) : null;
  if (!x.tijd) {
    const [a, b] = [oud.datum, nieuw.datum].sort();
    return x.van >= a && x.van <= b ? { uitkomst: 'nakijken', uitleg: 'Hier staat geen tijd bij. Kijk of het nog past.' } : klopt;
  }
  const [u, m] = x.tijd.split(':').map(Number), at = tz.moment(x.van, u * 60 + m).getTime();
  if (at >= n - VOORAF_MS && at < (land || n)) return zelf('Dit valt tijdens uw nieuwe terugreis of vlak ervoor.');
  if (n < o && at >= n && at < o) return zelf('Op dit moment bent u al op de terugweg.');
  if (n > o && at >= o && at < (land || n)) return { uitkomst: 'nakijken', uitleg: 'U vertrekt later terug. Kijk of dit nog past.' };
  return klopt;
}
module.exports = { weegTerug, N };
