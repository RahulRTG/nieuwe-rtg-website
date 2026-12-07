/* De vrije, niet-herkende opdracht in de strikte no-AI-stand. Deze routevorm
   heeft geen recht om een endpoint of effect uit gewone taal af te leiden;
   zij geeft alleen een rolgebonden kaart waarmee het lid zelf verder kan. */
'use strict';

const { maakLiveTwin } = require('../../ai-live-twin');
const { vrijeTaakKaart } = require('../../kern/stuur/handmatig');
const { uitgevoerd } = require('../../ai-stand');

function vrijeLidopdracht({ req, aiStatus, onthoudGesprek, meting }) {
  const handmatig = vrijeTaakKaart({ vraag: req.body.q, wereld: 'member' });
  onthoudGesprek(req, handmatig.tekst);
  const stand = aiStatus();
  const antwoord = {
    ok: true, pakte: true, handmatig: true, ai: false, gedaan: false,
    antwoord: handmatig.tekst, werkkaart: handmatig.werkkaart,
    stuur: [], goedkeuringen: [], goedkeuringWereld: 'member',
    aiBeschikbaar: false, modus: stand.modus, verwerking: stand.verwerking,
    kompas: stand.kompas, uitgevoerd: uitgevoerd()
  };
  antwoord.liveTwin = maakLiveTwin({ vraag: req.body.q, context: req.body.context, wereld: 'member',
    actor: req.session.tier || 'member', stand, gedaan: false, goedkeuringen: [] });
  meting.meet(req.body.q, { ingang: 'fluister', pas: req.session.tier,
    gedekt: false, modelAntwoordde: false });
  return antwoord;
}

module.exports = { vrijeLidopdracht };
