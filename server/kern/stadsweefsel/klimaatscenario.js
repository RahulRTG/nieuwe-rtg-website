/* Klimaatscenario's op het bestaande stadsregister. Risico's en adviezen
   blijven berekeningen; kenmerken en metingen houden hun bestaande eigenaren. */
'use strict';
module.exports = ({ zorgKenmerken, kenmerkenVan, geo, obj, afh, stand, SCENARIOS, METERS }) => {
  /* Een scenario doorrekenen. Drie lagen tegelijk: welke gebieden dragen het
     kenmerk dat erbij hoort, welke objecten van de betrokken soorten staan
     daar, en wat sleept er nog meer mee als een van die objecten uitvalt (via
     de afhankelijkheidsgraaf). Die derde laag is waar het interessant wordt:
     een gemaal dat wegvalt tijdens hoogwater is geen los ding. */
  function scenario({ naam, ernst }) {
    zorgKenmerken();
    const s = SCENARIOS[String(naam || '')];
    if (!s) return { status: 400, error: 'Kies een scenario: ' + Object.keys(SCENARIOS).join(', ') + '.' };
    const zwaar = String(ernst || 'normaal') === 'zwaar';
    const zones = geo.opNiveau('zone').filter(z => kenmerkenVan(z.id).includes(s.zoek));
    const geraakt = [];
    for (const z of zones) {
      for (const o of obj.zoek({ gebied: z.id })) {
        if (!s.soorten.includes(o.soort)) continue;
        const keten = zwaar ? afh.benedenstrooms(o.id).rij.length : 0;
        geraakt.push({ id: o.id, naam: o.naam, soort: o.soort, zone: z.naam, risico: o.risico,
          conditie: o.conditie, sleeptMee: keten,
          zorg: o.conditie >= 4 ? 'conditie ' + o.conditie + ': dit object staat er nu al slecht voor' : null });
      }
    }
    const kritiek = geraakt.filter(x => ['kritiek', 'hoog'].includes(x.risico));
    const metingen = s.meters.map(m => ({ meter: m, ...METERS[m],
      zones: stand(m).filter(x => x.niveau === 'verhoogd' || x.niveau === 'kritiek') }));
    return { status: 200, scenario: s.label, ernst: zwaar ? 'zwaar' : 'normaal',
      gevolg: s.gevolg, zones: zones.map(z => z.naam),
      geraakt: geraakt.sort((a, b) => b.sleeptMee - a.sleeptMee).slice(0, 100), aantal: geraakt.length,
      kritiek, nuVerhoogd: metingen,
      advies: klimaatAdvies(s, geraakt, kritiek, zones),
      let_op: 'Een berekening op het eigen register: welke objecten in welke risicozones als eerste onder druk staan. Geen weersverwachting en geen hydrologisch model.' };
  }

  function klimaatAdvies(s, geraakt, kritiek, zones) {
    const uit = [];
    if (!zones.length) return ['Geen enkele zone draagt het kenmerk "' + s.zoek + '"; leg dat eerst vast, anders rekent dit scenario over een lege stad.'];
    if (kritiek.length) uit.push(kritiek.length + ' kritiek of hoog-risico object(en) staan in de eerste ring: ' + kritiek.slice(0, 5).map(x => x.naam).join(', ') + '.');
    const slecht = geraakt.filter(x => x.conditie >= 4);
    if (slecht.length) uit.push(slecht.length + ' van de betrokken objecten heeft nu al conditie 4 of slechter; die zou ik vooraf nakijken.');
    const sleept = geraakt.filter(x => x.sleeptMee >= 5);
    if (sleept.length) uit.push(sleept[0].naam + ' sleept bij uitval ' + sleept[0].sleeptMee + ' andere objecten mee; dat is de zwaarste enkele afhankelijkheid in dit scenario.');
    if (!uit.length) uit.push('Er staan geen objecten van de betrokken soorten in de risicozones. Dat kan kloppen, of het register mist ze nog.');
    return uit;
  }

  return { scenario };
};
