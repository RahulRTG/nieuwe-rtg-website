'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');

for (const store of ['json', 'sqlite']) for (const ontvangst of [false, true])
test(store + ': zakelijke werkkopie bewaart quota, taak en bon samen; Experience-ontvangst ' + ontvangst, t => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-werkcommit-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const env = { ...process.env, RTG_STORE: store, RTG_DATA_DIR: map, DATABASE_URL: '', PG_URL: '',
    REDIS_URL: '', RTG_ENC_KEY: '', RTG_VERRAAD: '', NODE_ENV: 'test', RTG_SAVE_MS: '3600000' };
  const draai = code => spawnSync(process.execPath, ['-e', code], {
    cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 15000 });
  const r = draai(`
    const assert=require('node:assert/strict'),d=require('./server/db');d.load();
    const plan={id:'P',handeling:'taak.maak',werkruimte:'W',lidId:'L',door:'Pia',
      bedoeling:'maak taak Controle',samenvatting:'Controle',at:'2026-12-08',velden:{titel:'Controle'}};
    const data={tenants:{T:{org:'T',werkruimtes:['W'],contract:{pakket:'proef',apiPerUur:1}}},
      werkruimtes:{W:{code:'W',leden:{L:{id:'L',rtgKey:'user-42',status:'actief',rollen:[{id:'projectleider'}]}},handelplannen:{P:plan}}}};
    const niet=()=>{throw Error('cache of save buiten werkkopie')};
    const kern={accounts:{isActief:a=>a.actief===1},tenant:{register:{vanWerkruimte:niet},
      contract:require('./server/kern/tenant/contract')({db:{get data(){return niet()}},save:niet})}};
    process.env.NODE_ENV='production';
    const deuren=require('./server/bedrijf/deuren')({kern,W:niet});
    const rollen=require('./server/bedrijf/rollen')({app:{post(){}},...deuren,dag:()=> '2026-12-08',save:niet});
    process.env.NODE_ENV='test';
    const identiteit=require('./server/bedrijf/productie-identiteit')({productie:true});
    const opslag=${ontvangst} ? require('./server/kern/experience/opslag')({db:d.db,save:niet,crypto:require('node:crypto')}) : null;
    const commit=require('./server/bedrijf/experience-commit')({kern,werkPoort:rollen.werkPoort},identiteit,d.bewerkCollectie,opslag);
    let id=0;const deps={rid:()=> 'id-'+ ++id,nu:()=> '2026-12-08',zetWie(){},log(w){(w.journaal||=[]).push({wat:'taak'})}};
    const rond=require('./server/bedrijf/handeling-afronding')({...deps,voerUit:require('./server/bedrijf/handeling-uitvoering')(deps)});
    const req={body:{werkruimte:'W'},documentAuthority:()=>true,session:{key:'user-42',account:{actief:1}}};
    const uitvoeren=g=>{
      const uit=rond(g,g.w.handelplannen.P);
      if(opslag){
        const ontvangst=opslag.actieAfronden('user-42','preview-P','idem-123456','fingerprint-P',
          {type:'ExperienceActionExecuted',actiebonId:uit.bon.id}, {ok:true,actiebon:uit.bon});
        if(!ontvangst)throw Error('geen ontvangst');
      }
      return uit;
    };
    (async()=>{
      await d.bewerkCollectie({tenants:'kaart',werkruimtes:'kaart'},v=>{
        Object.assign(v.tenants,data.tenants);Object.assign(v.werkruimtes,data.werkruimtes);
      },{duurzaam:true});
      if(opslag)await d.bewerkCollectie({experiencePlatform:'kaart'},v=>opslag.metWortel(v.experiencePlatform,()=>{
        opslag.previewZet('user-42',{id:'preview-P',intent:'workos.command',fingerprint:'fingerprint-P',
          createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+300000).toISOString()});
      }),{duurzaam:true});
      // Werkelijke domeinmutatie gevolgd door een fout: beide collecties terug.
      await assert.rejects(commit(req,g=>{rond(g,g.w.handelplannen.P);throw Error('na domein') }),/na domein/);
      assert.equal(d.db.data.tenants.T.contract.teller,undefined);
      assert.equal(d.db.data.werkruimtes.W.taken,undefined);
      assert.ok(d.db.data.werkruimtes.W.handelplannen.P);
      if(opslag){
        // Ook een fout ná de echte Experience-afronding draait alle drie terug.
        await assert.rejects(commit(req,g=>{uitvoeren(g);throw Error('na ontvangst')}),/na ontvangst/);
        assert.equal(d.db.data.tenants.T.contract.teller,undefined);
        assert.equal(d.db.data.werkruimtes.W.taken,undefined);
        assert.equal(opslag.idemLees('user-42','idem-123456'),null);
        assert.equal(opslag.bewijsVoor('user-42').length,0);
        assert.equal(opslag.previewLees('user-42','preview-P').executedAt,undefined);
      }
      // Geen geldige callbackuitkomst mag ook geen quotum verbruiken.
      await assert.rejects(commit(req,()=>undefined),/synchrone/);
      assert.equal(d.db.data.tenants.T.contract.teller,undefined);
      const uit=await commit(req,uitvoeren);
      assert.equal(uit.status,200);assert.equal(uit.body.uit.ok,true);
      const geweigerd=await commit(req,()=>assert.fail('quotum moet tegenhouden'));
      assert.equal(geweigerd.status,429);
      process.kill(process.pid,'SIGKILL');
    })().catch(e=>{console.error(e);process.exit(1)});
  `);
  assert.equal(r.signal, 'SIGKILL', r.stderr + r.stdout);
  const gelezen = draai(`const d=require('./server/db');d.load();
    const o=require('./server/kern/experience/opslag')({db:d.db,save(){throw Error('geen schrijflezing')},crypto:require('node:crypto')});
    console.log(JSON.stringify({t:d.db.data.tenants.T,w:d.db.data.werkruimtes.W,
      ontvangst:o.idemLees('user-42','idem-123456'),bewijs:o.bewijsVoor('user-42'),integriteit:o.bewijsIntegriteitVoor('user-42')}));process.exit(0)`);
  assert.equal(gelezen.status, 0, gelezen.stderr);
  const { t: tenant, w, ontvangst: bon, bewijs, integriteit } = JSON.parse(gelezen.stdout.trim().split('\n').at(-1));
  assert.equal(tenant.contract.teller.n, 1); assert.equal(tenant.contract.teller.geweigerd, 1);
  assert.equal(Object.keys(w.taken).length, 1); assert.deepEqual(w.handelplannen, {});
  assert.equal(w.actiebonnen.length, 1); assert.equal(w.journaal.length, 1);
  assert.equal(w.actiebonnen[0].resultaat.id, Object.keys(w.taken)[0]);
  assert.equal(bewijs.length, ontvangst ? 1 : 0); assert.equal(integriteit.valid, true);
  if (ontvangst) {
    assert.equal(bon.result.actiebon.id, w.actiebonnen[0].id);
    assert.equal(bon.result.evidence.id, bewijs[0].id);
    assert.equal(bewijs[0].actiebonId, w.actiebonnen[0].id);
  } else assert.equal(bon, null);
});

for (const sleutel of ['tenants', 'werkruimtes', 'experiencePlatform', 'concern'])
for (const moment of ['voor', 'tijdens']) test('vroege zakelijke commit behoudt pending ' + sleutel + ' ' + moment + ' het opslagslot', async () => {
  const context = require('../server/db/verzoekcontext');
  const ruw = { tenants: {}, werkruimtes: {}, experiencePlatform: {}, concern: {} }, ctx = context.nieuw();
  let vrij, gestart, calls = 0;
  const wacht = new Promise(r => { gestart = r; }), slot = new Promise(r => { vrij = r; });
  const account = { actief: 1 }, req = { documentAuthority: () => true, session: { key: 'user-42', account } };
  const commit = require('../server/bedrijf/experience-commit')({ kern: { accounts: { isActief: () => true } } },
    { productie: true, metCollectieContext: () => assert.fail('pending werk mag de identiteit/mutatie niet bereiken') },
    async (_vorm, fn) => { calls++; gestart(); await slot; return fn(structuredClone(ruw)); },
    { metWortel: (_w, fn) => fn() }, (_w, fn) => fn());
  await context.voer(ctx, async () => {
    const data = context.dataVoor(ruw);
    if (moment === 'voor') data[sleutel].pending = 'behouden';
    const p = commit(req, () => assert.fail('geen uitvoering'));
    if (moment === 'tijdens') { await wacht; data[sleutel].pending = 'behouden'; }
    vrij();
    await assert.rejects(p, { code: 'WERKCONTEXT_ONBEVESTIGD' });
    assert.equal(data[sleutel].pending, 'behouden');
    assert.equal(ruw[sleutel].pending, undefined);
    assert.equal(context.onbevestigdeWijzigingen(ctx).length, 1);
    assert.equal(calls, moment === 'voor' ? 0 : 1);
  });
});
