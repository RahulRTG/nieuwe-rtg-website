'use strict';
// Closed transition relation. There is deliberately no return to authorized.
// A future retry protocol must prove absence of effects and obtain fresh consent.
const transitions = Object.freeze({
  prepared:['authorized','revoked','expired'], authorized:['executing'],
  executing:['uncertain','needs_review','succeeded'], uncertain:['needs_review','succeeded'],
  needs_review:['succeeded'], succeeded:[], revoked:[], expired:[]
});
function eapStatusOvergang(r,state,reason,time) {
  if(time < r.updatedAt) throw Object.assign(new Error('EAP-klok loopt terug.'),{status:409});
  if(!transitions[r.state] || !transitions[r.state].includes(state))
    throw Object.assign(new Error('Ongeldige EAP-statusovergang.'),{status:409});
  r.state=state; r.revision++; r.updatedAt=time;
  r.history.push({state,at:time,reason});
}
module.exports={transitions,transition:eapStatusOvergang};
