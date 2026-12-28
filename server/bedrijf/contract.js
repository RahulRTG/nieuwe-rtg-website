/* RTG Werk OS (deellaag): de contractbibliotheek.

   De contractklok bewaakt einddatum en opzegtermijn. Na de eerste genoteerde
   ondertekening blijven de voorwaarden ongewijzigd bewaard.

   1. EEN CONTRACT MET STILZWIJGENDE VERLENGING KENT ZIJN LAATSTE OPZEGDAG, en
      die wordt UITGEREKEND uit de einddatum en de opzegtermijn -- niet met de
      hand ingevuld. Een datum die iemand overtypt, is een datum die een keer
      fout staat.
   2. HET SIGNAAL KOMT VOOR DE DEADLINE, NIET ERNA. De lijst toont wat er
      binnen de opzegtermijn valt, met het aantal dagen erbij.
   3. TEKENEN IS EEN HANDELING MET TWEE NAMEN. Een contract zonder
      wederpartij-ondertekenaar staat als concept; er is geen knop die het
      stilletjes op "actief" zet.
   4. WAT VERLOPEN IS, BLIJFT STAAN. Een aflopend contract wordt niet
      opgeruimd: bij een geschil is juist de oude tekst het bewijs. */
'use strict';

/* Elke toestandswijziging loopt via DE ENE DEUR van de gebeurtenislaag
   (./gebeurtenis.js): het veld wordt gezet EN de gebeurtenis vastgelegd, met
   actor, bron en waar nodig een reden. Buitenom schrijven merkt het vangnet
   alsnog op, maar dan zonder tijdstip -- en op deze vier families geldt dat als
   een defect. Zie de kop van ./gebeurtenis-lezen.js. */
const { werkVeld, werkOntstaan, werkBeginstand } = require('./gebeurtenis');

const SOORTEN = ['klant', 'leverancier', 'arbeid', 'huur', 'licentie', 'verwerkers',
  'geheimhouding', 'verzekering', 'vergunning', 'overig'];

module.exports = (sctx) => {
  const { app, save, schoon, nu, rid, dag, werkPoort, log, eigenVeld } = sctx;
  const C = (w) => { if (!w.contracten) w.contracten = {}; return w.contracten; };
  /* De klok staat in ./contractklok.js, gedeeld met het Ondernemers-OS: die
     heeft dezelfde berekening nodig en zou hem anders overtypen. */
  const KLOK = require('./contractklok');
  const klok = (c) => KLOK.klok(c, dag());
  const beeld = require('./contractbeeld')(klok);
  require('./contract-beheer')(sctx);

  app.post('/api/bedrijf/contract/zet', require('./contract-persoon').metActueleBron(sctx, (req, res) => {
    const g = werkPoort(req, res, 'recht'); if (!g) return;
    const titel = schoon(req.body.titel, 120);
    const wederpartij = schoon(req.body.wederpartij, 80);
    if (!titel || !wederpartij) return res.status(400).json({ error: 'Een contract heeft een titel en een wederpartij.' });
    const soort = String(req.body.soort || 'overig');
    if (!SOORTEN.includes(soort)) return res.status(400).json({ error: 'Kies een soort: ' + SOORTEN.join(', ') + '.' });
    const id = schoon(req.body.contractId, 20) || rid(5);
    const bestaand = eigenVeld(g.w.contracten || {}, id);
    // Een genoteerde ondertekening hoort bij de oorspronkelijke afspraak.
    // Een nieuwe afspraak krijgt een nieuw concept, niet de oude verklaringen.
    if (bestaand && ((bestaand.handtekeningen || []).length ||
        ['actief', 'opgezegd', 'verlopen'].includes(bestaand.status)))
      return res.status(409).json({ code: 'CONTRACT_VASTGELEGD',
        error: 'Dit contract is al ondertekend of afgesloten en blijft ongewijzigd bewaard. Maak een nieuw concept voor gewijzigde afspraken.' });
    const persoon = require('./contract-persoon').invoer(g, req.body, bestaand, soort, sctx.kern, dag);
    if (persoon.error) return res.status(persoon.status).json(persoon);
    const { medewerkerId, employmentId } = persoon;
    const c = bestaand || { id, status: 'concept', handtekeningen: [], at: nu() };
    const oudeInhoud = bestaand ? JSON.stringify(c) : null;
    const oudeWaarde = Number(c.waardeCenten || 0);
    const begint = req.body.begint || c.begint || null, eindigt = req.body.eindigt || c.eindigt || null;
    const datum = require('./praktijk-vorm').datum;
    if ((begint && !datum(begint)) || (eindigt && (!datum(eindigt) || (begint && eindigt < begint))))
      return res.status(400).json({ error: 'Gebruik geldige contractdata; de einddatum ligt niet vóór de begindatum.' });
    /* ALLES WAT IS AFGESPROKEN GAAT DOOR DEZELFDE DEUR. Wie een voorwaarde van een concept
       wijzigt, laat dat na: per veld een gebeurtenis met zijn naam, en met de reden als hij er
       een geeft. Een voorwaarde die hier buiten blijft, verandert zonder dat iemand het terugziet.

       Land en afdeling staan OP HET CONTRACT en worden nergens afgeleid. Een
       bedrijfsregel mag erop drempelen, en dan moet de waarde onbetwistbaar bij
       dit contract horen -- afleiden uit de klant zou betekenen dat een contract
       zonder klant stilzwijgend buiten elke landregel valt. Leeg = niet
       ingevuld, en een regel die op dat veld drempelt, geldt dan NIET; dat staat
       zo in regels.js en in het antwoord van /keuring. */
    const wie = { actor: g.l.naam, reden: schoon(req.body.reden, 500), bron: 'werk/contract' };
    const of = (veld, n) => schoon(req.body[veld], n) || c[veld] || null;
    const voorwaarden = { titel, wederpartij, soort, klantId: of('klantId', 20), begint, eindigt: of('eindigt', 10),
      waardeCenten: req.body.waarde != null ? Math.round(Math.max(0, Number(req.body.waarde) || 0) * 100) : (c.waardeCenten || 0),
      opzegtermijnDagen: req.body.opzegtermijnDagen != null
        ? Math.max(0, Math.min(730, parseInt(req.body.opzegtermijnDagen, 10) || 0)) : (c.opzegtermijnDagen || 0),
      stilzwijgend: req.body.stilzwijgend === true,
      verplichtingen: Array.isArray(req.body.verplichtingen)
        ? req.body.verplichtingen.slice(0, 30).map(v => schoon(v, 200)).filter(Boolean) : (c.verplichtingen || []),
      vindplaats: of('vindplaats', 200), land: (of('land', 2) || '').toUpperCase() || null, afdeling: of('afdeling', 40) };
    for (const [veld, waarde] of Object.entries({ medewerkerId, employmentId }))
      if (waarde || Object.hasOwn(c, veld) || Object.hasOwn(req.body, veld)) voorwaarden[veld] = waarde;
    if (bestaand) werkVeld(g.w, 'contract', c, voorwaarden, wie); else Object.assign(c, voorwaarden);
    C(g.w)[c.id] = c;
    if (!bestaand) {
      werkOntstaan(g.w, 'contract', c, ['wederpartij', 'soort', 'status', 'eindigt', 'waardeCenten'], wie);
      werkBeginstand(g.w, 'contract', c, Object.keys(voorwaarden));
    }
    // Ook een ongetekend concept kan al goedkeuringen dragen. Andere
    // voorwaarden bij hetzelfde bedrag zijn niet dezelfde goedgekeurde afspraak.
    let opnieuwGoedkeuren = false;
    if (oudeInhoud && oudeInhoud !== JSON.stringify(c)) {
      for (const k of c.goedkeuringen || []) if (!k.vervallen) {
        k.vervallen = { reden: 'de voorwaarden van het concept zijn gewijzigd', at: nu() };
        opnieuwGoedkeuren = true;
      }
    }
    const s = sctx.regelHerwaardeer(g.w, c, oudeWaarde, g.l.naam);
    save();
    res.json({ ok: true, contract: Object.assign({}, c, klok(c)), soorten: SOORTEN,
      ontbreekt: s.ontbreekt,
      let: opnieuwGoedkeuren
        ? 'De conceptvoorwaarden zijn gewijzigd. De eerdere goedkeuringen zijn vervallen; laat de nieuwe afspraak opnieuw beoordelen.'
        : null });
  }));

  const tekenen = require('./contract-tekenen');
  tekenen.monteer(sctx, klok);

  app.post('/api/bedrijf/contract/opzeggen', (req, res) => {
    const g = werkPoort(req, res, 'recht'); if (!g) return;
    const c = eigenVeld(g.w.contracten || {}, String(req.body.contractId || ''));
    if (!c) return res.status(404).json({ error: 'Dat contract kennen we niet.' });
    const reden = schoon(req.body.reden, 300);
    if (!reden) return res.status(400).json({ error: 'Noteer waarom dit contract wordt opgezegd.' });
    const k = klok(c);
    const gm = werkVeld(g.w, 'contract', c, { status: 'opgezegd' }, { actor: g.l.naam, reden, bron: 'werk/contract' });
    if (!gm.ok) return res.status(gm.status).json(gm);
    c.opgezegd = { reden, door: g.l.naam, op: dag(), tijdig: k.dagenTotOpzegdag == null ? null : k.dagenTotOpzegdag >= 0 };
    log(g.w, g.l, 'contract-opgezegd', c.id, reden);
    save();
    res.json({ ok: true, contract: Object.assign({}, c, klok(c)),
      let: c.opgezegd.tijdig === false
        ? 'LET OP: de laatste opzegdag was ' + k.laatsteOpzegdag + ', dat is ' + Math.abs(k.dagenTotOpzegdag) + ' dag(en) geleden. Deze opzegging is waarschijnlijk te laat; dat staat zo genoteerd in plaats van weggepoetst.'
        : null });
  });

  // De lijst kan direct na een opslag op een andere worker worden opgevraagd.
  // Lees de bevestigde voorwaarden vóór de werkpoort uit de actuele bron.
  app.post('/api/bedrijf/contracten', require('./contract-persoon').metActueleBron(sctx, (req, res) => {
    const g = werkPoort(req, res, 'recht'); if (!g) return;
    res.json(beeld.lijst(g.w.contracten, req.body.soort));
  }, 'werkruimtes'));

  sctx.startBron('contracten', 'recht', (g) => beeld.start(g.w.contracten), 'werkruimte');

  return { CONTRACTSOORTEN: SOORTEN, CONTRACTEN: C, contractKlok: klok };
};
