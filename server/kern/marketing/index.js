/* ============================================================================
   HET MARKETINGTEAM VAN EEN ZAAK -- een laag in WorkOS (MARKETING.md).

   Drie dingen zijn nieuw: het merkdossier (./dossier.js), de marketingbalie
   (./balie.js) de marketingochtend
   (./ochtend.js), een lezing zonder eigen opslag, en de draaiboeken voor nurture
   en win-back (./draaiboeken.js) met de aanmeldingen (./aanmelding.js). De eerste agents staan in
   ./agents.js, de Repurposer in ./hergebruik.js, de Search-afdeling in ./vindbaar.js,
   en de Analytics Loop in ./analyse.js. De Finance-afdeling (./finance.js)
   legt haar voorstellen op dezelfde balie, net als Support (./support.js). De agents van het team zijn geen
   apps maar voorstelmakers: zij leggen een voorstel op de balie, en wie het
   uitvoert is de bestaande eigenaar van de uitgang. Die eigenaar wordt
   aangereikt (`uitgangen`), niet opgehaald -- zie de kop van ./balie.js. */
'use strict';

/* De hashketen van het huis wordt hier aangereikt aan het journaal (./journaal.js). */
const keten = require('../../lib/keten');
const { isAiVrij } = require('../../lib/ai-vrij');
const { toets } = require('./vorm');

module.exports = ({ db, save, schoon, model, uitgangen, klanten, web, cijfers, salon, finance: financeBron, support: supportBron, pipeline: pipelineBron, delivery: deliveryBron, financeOchtend, meelezers, balieSlot }) => {
  /* Waar de balie en haar journaal staan: in de opslag, of even in een eigen handeling. */
  const plek = require('./balie-plek')({ db, save, slot: balieSlot });
  const journaal = require('./journaal')({ db: plek.db, keten });
  const dossier = require('./dossier')({ db: plek.db, save: plek.save, schoon, journaal, inSlot: plek.inSlot });
  const aanmelding = require('./aanmelding')({ db, save });
  /* De balie vraagt de ontvangers pas bij goedkeuren; de draaiboeken staan daarom
     na de balie en worden hier laat gebonden. */
  let draaiboeken = null;
  /* Welk teampostvak er NU bij de zaak hoort (./teampost.js): de balie verbergt wat uit een ander komt. */
  const teampost = require('./teampost')({ db, save, teamNu: supportBron && supportBron.teamNu });
  const balie = require('./balie')({ db: plek.db, save: plek.save, schoon, dossier, uitgangen, journaal, meelezers, gekoppeldTeam: teampost.team, gastOpen: supportBron && supportBron.gastOpen,
    ontvangers: (code, regel) => (draaiboeken ? draaiboeken.ontvangers(code, regel) : []) });
  /* Een lokaal model mag de opzet van de agents herschrijven (./schrijver.js). */
  const schrijver = require('./schrijver')({ model, toets, aiVrij: () => isAiVrij() });
  const agents = require('./agents')({ schoon, dossier, balie, schrijver, inSlot: plek.inSlot });
  const fo = financeOchtend ? require('./finance-ochtend')({ bron: financeOchtend }) : null;
  const ochtend = require('./ochtend')({ balie, cijfers, extra: fo ? (code) => fo.regels(code) : null });
  /* De rem op de nieuwsbrief deelt het draaiboek met de PR-kamer (./nieuwsbrief.js). */
  const brief = require('./nieuwsbrief')({ db, save });
  draaiboeken = require('./draaiboeken')({ schoon, dossier, balie, aanmelding, klanten, brief });
  const repurposer = require('./hergebruik')({ dossier, balie, agents });
  /* De Search-afdeling leest de site en de zoektellingen door `web` (MARKETING.md par. 3.5). */
  const vindbaar = require('./vindbaar')({ dossier, balie, web });
  /* De Analytics Loop (MARKETING.md par. 0.7): wat een goedgekeurd voorstel opleverde. */
  const analyse = require('./analyse')({ balie, salon });
  /* De Finance-afdeling (MARKETING.md par. 6.5) op dezelfde balie. */
  const finance = require('./finance')({ dossier, balie, bron: financeBron });
  /* De Support-afdeling (MARKETING.md par. 6.4): antwoorden op gastchats,
     het zaakpostvak en Werk OS-tickets. */
  const support = require('./support')({ dossier, balie, bronnen: supportBron && Object.assign({}, supportBron,
    { teampost: (c) => { const id = teampost.team(c); return id && supportBron.team ? supportBron.team(c, id) : []; } }) });
  /* De Pipeline-afdeling (MARKETING.md par. 6.2): offertes opvolgen, gesprek voorbereiden. */
  const pipeline = require('./pipeline')({ dossier, balie, bron: pipelineBron });
  /* De Delivery-afdeling (MARKETING.md par. 6.6): kickoff en wekelijkse stand van een klus. */
  const delivery = require('./delivery')({ dossier, balie, bron: deliveryBron });
  /* De startgids (./start.js): vier stappen, gelezen uit wat er al staat. */
  const start = require('./start')({ dossier, balie, aanmelding });
  /* Het lokale model bij de afdelingen (./proza.js): na hun eigen opzet, alleen proza. */
  const proza = require('./proza')({ balie, dossier, schrijver, actief: () => !!model && !isAiVrij(), inSlot: plek.inSlot });
  const metModel = (afd, ...namen) => Object.assign({}, afd, ...namen.map((n) => ({ [n]: proza.na(afd[n]) })));
  return { start, dossier, balie, agents, ochtend, aanmelding, draaiboeken, repurposer, vindbaar, analyse, finance: metModel(finance, 'herinneringen'), support: metModel(support, 'antwoordVoorstellen'), teampost, pipeline: metModel(pipeline, 'opvolgen'), delivery: metModel(delivery, 'kickoffs', 'updates'), metModel: proza.na };
};
