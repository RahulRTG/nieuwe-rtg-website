'use strict';
const fs=require('node:fs');
const config=JSON.parse(fs.readFileSync(process.env.EAP_TEST_CONFIG,'utf8'));
const store=require(config.purpose==='trust-anchor'?'../../scripts/lib/eap-trust-anchor-store':'../../scripts/lib/eap-witness-store')({file:config.database,tenant:config.tenant,keys:config.keys});
if(process.env.EAP_TEST_CRASH_RECEIPT==='1'){const execute=store.execute;store.execute=e=>{const out=execute(e);if(e.payload.command==='receipt')process.kill(process.pid,'SIGKILL');return out;};}
const server=require('../../scripts/lib/eap-witness-http')({store,signingKey:fs.readFileSync(config.signingKeyFile,'utf8')});
server.listen(0,'127.0.0.1',()=>process.send({port:server.address().port}));
