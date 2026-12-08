/* RTG Experience Kernel v1. Werelden orkestreren, domeinen bezitten,
   policies autoriseren, runtimes voeren uit en evidence bewijst. */
'use strict';

const { WORLD_CONTRACT } = require('./contract');
const manifesten = require('./manifesten');
const { kopie } = require('./canon');

function maakExperience({ kern, db, save, crypto, bijeen, inBundel, bewerkCollectie, nu }) {
  const opslag = require('./opslag')({ db, save, crypto, nu });
  const contexten = require('./contexts')({ kern, crypto });
  const bewijs = require('./evidence-view')({ opslag, contexten });
  const attention = require('./attention')({ crypto, opslag });
  const projecties = require('./projections')({ kern, crypto, contexten, attention, manifesten });
  const resume = require('./resume')({ opslag, contexten, manifesten, projecteer: projecties.projecteer });
  const network = require('./network')({ kern, db, crypto, contexten, manifesten,
    projecteer: projecties.projecteer });
  const commit = async fn => {
    // Alleen meedoen als de buitenbundel dezelfde duurzaamheidsbelofte doet.
    // Een gewone write-behind-bundel mag de broker niet stil degraderen.
    if (typeof inBundel === 'function' && inBundel({ duurzaam: true })) return fn();
    if (typeof bijeen === 'function') return bijeen(fn, { duurzaam: true });
    return fn();
  };
  const commitAttention = typeof bewerkCollectie === 'function' ? fn =>
    bewerkCollectie({ experiencePlatform: 'kaart' }, waarden =>
      opslag.metWortel(waarden.experiencePlatform, fn), { duurzaam: true }) : commit;
  const trustPlane = require('../bewijsvlak/runtime').current();
  const broker = require('./broker')({ crypto, opslag, projecteer: projecties.projecteer,
    contexten, kern, commit, commitAttention, network, trustPlane });
  const werkruimte = require('./workos-runtime')({ kern, bewerkCollectie, opslag, contexten, broker, crypto, trustPlane, bewijs });

  function bootstrap({ key, world, contextId, economicPrincipalRef }) {
    const bewaard = opslag.resumeLees(key);
    const w = manifesten.haal(world) ? world : (bewaard && manifesten.haal(bewaard.world) ? bewaard.world : 'living');
    const contexts = contexten.voor(key, w);
    // Alleen een impliciet oud herstelpunt mag terugvallen. Een expliciet
    // gekozen vreemde of ingetrokken context blijft door de projector geweigerd.
    const opgeslagenId = bewaard && bewaard.world === w &&
      contexts.some(c => c.id === bewaard.contextId) ? bewaard.contextId : undefined;
    const gekozenId = contextId || opgeslagenId;
    const projection = projecties.projecteer({ key, world: w, contextId: gekozenId, economicPrincipalRef });
    if (projection.error) return projection;
    return {
      ok: true, platformVersion: 1,
      principles: ['Worlds orchestrate', 'Domains own', 'Policies authorize',
        'Runtimes execute', 'Evidence proves'],
      worldContract: kopie(WORLD_CONTRACT), manifests: manifesten.publiek(),
      currentWorld: w, contexts: contexts.map(kopie),
      currentContext: projection.context, projection,
      resume: resume.voor(key, projection), intents: broker.registry(), network: network.contract()
    };
  }
  function projection(args) { return projecties.projecteer(args); }

  return { experience: {
    contract: () => kopie(WORLD_CONTRACT), manifests: manifesten.publiek,
    bootstrap, projection, resumeZet: resume.zet,
    network: network.read,
    previewWerkruimte: werkruimte.preview,
    executeWerkruimte: werkruimte.execute,
    evidenceWerkruimte: werkruimte.evidence,
    livingWorldView: (key, options) => kern.livingWorld.view(key, options),
    mediaExperiences: (key, id) => kern.livingWorld.mediaLinks(key, id),
    preview: (key, body, economicPrincipalRef, routeBeleid) => broker.preview(key, body, economicPrincipalRef, routeBeleid),
    previewVastleggen: (key, body, economicPrincipalRef, routeBeleid) =>
      commit(() => broker.preview(key, body, economicPrincipalRef, routeBeleid)),
    execute: (key, body, routeBeleid) => broker.execute(key, body, routeBeleid),
    evidence: bewijs.persoonlijk,
    intentRegistry: broker.registry
  } };
}

module.exports = { maakExperience };
