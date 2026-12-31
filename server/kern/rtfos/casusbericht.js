/* Foundation OS: wie hoort er wat over een hulpvraag.

   De hulpvrager opende zijn code en zag of er iets was veranderd; vertellen deed niemand dat.
   Trok hij zijn toestemming in, dan wist de medewerker van niets. Nu gaat er bericht naar:
   - het account dat aan de persoonscode hangt (../codekoppel.js), bij een nieuwe stand en bij
     een stap die hij zelf mag zien. In het bericht staat NOOIT waar de vraag over gaat: een
     melding op een slot scherm leest iemand anders ook;
   - de medewerker die de hulpvraag opende, als de toestemming wordt ingetrokken en als er te
     lang niets gebeurt: een dag bij acuut, drie bij hoog, anders veertien;
   - de partner die een hulpvraag toegewezen krijgt, met alleen de codenaam van de vraag. */
'use strict';
const klok = require('../../lib/klok');
const DAG = 86400000, STIL = { acuut: 1, hoog: 3 }, KLAAR = ['afgerond', 'nazorg', 'afgewezen'];

module.exports = (ctx, { zichtbaar, UITLEG }) => {
  const { S, save, meld } = ctx;
  const deelnemer = (c, body) => meld(ctx.codekoppeling.sleutelBijDossier('deelnemer', c.id), { icon: 'foundation',
    title: 'Nieuws over je vraag', body: body + ' Open je code om het te lezen.', link: '/apps/foundation/os-deelnemer.html' });
  const medewerker = (c, title, body) => meld(c.door, { icon: 'foundation', title, body: c.codenaam + ': ' + body, link: '/apps/foundation/os.html' });

  function nieuweStand(c) {
    c.bewogenAt = new Date(klok.nu()).toISOString(); c.herinnerdAt = null;
    deelnemer(c, UITLEG[c.status] || 'Er is iets veranderd.');
    if (c.status !== 'gekoppeld') return;
    const p = S().partners.find(x => x.id === c.partnerId), key = p && ctx.codekoppeling.sleutelVan('partner', p.code);
    if (key) meld(key, { icon: 'foundation', title: 'Een hulpvraag voor uw organisatie', body: c.codenaam + ' is aan u gekoppeld. De stadsafdeling neemt contact met u op.', link: '/apps/foundation/os-portaal.html' });
  }
  function nieuweStap(c, soort) {
    c.bewogenAt = new Date(klok.nu()).toISOString(); c.herinnerdAt = null;
    if (zichtbaar.includes(soort)) deelnemer(c, 'Er is een stap gezet.');
  }
  const ingetrokken = c => medewerker(c, 'Toestemming ingetrokken', 'de hulpvrager trok de toestemming in. Er gaat niets meer naar een partner.');

  /* De ronde (server/opzet/verloopronde.js). */
  function ronde() {
    let gedaan = 0;
    for (const c of S().casussen) {
      if (KLAAR.includes(c.status) || c.herinnerdAt) continue;
      const dagen = STIL[c.urgentie] || 14;
      if (klok.nu() - Date.parse(c.bewogenAt || c.at) < dagen * DAG) continue;
      c.herinnerdAt = new Date(klok.nu()).toISOString(); gedaan++;
      medewerker(c, 'Een hulpvraag staat stil', 'er gebeurde ' + (dagen === 1 ? 'een dag' : dagen + ' dagen') + ' niets.');
    }
    if (gedaan) save();
    return { gedaan };
  }
  return { nieuweStand, nieuweStap, ingetrokken, ronde };
};
