'use strict';
const { saldo } = require('../facturatie/afwikkeling');
// Een credit met een eerdere ontvangst keert de richting van de open post
// om. De creditnota zelf is al verrekend en wordt nooit een tweede vordering.
module.exports = (facturen, code, richting) => facturen.flatMap(f => {
  if (!f || f.documentSoort === 'creditnota') return [];
  const s = saldo(f), verkoop = f.verkoper?.code === code, inkoop = f.koper?.supplierCode === code;
  const terug = s.terugTeBetalenMinor > 0;
  const passend = richting === 'inkomend' ? (terug ? inkoop : verkoop) : (terug ? verkoop : inkoop);
  if (!passend || (!terug && s.openMinor <= 0)) return [];
  const wederpartij = verkoop ? (f.koper?.codenaam || f.koper?.naam) : (f.verkoper?.naam || f.verkoper?.code);
  return [{ id: f.id, nummer: f.nummer, klant: wederpartij || null, leverancier: wederpartij || null,
    soort: terug ? 'terugbetaling' : 'factuur', totaal: (terug ? s.terugTeBetalenMinor : s.openMinor) / 100,
    betwist: terug ? 0 : s.betwistMinor / 100, kasBedrag: (terug ? s.terugTeBetalenMinor : s.verwachtMinor) / 100,
    origineel: f.totaal, credit: s.creditMinor / 100, datum: f.datum,
    vervaldatum: terug ? f.terugbetaalDatum || null : f.vervaldatum || null }];
});
