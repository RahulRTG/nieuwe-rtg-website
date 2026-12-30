'use strict';
module.exports = ({ app, auth }, uitvoering) => {
  const actor=req=>({id:'member:'+req.session.key,req});
  const route=fn=>async(req,res)=>{
    res.set('Cache-Control','no-store');
    try {
      if(!req.body || req.body.protocol!==1) return res.status(409).json({error:'EAP protocol 1 is vereist.'});
      const operation=await fn(actor(req),req.body);
      res.json({ok:true,protocol:1,operation});
    } catch(e) {res.status(e.status||503).json({error:e.status?e.message:'Uitvoeringsstatus niet bevestigd. Controleer de bestaande uitvoering; probeer niet opnieuw.'});}
  };
  app.post('/api/member/doe/eap/prepare',auth,route((a,b)=>uitvoering.prepare(a,b.action,b.input)));
  app.post('/api/member/doe/eap/confirm',auth,route((a,b)=>{
    if(Object.keys(b).some(k=>!['protocol','id','binding','consent'].includes(k)))
      throw Object.assign(new Error('Bevestigen accepteert uitsluitend de vastgelegde uitvoering.'),{status:400});
    return uitvoering.confirm(a,b.id,b.binding,b.consent);
  }));
  app.post('/api/member/doe/eap/status',auth,route((a,b)=>uitvoering.status(a,b.id)));
  app.post('/api/member/doe/eap/reconcile',auth,route((a,b)=>uitvoering.reconcile(a,b.id)));
  app.post('/api/member/doe/eap/revoke',auth,route((a,b)=>uitvoering.revoke(a,b.id)));
  app.post('/api/member/doe/eap/list',auth,route(a=>uitvoering.list(a)));
};
