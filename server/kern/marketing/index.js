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

module.exports = ({ db, save, schoon, model, uitgangen, klanten, web, cijfers, salon, finance: financeBron, support: supportBron, gastchats, gastToegang, pipeline: pipelineBron, delivery: deliveryBron, financeOchtend }) => {
  const journaal = require('./journaal')({ db, keten });
  const dossier = require('./dossier')({ db, save, schoon, journaal });
  const aanmelding = require('./aanmelding')({ db, save });
  /* De balie vraagt de ontvangers pas bij goedkeuren; de draaiboeken staan daarom
     na de balie en worden hier laat gebonden. */
  let draaiboeken = null, support = null;
  const balie = require('./balie')({ db, save, schoon, dossier, uitgangen, journaal, support: () => support,
    ontvangers: (code, regel) => (draaiboeken ? draaiboeken.ontvangers(code, regel) : []) });
  /* Een lokaal model mag de opzet van de agents herschrijven (./schrijver.js). */
  const schrijver = require('./schrijver')({ model, toets, aiVrij: () => isAiVrij() });
  const agents = require('./agents')({ schoon, dossier, balie, schrijver });
  const fo = financeOchtend ? require('./finance-ochtend')({ bron: financeOchtend }) : null;
  const ochtend = require('./ochtend')({ balie, cijfers, extra: fo ? (code) => fo.regels(code) : null });
  draaiboeken = require('./draaiboeken')({ schoon, dossier, balie, aanmelding, klanten });
  const repurposer = require('./hergebruik')({ dossier, balie, agents });
  /* De Search-afdeling leest de site en de zoektellingen door `web` (MARKETING.md par. 3.5). */
  const vindbaar = require('./vindbaar')({ dossier, balie, web });
  /* De Analytics Loop (MARKETING.md par. 0.7): wat een goedgekeurd voorstel opleverde. */
  const analyse = require('./analyse')({ balie, salon });
  /* De Finance-afdeling (MARKETING.md par. 6.5) op dezelfde balie. */
  const finance = require('./finance')({ dossier, balie, bron: financeBron });
  /* De Support-afdeling (MARKETING.md par. 6.4): antwoorden op gastchats,
     het zaakpostvak en Werk OS-tickets. */
  const teampost = require('./teampost')({ db, save });
  support = require('./support')({ dossier, balie, bron: gastchats, toegang: gastToegang, bronnen: supportBron && Object.assign({}, supportBron,
    { teampost: (c) => { const k = teampost.koppeling(c); return k && supportBron.team ? supportBron.team(k.teamId) : []; } }) });
  /* De Pipeline-afdeling (MARKETING.md par. 6.2): offertes opvolgen, gesprek voorbereiden. */
  const pipeline = require('./pipeline')({ dossier, balie, bron: pipelineBron });
  /* De Delivery-afdeling (MARKETING.md par. 6.6): kickoff en wekelijkse stand van een klus. */
  const delivery = require('./delivery')({ dossier, balie, bron: deliveryBron });
  /* De startgids (./start.js): vier stappen, gelezen uit wat er al staat. */
  const start = require('./start')({ dossier, balie, aanmelding });
  /* Het lokale model bij de afdelingen (./proza.js): na hun eigen opzet, alleen proza. */
  const proza = require('./proza')({ balie, dossier, schrijver, actief: () => !!model && !isAiVrij() });
  const metModel = (afd, ...namen) => Object.assign({}, afd, ...namen.map((n) => ({ [n]: proza.na(afd[n]) })));
  return { start, dossier, balie, agents, ochtend, aanmelding, draaiboeken, repurposer, vindbaar, analyse, finance: metModel(finance, 'herinneringen'), support: metModel(support, 'antwoordVoorstellen'), teampost, pipeline: metModel(pipeline, 'opvolgen'), delivery: metModel(delivery, 'kickoffs', 'updates'), metModel: proza.na };
};
