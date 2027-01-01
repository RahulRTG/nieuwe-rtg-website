/* Beide bestaande clients over echte HTTPS. Dit toetst transportconfiguratie en
   berichtinteroperabiliteit met Node/OpenSSL, geen cryptografische algoritmen. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const https=require('node:https'),crypto=require('node:crypto');
const {sign,verify,digest}=require('../server/lib/eap-recovery-signature');
const {luister,sluit}=require('./lib/handdruk');
const {ec,inKind}=require('./lib/tls-kind').vertrouwen(['edge.bel.example']);
const paar=()=>{const p=crypto.generateKeyPairSync('ed25519');return {
  privateKey:p.privateKey.export({type:'pkcs8',format:'pem'}),publicKey:p.publicKey.export({type:'spki',format:'pem'})};};
for(const [naam,opties,open] of [
  ['huisprofiel',{minVersion:'TLSv1.3',ecdhCurve:'X25519MLKEM768'},true],
  ['ander TLS 1.3-profiel',{minVersion:'TLSv1.3',ecdhCurve:'X25519'},false],
  ['TLS 1.2',{maxVersion:'TLSv1.2'},false]
])test('Edge-planmotor en uitvoeringsregister volgen het centrale transport: '+naam,async()=>{
  const app=paar(),witness=paar(),ontvangen=[];
  const server=https.createServer({...ec,...opties},(q,s)=>{
    const chunks=[];q.on('data',c=>chunks.push(c));q.on('end',()=>{
      const body=JSON.parse(Buffer.concat(chunks).toString());ontvangen.push(q.url);
      if(q.url==='/api/reken/edge/plan') {
        assert.deepEqual(body,{versie:1,afhankelijkheden:[[]]});
        s.end(JSON.stringify({versie:1,golven:[[0]]}));return;
      }
      assert.equal(q.url,'/witness');assert.equal(verify(body,app.publicKey),true);
      s.end(JSON.stringify(sign({protocol:1,requestId:body.payload.requestId,requestDigest:digest(body),
        issuedAt:Date.now(),result:{epoch:1,blocked:true}},witness.privateKey)));
    });
  });
  server.on('tlsClientError',()=>{});
  const poort=await luister(server);
  try {
    const {uit}=await inKind(async x=>{
      const url='https://edge.bel.example:'+x.poort;
      const motor=require('./server/kern/stuur/edge-planmotor')({env:{RTG_MOTOR_REKEN_URL:url}});
      const plan={uitvoerbaar:true,stappen:[{id:'a',afhankelijkVan:[]}],golven:[['a']]};
      const native=await motor(plan);
      const client=require('./server/lib/eap-witness-client')({url:url+'/witness',tenant:'proef',
        privateKey:x.privateKey,publicKey:x.publicKey});
      let register;try{register={ok:true,state:await client.request('head')};}
      catch(e){register={ok:false,code:e.code};}
      return {native,register};
    },{poort,privateKey:app.privateKey,publicKey:witness.publicKey});
    assert.equal(uit.native.geldig,open);assert.equal(uit.native.bron,'rust');
    assert.equal(uit.register.ok,open);
    if(open){assert.deepEqual(uit.register.state,{epoch:1,blocked:true});assert.deepEqual(ontvangen,['/api/reken/edge/plan','/witness']);}
    else{assert.equal(uit.register.code,'RTG_TLS_GEEN_HYBRIDE');assert.deepEqual(ontvangen,[]);}
  }finally{await sluit(server);}
});
