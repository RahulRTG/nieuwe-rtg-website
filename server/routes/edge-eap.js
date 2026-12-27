'use strict';
module.exports = kern => {
  const actor=req=>({id:'member:'+req.session.key,req});
  const route=fn=>async(req,res)=>{
    res.set('Cache-Control','no-store');
    try {
      if(!req.body || req.body.protocol!==1) return res.status(409).json({error:'EAP protocol 1 is vereist.'});
      const operation=await fn(actor(req),req.body);
      res.json({ok:true,protocol:1,operation});
    } catch(e) {res.status(e.status||503).json({error:e.status?e.message:'Uitvoeringsstatus niet bevestigd. Controleer de bestaande uitvoering; probeer niet opnieuw.'});}
  };
  const e=()=>kern.edgeEap;
  kern.app.post('/api/member/doe/eap/prepare',kern.auth,route((a,b)=>e().prepare(a,b.action,b.input)));
  kern.app.post('/api/member/doe/eap/confirm',kern.auth,route((a,b)=>{
    if(Object.keys(b).some(k=>!['protocol','id','binding','consent'].includes(k)))
      throw Object.assign(new Error('Bevestigen accepteert uitsluitend de vastgelegde uitvoering.'),{status:400});
    return e().confirm(a,b.id,b.binding,b.consent);
  }));
  kern.app.post('/api/member/doe/eap/status',kern.auth,route((a,b)=>e().status(a,b.id)));
  kern.app.post('/api/member/doe/eap/reconcile',kern.auth,route((a,b)=>e().reconcile(a,b.id)));
  kern.app.post('/api/member/doe/eap/revoke',kern.auth,route((a,b)=>e().revoke(a,b.id)));
  kern.app.post('/api/member/doe/eap/list',kern.auth,route(a=>e().list(a)));
};
