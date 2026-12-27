'use strict';
const http=require('node:http');
const { sign, digest }=require('../../server/lib/eap-recovery-signature');
const verifyRecovery=require('./eap-recovery-verification');
module.exports=({store,signingKey,now=Date.now})=>http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
  if(req.method!=='POST'||req.url!=='/eap/witness'){res.writeHead(404);res.end('{}');return;}
  let bytes=0;const chunks=[];
  try{
    for await(const part of req){bytes+=part.length;if(bytes>1024*1024)throw Object.assign(Error('Request too large'),{status:413});chunks.push(part);}
    const envelope=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const result=store.execute(envelope);
    const payload={protocol:1,requestId:envelope.payload.requestId,requestDigest:digest(envelope),issuedAt:now(),result,
      ...(envelope.payload.command==='inspect'&&store.kind!=='trust-anchor'?{recovery:verifyRecovery(result,now())}:{})};
    res.end(JSON.stringify(sign(payload,signingKey)));
  }catch(e){res.writeHead(e.status||400);res.end(JSON.stringify({error:e.status?e.message:'Witness request rejected'}));}
});
