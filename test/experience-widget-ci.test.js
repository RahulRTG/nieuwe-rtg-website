'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {select}=require('../scripts/lib/experience/execution');
const {required}=require('../scripts/lib/experience/typed');
const contract=require('../experience-architecture/coverage-contract.json');
const signatures=require('../experience-architecture/signatures.json');
const root=path.resolve(__dirname,'..'),args=['--prove','--proof-group=widgets'];

test('widgetselectie neemt nieuwe getypeerde producers automatisch eenmaal mee',()=>{
  const proofs=[{id:'screen',test:'test/screen.js'},{id:'first',test:'test/first.js'},
    {id:'future-owner',test:'test/future.js'}];
  const cells=[{proof:'screen',instrument:'test/screen.js',subjectType:'screen'},
    ...['surface-switch','restart'].map(requirement=>({proof:'first',instrument:'test/first.js',subjectType:'widget',requirement})),
    {proof:'future-owner',instrument:'test/future.js',subjectType:'widget'}];
  assert.deepEqual(select(proofs,args,cells),proofs.slice(1),'iedere geregistreerde widgetproducer moet worden uitgevoerd');
  for(const invalid of [[],[{proof:'missing',instrument:'test/missing.js',subjectType:'widget'}],
    [{proof:'first',instrument:'test/wrong.js',subjectType:'widget'}]]) assert.throws(()=>select(proofs,args,invalid));
  assert.throws(()=>select([...proofs,proofs[1]],args,cells));
});

test('werkelijk widgetcontract en uitvoeringsselectie hebben exact dezelfde instrumenten',()=>{
  const proofs=[...new Map(contract.executedProofs.map(b=>[b.proof,{id:b.proof,test:b.instrument}])).values()];
  const bindings=required(contract,signatures,proofs),widgets=bindings.filter(b=>b.subjectType==='widget');
  assert.ok(widgets.length>0);
  const selected=select(proofs,args,bindings);
  assert.deepEqual(new Set(selected.map(p=>p.id)),new Set(widgets.map(b=>b.proof)));
  for(const proof of selected) assert.ok(fs.existsSync(path.join(root,proof.test)));
});

test('bestaande Edge CI voert widgetgroep verplicht uit en bewaart ook mislukt bewijs',()=>{
  const workflow=fs.readFileSync(path.join(root,'.github/workflows/edge-velocity.yml'),'utf8');
  const job=workflow.split('  widget-proof:\n')[1]?.split('\n  contract:')[0];
  assert.ok(job,'widgetbewijs moet een eigen job binnen bestaande Edge CI behouden');
  const contractJob=workflow.split('  contract:\n')[1];
  assert.match(contractJob,/needs: \[widget-proof, widget-test-sensitivity\]/);
  assert.match(contractJob,/test\/experience-widget-ci\.test\.js/);
  assert.match(contractJob,/    if: always\(\)/);
  assert.ok(contractJob.includes('WIDGET_PROOF: ${{ needs.widget-proof.result }}'));
  assert.ok(contractJob.includes('WIDGET_SENSITIVITY: ${{ needs.widget-test-sensitivity.result }}'));
  const command=contractJob.match(/run: (test "\$WIDGET_PROOF"[^\n]+)/)?.[1];
  assert.ok(command);
  for(const a of ['success','failure','skipped','cancelled']) for(const b of ['success','failure','skipped','cancelled']) {
    const result=require('node:child_process').spawnSync('sh',['-c',command],{env:{WIDGET_PROOF:a,WIDGET_SENSITIVITY:b}});
    assert.equal(result.status===0,a==='success'&&b==='success','alleen twee werkelijk geslaagde jobs geven doorgang');
  }
  assert.doesNotMatch(job,/continue-on-error|\|\|\s*true|--proof=/);
  assert.match(job,/run: npm run experience:widgets\s*\n/);
  assert.equal((job.match(/\bif:/g)||[]).length,1,'alleen artefactbewaring mag conditioneel zijn');
  assert.match(job,/if: always\(\)[\s\S]*uses: actions\/upload-artifact@/);
  assert.match(job,/path: artifacts\/experience\//);
  assert.match(job,/if-no-files-found: error/);
  assert.match(job,/test\/experience-widget-ci\.test\.js/);
  for(const input of ['experience/**','experience-architecture/**','test/**','scripts/**','public/**','server/**'])
    assert.ok(workflow.includes("- '"+input+"'"),'CI mist invoer '+input);
  assert.equal(require('../package.json').scripts['experience:widgets'],'node scripts/experience.js --prove --proof-group=widgets');
});

test('extra controle gebruikt de bestaande motor in een afzonderlijke CI-checkout',()=>{
  const workflow=fs.readFileSync(path.join(root,'.github/workflows/edge-velocity.yml'),'utf8');
  const job=workflow.split('  widget-test-sensitivity:\n')[1]?.split('\n  widget-proof:')[0];
  assert.ok(job);
  assert.match(job,/uses: actions\/checkout@/);
  assert.match(job,/run: node scripts\/widget-proof-mutations\.js "\$RUNNER_TEMP\/widget-mutaties"/);
  assert.match(job,/run: node scripts\/mutatie\.js --gericht="\$RUNNER_TEMP\/widget-mutaties\/cases\.json"/);
  assert.doesNotMatch(job,/continue-on-error|\|\|\s*true/);
  assert.equal((job.match(/\bif:/g)||[]).length,1);
  const spec=require('../scripts/widget-proof-mutations').declaration('/tmp/widget-mutation-unit');
  assert.equal(spec.cases.length,10);
  assert.equal(new Set(spec.cases.map(entry=>entry.test)).size,spec.cases.length,'iedere foutinjectie heeft een afzonderlijk toetsinstrument');
  for(const entry of spec.cases) {
    assert.ok(workflow.includes(entry.test),'gerichte toets ontbreekt in reguliere CI: '+entry.test);
    assert.match(entry.sourceSha256,/^[a-f0-9]{64}$/);
    assert.match(entry.testSha256,/^[a-f0-9]{64}$/);
  }
});
