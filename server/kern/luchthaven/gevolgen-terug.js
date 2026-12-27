/* Een andere TERUGREIS: wat doet die met het eind van het verblijf? Dezelfde
   uitkomsten als ./gevolgen-weeg, maar van de andere kant: het vertrek uit de
   bestemming verschuift, en de aankomst daar niet. Puur rekenwerk. */
'use strict';

const { weegOverstap, weegEinde, moment, landt, plaatsIs, staatIn, nachten, zelf, klopt, ritBij, KIJK_RIT, N, VOORAF_MS } = require('./gevolgen-weeg');

/* `vast`: de volgende kamer daar heeft u al. */
function weegTerug(x, oud, nieuw, vast) {
  if (!nieuw) return klopt;
  if (x.soort === 'verblijf') {
    const overstap = weegOverstap(x, oud, nieuw);
    if (overstap) return overstap;
    /* Begint het pas na de oude terugreis, dan hoort het bij wat u daarna doet. */
    const daar = x.bestemming && plaatsIs(x, oud.uitStad);
    if (x.van >= oud.datum && !(daar && x.van < nieuw.datum)) return !daar && x.van >= landt(oud) && x.van < landt(nieuw) ? zelf('U bent dan nog niet terug: u landt ' + N(nachten(x.van, landt(nieuw))) + ' later. Vraag het hotel de kamer vast te houden.') : klopt;
    if (vast && daar && x.tot <= nieuw.datum) return klopt;
    return x.tot ? weegEinde(x, oud, nieuw, daar ? '9999' : oud.datum) : klopt;
  }
  if (!x.tijd) {
    const [a, b] = [oud.datum, nieuw.datum].sort();
    return x.van >= a && x.van <= b ? { uitkomst: 'nakijken', uitleg: 'Hier staat geen tijd bij. Kijk of het nog past.' } : klopt;
  }
  const o = Date.parse(oud.vertrekAt), n = Date.parse(nieuw.vertrekAt), land = nieuw.aankomstAt ? Date.parse(nieuw.aankomstAt) : null, at = moment(x);
  if (at >= n - VOORAF_MS && at < (land || n)) return zelf('Dit valt tijdens uw nieuwe terugreis of vlak ervoor.');
  /* Na de landing bent u gewoon thuis: wat daar staat, past. */
  if (n < o && at >= n && at < o) return land && staatIn(x, nieuw.inStad) && !staatIn(x, nieuw.uitStad) ? klopt : zelf('Op dit moment bent u al op de terugweg.');
  if (ritBij(x, at, oud, nieuw)) return KIJK_RIT;
  if (n > o && at >= o && at < (land || n)) return { uitkomst: 'nakijken', uitleg: 'U vertrekt later terug. Kijk of dit nog past.' };
  return klopt;
}
module.exports = { weegTerug, N };
