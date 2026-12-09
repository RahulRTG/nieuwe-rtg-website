/* Telefoon, tablet en thema's wegen dezelfde routewaarnemingen in een hele
   ronde en in samengevoegde scherven. Ontbrekend bewijs is geen nulmeting. */
'use strict';
const mobiel = require('../mobielkeuring');
const THEMAs = ['champagne', 'bordeaux', 'royal'];
const integer = n => Number.isInteger(n) && n >= 0;
const gemeten = (v, getallen = [], vlaggen = []) => v?.measured === true &&
  getallen.every(k => integer(v[k])) && vlaggen.every(k => typeof v[k] === 'boolean');

function beoordeel(meting, grens) {
  const fouten = [];
  // De pure budgetfunctie accepteert ook losse tellingen in unitproeven.
  // Beide productie-ingangen leveren routebewijs en controleren het bereik.
  if (meting.routes === undefined) return fouten;
  if (!meting.routes || Array.isArray(meting.routes) || typeof meting.routes !== 'object' ||
      Object.keys(meting.routes).length !== meting.paginas)
    return ['onvolledige routewaarnemingen voor het toegankelijkheidsoordeel'];
  const telefoon = { breed: 0, leeg: 0, balk: 0, duim: 0 }, tablet = { breed: 0, klein: 0 };
  const themas = Object.fromEntries(THEMAs.map(n => [n, { contr: 0, struct: 0 }]));
  for (const [pad, r] of Object.entries(meting.routes)) {
    if (!r || !['uitgelogd', 'ingelogd', 'zaak'].every(n => gemeten(r.states?.[n], ['structural', 'contrast'])) ||
        !THEMAs.every(n => gemeten(r.themes?.[n], ['structural', 'contrast'])) ||
        !['mobile', 'tablet'].every(n => gemeten(r.touchTargets?.[n], ['belowWcagMinimum', 'belowPremiumMinimum'])) ||
        !['rechts', 'links'].every(n => gemeten(r.mobile?.[n], ['viewportWidth', 'barsOutside', 'mainActionDefects'], ['overflow', 'empty'])) ||
        !gemeten(r.tablet, ['viewportWidth'], ['overflow'])) {
      fouten.push('onvolledige toegankelijkheidsmeting: ' + pad); continue;
    }
    for (const hand of ['rechts', 'links']) {
      const m = r.mobile[hand];
      telefoon.breed += Number(m.overflow || m.viewportWidth !== 390);
      telefoon.leeg += Number(m.empty);
      telefoon.balk += Number(m.barsOutside > 0);
      telefoon.duim += Number(m.mainActionDefects > 0);
    }
    tablet.breed += Number(r.tablet.overflow || r.tablet.viewportWidth !== 834);
    tablet.klein += Number(r.touchTargets.tablet.belowWcagMinimum > 0);
    for (const n of THEMAs) {
      themas[n].contr += r.themes[n].contrast;
      themas[n].struct += r.themes[n].structural;
    }
  }
  const mobielOordeel = mobiel.veltMobiel(telefoon, grens.telefoon || {});
  if (mobielOordeel.faalt) fouten.push(mobielOordeel.melding.trim());
  for (const k of ['breed', 'klein']) if (tablet[k] > ((grens.tablet || {})[k] || 0))
    fouten.push(`${tablet[k]} scherm(en) op tablet: ${k}, grens ${(grens.tablet || {})[k] || 0}`);
  for (const [thema, t] of Object.entries(themas)) {
    const bg = (grens.themas || {})[thema];
    if (!integer(bg)) fouten.push(`thema ${thema} heeft geen geldige grens`);
    else if (t.contr > bg) fouten.push(`${t.contr} contrastfouten op thema ${thema}, de grens is ${bg}`);
    if (t.struct) fouten.push(`${t.struct} structurele overtredingen op thema ${thema}`);
  }
  return fouten;
}
module.exports = { beoordeel };
