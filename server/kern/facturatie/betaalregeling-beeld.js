'use strict';
const crypto = require('node:crypto');
const { saldo } = require('./afwikkeling');
const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Ontvangsten verminderen de oudste termijn, credits de laatste. Herstel of
// een nieuw geschil vraagt een nieuw akkoord; het oude schema wordt geen gok.
function beeld(f) {
  const historie = f.betaalregelingen || [], afspraak = historie.at(-1);
  if (!afspraak) return { stand: 'geen', termijnen: [], historie };
  if (afspraak.soort === 'regeling-stop') return { stand: 'gestopt', afspraak, termijnen: [], historie };
  const h = f.afwikkelingen || [], s = saldo(f);
  const onduidelijk = reden => ({ stand: 'herbeoordelen', reden, afspraak, termijnen: [], historie });
  if (h.length < afspraak.afwikkelingVersie || hash(h.slice(0, afspraak.afwikkelingVersie)) !== afspraak.afwikkelingBron ||
      Math.round(f.totaal * 100) !== afspraak.factuurMinor || f.verkoper.code !== afspraak.verkoperCode)
    return onduidelijk('De oorspronkelijke factuur- of afwikkelingsbron is gewijzigd. Leg de afspraak opnieuw vast.');
  const termijnen = afspraak.termijnen.map((t, i) => ({ ...t, nummer: i + 1, resterendMinor: t.bedragMinor }));
  for (const r of h.slice(afspraak.afwikkelingVersie)) {
    if (['terugbetaling', 'terugbetaling-herstel'].includes(r.soort)) continue;
    if (!['ontvangst', 'creditnota'].includes(r.soort)) return onduidelijk('Een herstelde ontvangst of gewijzigde betwisting vraagt herbeoordeling van de betaalafspraak.');
    let over = r.bedragMinor;
    if (!Number.isSafeInteger(over) || over < 0) return onduidelijk('Een afwikkelingsbedrag is niet geldig.');
    for (const t of r.soort === 'creditnota' ? termijnen.slice().reverse() : termijnen) {
      const deel = Math.min(t.resterendMinor, over); t.resterendMinor -= deel; over -= deel;
    }
  }
  const resterendMinor = termijnen.reduce((n, t) => n + t.resterendMinor, 0);
  if (resterendMinor !== s.verwachtMinor) return onduidelijk('De termijnbedragen sluiten niet meer aan op het onbetwiste openstaande bedrag.');
  return { stand: resterendMinor ? 'actief' : 'afgewikkeld', afspraak, termijnen, resterendMinor, historie,
    let: 'Een door de ondernemer vastgelegd klantakkoord; geen digitale ondertekening of zelfstandig betaalbewijs. Ontvangsten verminderen de oudste termijn, credits de laatste.' };
}
module.exports = { beeld, hash };
