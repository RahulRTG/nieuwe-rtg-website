/* ============================================================================
   RTG Werk OS (deellaag): HANDELEN VIA DE COMMANDOBALK -- met een bon.

   Tot hier mocht de balk zoeken en openen. Handelen mocht hij niet, en de reden
   die daarbij stond was juist: een machine die zelf iets verandert in een
   werksysteem heeft een actiebon en een bevestigingsmodel nodig. Dit bestand
   is die twee.

   DE KETEN, EN ER WORDT GEEN SCHAKEL OVERGESLAGEN

     bedoeling -> plan -> geraakte objecten -> rechtencontrole -> BEVESTIGING
     door een mens -> uitvoering -> actiebon

   VIJF REGELS DIE HIER NIET TE OMZEILEN ZIJN

   1. PLANNEN VERANDERT NIETS. `/plan` leest, rekent en legt een voornemen weg;
      er komt geen taak, geen ticket en geen artikel uit. Dat is te toetsen met
      een vingerafdruk voor en na, en dat gebeurt ook.

   2. BEVESTIGEN DOET DE MENS. Een plan draagt een geheim dat één keer wordt
      getoond; zonder dat geheim voert `/doe` niets uit. Dit is dezelfde regel
      als in LIFE.md: samenstellen en klaarzetten mag een machine, bevestigen
      niet.

   3. HET RECHT WORDT BIJ DE UITVOERING OPNIEUW GEREKEND. Niet alleen bij het
      plan. Anders is een plan dat om tien uur is gemaakt om elf uur nog
      uitvoerbaar terwijl de rol om half elf is ingetrokken -- en dan is een
      tijdelijke rol een permanente.

   4. EEN PLAN IS VAN EEN PERSOON EN VOOR EEN KEER. Het geheim van een ander
      lid werkt niet, en een tweede uitvoering ook niet.

   5. DE BEDOELING WORDT MET REGELS GELEZEN EN NIET MET EEN MODEL. CLAUDE.md
      zegt het al: controleerbare extractie gebruikt geen model. Wat de zeef
      niet begrijpt, wordt geen plan -- er komt dan een eerlijk "dit begrijp ik
      niet" in plaats van een gok die iemand bevestigt omdat er een knop staat.
   ========================================================================== */
'use strict';
const { nu: klokNu } = require('../lib/klok');

const { GELDIG_MS } = require('./handeling-bevestiging');
const { werkStaat } = require('../db/blijvend');

const regelhandeling = require('./handeling-regel');

module.exports = (sctx) => {
  const { app, save, nu, rid, werkPoort } = sctx;
  const commit = require('./handeling-commit')(sctx.kern);

  /* Lezen maakt geen plannenla; de voorsteleigenaar maakt die pas bij schrijven. */
  const Pkijk = (w) => (w && w.handelplannen && typeof w.handelplannen === 'object') ? w.handelplannen : {};

  /* Verlopen voornemens opruimen bij elke aanraking. Een plannenlijst die
     alleen groeit, is een lijst met geheimen die niemand meer bekijkt. */
  function veeg(w) {
    const p = Pkijk(w);
    const grens = klokNu() - GELDIG_MS;
    for (const id of Object.keys(p)) if (Date.parse(p[id].at) < grens) delete p[id];
  }

  /* De uitvoering per handeling staat in ./handeling-uitvoering.js, naast de lijst. */
  const voerUit = require('./handeling-uitvoering')({ rid, nu, zetWie: (...a) => sctx.zetWie(...a),
    regelUitvoeren: (g, plan) => regelhandeling.voerUit(sctx, g, plan) });
  const rondAf = require('./handeling-afronding')({ voerUit, rid, nu, log: (...a) => sctx.log(...a) });
  const voerOpdrachtUit = require('./handeling-opdracht')({ rondAf });
  const maakVoorstel = require('./handeling-voorstel')(sctx);

  /* ---------- 1. het plan ---------- */
  app.post('/api/bedrijf/handeling/plan', commit((req, res, onthoud) => {
    const g = werkPoort(req, res); if (!g) return;
    if (g.alleenLezen) return res.status(403).json({ error: 'Deze werkcontext is alleen-lezen.', recht: 'schrijven', plan: null });
    onthoud(g.w);
    veeg(g.w);
    const uit = maakVoorstel(g, req.body);
    save();
    res.status(uit.status).json(uit.body);
  }));

  /* ---------- 2. de uitvoering ---------- */
  app.post('/api/bedrijf/handeling/doe', commit((req, res, onthoud) => {
    const g = werkPoort(req, res); if (!g) return;
    if (g.alleenLezen) return res.status(403).json({ error: 'Deze werkcontext is alleen-lezen.', recht: 'schrijven' });
    onthoud(g.w);
    veeg(g.w);
    const uit = voerOpdrachtUit(g, req.body);
    save();
    if (uit.staat) werkStaat();
    res.status(uit.status).json(uit.body);
  }));

  /* ---------- 3. de bonnen ---------- */
  app.post('/api/bedrijf/handeling/bonnen', (req, res) => {
    const g = werkPoort(req, res); if (!g) return;
    return require('./handeling-bonnen')(g, req.body, res);
  });
  return { maakVoorstel, voerOpdrachtUit };
};
