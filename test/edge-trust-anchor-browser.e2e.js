/* Real mobile Edge + Rust + EAP + separate witness/anchor + travel owner.
   Local independent processes only: no production hosting or external supplier. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {startServer,stop,laadPlaywright,browserOpties,geenBrowser,maakBetaaldRtgTestaccount}=require('./helper');
const {startEchteMotor}=require('./lib/echte-motor');
const {edgeUit}=require('./lib/edge-uit');
const {digest}=require('../server/lib/eap-recovery-signature');
const pw=laadPlaywright();
test('mobile Edge executes through Trust Anchor and preserves uncertainty when the anchor fences the next action',{skip:geenBrowser(pw)},async t=>{
 const witness=await require('./lib/eap-witness-fixture')(t),anchor=await require('./lib/eap-anchor-fixture')(t);
 await witness.bootstrap();await anchor.checkpoint(1,false,digest(null));
 const signingKeyFile=path.join(witness.root,'application.pem'),configFile=path.join(witness.root,'client.json');
 fs.writeFileSync(signingKeyFile,witness.privateKeys.application,{mode:0o600});
 fs.writeFileSync(configFile,JSON.stringify({url:witness.url,tenant:'rtg-test',publicKey:witness.keys.receiver,signingKeyFile,trustAnchors:[anchor.reader()]}));
 const motor=await startEchteMotor();t.after(()=>motor.stop());
 const srv=await startServer({env:{SMTP_URL:'',RTG_AI_UIT:'1',RTG_DATA_DIR:witness.app,RTG_EAP_WITNESS_CLIENT_FILE:configFile,RTG_MOTOR_REKEN_URL:motor.url,RTG_EDGE_RUST:'motor'}});
 t.after(()=>stop(srv.child));
 let token;
 async function post(url,body={}){const r=await fetch(srv.base+url,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();}
 const email='anchor-edge-'+Date.now()+'@e.test';
 token=(await post('/api/auth/register',{name:'Anchor Edge',email,password:'geheim123',phone:'0612987345',geboortedatum:'1980-01-01',tier:'rtg',pasApp:'rtg'})).token;
 maakBetaaldRtgTestaccount(witness.app,email);
 const browser=await pw.chromium.launch(browserOpties(pw));t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await context.addInitScript(token=>{localStorage.setItem('rtg_member_token',token);localStorage.setItem('rtg_lang','nl');localStorage.setItem('rtg_cookieinfo_v1','1');},token);
 let confirms=0;
 async function open(){const p=await context.newPage();p.on('request',r=>{if(r.url().endsWith('/api/member/doe/eap/confirm'))confirms++;});await p.goto(srv.base+'/apps/reisbureau.html');await p.locator('#lijst [data-id]').first().waitFor();return p;}
 async function prepare(page,index){
  await page.locator('#lijst [data-id]').nth(index).click();
  const response=page.waitForResponse(r=>r.url().endsWith('/api/member/doe/eap/prepare'));
  await edgeUit(page);await page.locator('[data-ds-edge="acties"]').click();await page.locator('[data-ds-action-id="travel.edge.continue"]').click();
  const http=await response;assert.equal(http.status(),200);const operation=(await http.json()).operation;
  await page.locator('#rBoek').waitFor({state:'visible'});return operation;
 }
 let page=await open();const revoked=await prepare(page,0);
 await post('/api/member/doe/eap/revoke',{protocol:1,id:revoked.id});
 await page.locator('#rBoek').click();
 await page.waitForFunction(()=>/toestemming is ingetrokken/.test(document.querySelector('#rStatus').textContent));
 assert.equal((await post('/api/reisbureau/mijn')).aanvragen.length,0);
 assert.equal(await page.locator('#rStatus').getAttribute('aria-atomic'),'true');
 assert.equal(await page.locator('#rBoek').isVisible(),false);
 await page.locator('#rReview').click();await page.locator('#rBoek').waitFor({state:'visible'});
 const first=(await post('/api/member/doe/eap/list',{protocol:1})).operation.find(r=>r.state==='prepared');
 const registered=(await witness.inspect()).operations[first.id];
 assert.equal((await witness.command('authority','grant',{subject:registered.subject,action:registered.action,epoch:1,decision:'allow',validUntil:Date.now()+60000})).status,200);
 await page.locator('#rBoek').click();await page.waitForFunction(()=>/aanvraag is ontvangen/i.test(document.querySelector('#rStatus').textContent));
 assert.equal((await post('/api/reisbureau/mijn')).aanvragen.length,1);await page.close();
 page=await open();const second=await prepare(page,1);await anchor.checkpoint(2,true,digest(null));
 await page.locator('#rBoek').click();await page.waitForFunction(()=>/uitkomst is onbekend/i.test(document.querySelector('#rStatus').textContent));
 const status=(await post('/api/member/doe/eap/status',{protocol:1,id:second.id})).operation;assert.equal(status.state,'uncertain');
 assert.equal((await post('/api/reisbureau/mijn')).aanvragen.length,1);
 await edgeUit(page);await page.locator('[data-ds-edge="acties"]').click();const action=page.locator('[data-ds-action-id="travel.edge.continue"]');
 assert.match(await action.textContent(),/ontvangst/i);await action.click();
 await page.waitForFunction(()=>/uitkomst is nog onbekend/i.test(document.querySelector('#rStatus').textContent));
 assert.equal(confirms,3,'Edge only reconciles; it never resubmits the fenced operation');
 await page.close();page=await open();await page.locator('#lijst [data-id]').nth(1).click();
 await page.waitForFunction(()=>/eerdere uitvoering/i.test(document.querySelector('#rStatus').textContent));
 assert.equal(await page.locator('#rBoek').isVisible(),false);assert.equal(confirms,3);
 await page.close();await motor.stop();page=await open();
 await page.locator('#lijst [data-id]').nth(2).click();await page.locator('#rReview').click();
 await page.waitForFunction(()=>/Uitvoering tijdelijk geblokkeerd/.test(document.querySelector('#rStatus').textContent));
 assert.match(await page.locator('#rStatus').textContent(),/nog niet verstuurd/);
 assert.doesNotMatch(await page.locator('#rStatus').textContent(),/epoch|claim|Rust|Anchor|503/);
 assert.equal(await page.locator('#rBoek').isVisible(),false);assert.equal(confirms,3);
 assert.equal((await post('/api/reisbureau/mijn')).aanvragen.length,1);
});
