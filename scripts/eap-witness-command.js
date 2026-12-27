#!/usr/bin/env node
/* Offline role holder. This does not generate keys, grant itself authority,
   import restored permissions, or infer domain evidence. */
'use strict';
const fs=require('node:fs');
(async()=>{
  const [configFile,command,bodyFile,...extra]=process.argv.slice(2);
  if(!configFile||!command||extra.length)throw Error('Usage: node scripts/eap-witness-command.js <role-config.json> <command> [body.json]');
  const config=JSON.parse(fs.readFileSync(configFile,'utf8'));
  if(!['application','operator','domain','authority'].includes(config.role))throw Error('Explicit role required');
  config.privateKey=fs.readFileSync(config.signingKeyFile,'utf8');
  const client=require('../server/lib/eap-witness-client')(config,config.role);
  const body=bodyFile?JSON.parse(fs.readFileSync(bodyFile,'utf8')):{};
  // Operator must name the reviewed revision; never silently refresh a signed
  // release/authority request against a different state.
  if(!['inspect','head'].includes(command)&&!Number.isSafeInteger(body.expectedRevision))throw Error('Inspect first and supply expectedRevision');
  if(command==='approve-checkpoint'){
    if(config.role!=='authority')throw Error('Independent authority role required');
    const {sign}=require('../server/lib/eap-recovery-signature');
    const at=Date.now();
    const approval=sign({protocol:1,tenant:config.tenant,role:'authority',command:'checkpoint',body,
      requestId:require('node:crypto').randomUUID(),issuedAt:at,expiresAt:at+60000},config.privateKey);
    process.stdout.write(JSON.stringify(approval,null,2)+'\n');return;
  }
  const result=await client.request(command,body,true);
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
