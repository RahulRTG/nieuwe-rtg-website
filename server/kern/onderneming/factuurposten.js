'use strict';
const { saldo } = require('../facturatie/afwikkeling');
const { beeld: regelingBeeld } = require('../facturatie/betaalregeling-beeld');
// Een credit met een eerdere ontvangst keert de richting van de open post
// om. De creditnota zelf is al verrekend en wordt nooit een tweede vordering.
module.exports = (facturen, code, richting) => facturen.flatMap(f => {
  if (!f || f.documentSoort === 'creditnota') return [];
  const s = saldo(f), verkoop = f.verkoper?.code === code, inkoop = f.koper?.supplierCode === code;
  const terug = s.terugTeBetalenMinor > 0;
  const passend = richting === 'inkomend' ? (terug ? inkoop : verkoop) : (terug ? verkoop : inkoop);
  if (!passend || (!terug && s.openMinor <= 0)) return [];
  const wederpartij = verkoop ? (f.koper?.codenaam || f.koper?.naam) : (f.verkoper?.naam || f.verkoper?.code);
  const regeling = regelingBeeld(f);
  const post = { id: f.id, factuurId: f.id, nummer: f.nummer, klant: wederpartij || null, leverancier: wederpartij || null,
    soort: terug ? 'terugbetaling' : 'factuur', totaal: (terug ? s.terugTeBetalenMinor : s.openMinor) / 100,
    betwist: terug ? 0 : s.betwistMinor / 100, kasBedrag: (terug ? s.terugTeBetalenMinor : s.verwachtMinor) / 100,
    origineel: f.totaal, credit: s.creditMinor / 100, datum: f.datum,
    vervaldatum: terug ? f.terugbetaalDatum || null : f.vervaldatum || null,
    regelingStand: regeling.stand, regelingReden: regeling.reden || null };
  if (terug || !['actief', 'afgewikkeld'].includes(regeling.stand)) return [post];
  const termijnen = regeling.termijnen.filter(t => t.resterendMinor > 0).map(t => ({ ...post,
    id: f.id + ':' + regeling.afspraak.id + ':' + t.nummer, soort: 'betaaltermijn', termijn: t.nummer,
    regelingId: regeling.afspraak.id, totaal: t.resterendMinor / 100, betwist: 0, kasBedrag: t.resterendMinor / 100, vervaldatum: t.datum }));
  if (s.betwistMinor) termijnen.push({ ...post, id: f.id + ':betwist', soort: 'betwisting',
    totaal: s.betwistMinor / 100, betwist: s.betwistMinor / 100, kasBedrag: 0 });
  return termijnen;
});
