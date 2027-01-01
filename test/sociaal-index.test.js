const test = require('node:test');
const assert = require('node:assert/strict');
const maakSociaal = require('../server/kern/sociaal');

function maak(connections) {
  const db = { data: { connections, blocks: [], reports: [], memberChats: {} } };
  const rtf = { profielInfoVanHandle() { return null; }, socialProfielen() { return []; } };
  return { db, sociaal: maakSociaal({ db, save() {}, sseToCustomer() {}, rtf,
    crypto: require('node:crypto'), gidsHaal: h => ({ codename: h, tier: 'rtg' }),
    gidsZoekCodenaam: async () => [], media: {} }) };
}

test('connectie-index volgt push, statusmutatie en arrayvervanging', () => {
  const a = { a: 'A', b: 'B', status: 'pending' };
  const { db, sociaal } = maak([a]);
  assert.equal(sociaal.connectieTussen('B', 'A'), a);
  a.status = 'accepted';
  assert.equal(sociaal.connectieTussen('A', 'B').status, 'accepted');
  const c = { a: 'A', b: 'C', status: 'pending' };
  db.data.connections.push(c);
  assert.equal(sociaal.connectieTussen('C', 'A'), c);
  db.data.connections = db.data.connections.filter(x => x !== a);
  assert.equal(sociaal.connectieTussen('A', 'B'), undefined);
  assert.equal(sociaal.connectieTussen('A', 'C'), c);
});

test('dubbele corrupte paren behouden Array.find-semantiek', () => {
  const eerste = { a: 'A', b: 'B', status: 'pending' };
  const tweede = { a: 'B', b: 'A', status: 'accepted' };
  const { sociaal } = maak([eerste, tweede]);
  assert.equal(sociaal.connectieTussen('A', 'B'), eerste);
});

test('blokkeerindex volgt push en arrayvervanging', () => {
  const { db, sociaal } = maak([]);
  assert.equal(sociaal.isGeblokkeerd('A', 'B'), false);
  db.data.blocks.push({ door: 'A', doel: 'B' });
  assert.equal(sociaal.isGeblokkeerd('B', 'A'), true);
  db.data.blocks = [];
  assert.equal(sociaal.isGeblokkeerd('A', 'B'), false);
});

test('indexsleutels kunnen niet botsen door bijzondere tekens in handles', () => {
  const goed = { a: 'a\0b', b: 'c', status: 'accepted' };
  const { sociaal } = maak([goed]);
  assert.equal(sociaal.connectieTussen('a\0b', 'c'), goed);
  assert.equal(sociaal.connectieTussen('a', 'b\0c'), undefined);
});

/* De echte DM-route boven de sociale eigenaar: een pauze in vertaling of
   mediatoegang geeft intrekking tijd om vóór uitvoer of bewaren te winnen. */
function gesprek(t, soort, vertaalFout = false) {
  const { db, sociaal } = maak([{ a:'A', b:'B', status:'accepted', naamRelatieId:'eerste' }]);
  db.data.memberTaal = { A:'nl' };
  const begonnen = Promise.withResolvers(), hervat = Promise.withResolvers();
  const wacht = async () => { begonnen.resolve(); await hervat.promise; };
  const routes = {}, gezien = { lezen:0, gelezen:0, schrijven:0, sse:0 };
  let geldig = true;
  const req = { get:() => '', session:{ key:'A' }, documentAuthority:() => geldig,
    body:soort === 'lezen' ? { withKey:'B' } : { toKey:'B', stukId:'stuk:1', text:'hallo' } };
  t.mock.method(require('../server/translate'), 'translate', async () => {
    await wacht(); if (vertaalFout) throw Error('vertaler onbereikbaar');
    return { translated:true, text:'vertaald bericht', from:'en' };
  });
  const kern = { app:{ post(p, ...f) { routes[p] = f.at(-1); } }, auth() {}, geenGast:() => false,
    db, sociaalRoutes:sociaal, liveCodename:() => 'Valk', codenaamVan:() => 'Vos',
    sseToCustomer() { gezien.sse++; },
    mediaStuk:async () => { await wacht(); return { stuk:{ vorm:'audio' } }; },
    commDm:{ berichten() { gezien.lezen++; return [{ from:'B', text:'private original', lang:'en' }]; },
      markeerGelezen() { gezien.gelezen++; },
      stuur(a, b, m) { gezien.schrijven++; return { from:a, text:m.tekst }; } } };
  require('../server/routes/social/leden')({ kern, dmPost:() => ({ deel:() => null, voorLezer:() => null }) });
  const res = { code:200, status(c) { this.code=c; return this; }, json(body) { this.body=body; return this; } };
  return { req, res, gezien, db, begonnen:begonnen.promise, hervat:() => hervat.resolve(),
    intrek:() => { geldig=false; },
    draai:() => routes['/api/member/dm' + (soort === 'lezen' ? '' : '/send')](req,res) };
}
for (const soort of ['lezen','sturen']) {
  for (const actie of ['intrek','verbreek','blokkeer','opnieuw','sessiewissel','callbackwissel'])
    test('DM ' + soort + ' stopt na ' + actie + ' tijdens wachten', { timeout:3000 }, async t => {
      const f=gesprek(t,soort); const klaar=f.draai(); await f.begonnen;
      if (actie==='intrek') f.intrek();
      if (actie==='verbreek') f.db.data.connections=[];
      if (actie==='blokkeer') f.db.data.blocks.push({ door:'B', doel:'A' });
      if (actie==='opnieuw') f.db.data.connections=[{ a:'A', b:'B', status:'accepted', naamRelatieId:'tweede' }];
      if (actie==='sessiewissel') f.req.session={ key:'A' };
      if (actie==='callbackwissel') f.req.documentAuthority=() => true;
      f.hervat(); await klaar;
      assert.equal(f.res.code,403); assert.equal(f.res.body.messages,undefined);
      assert.equal(f.gezien.schrijven,0); assert.equal(f.gezien.gelezen,0); assert.equal(f.gezien.sse,0);
      assert.doesNotMatch(JSON.stringify(f.res.body),/private original|vertaald bericht/);
    });
  test('DM ' + soort + ' werkt met blijvend recht', async t => {
    const f=gesprek(t,soort); const klaar=f.draai(); await f.begonnen; f.hervat(); await klaar;
    assert.equal(f.res.code,200);
    if (soort==='lezen') { assert.equal(f.res.body.messages[0].text,'vertaald bericht'); assert.equal(f.gezien.gelezen,1); }
    else { assert.equal(f.res.body.ok,true); assert.equal(f.gezien.schrijven,1); assert.equal(f.gezien.sse,1); }
  });
  for (const authority of [undefined, () => 'ja', () => { throw Error('onbereikbaar'); }])
    test('DM ' + soort + ' weigert onbekend gezag voor bronlezing', async t => {
      const f=gesprek(t,soort); f.req.documentAuthority=authority; await f.draai();
      assert.equal(f.res.code,403); assert.deepEqual(f.gezien,{ lezen:0,gelezen:0,schrijven:0,sse:0 });
    });
}
for (const intrek of [false,true]) test('vertaalfout behoudt geen ingetrokken chatrecht: ' + intrek, async t => {
  const f=gesprek(t,'lezen',true); const klaar=f.draai(); await f.begonnen;
  if (intrek) f.intrek(); f.hervat(); await klaar;
  assert.equal(f.res.code,intrek ? 403 : 200);
  if (intrek) assert.equal(f.res.body.messages,undefined);
  else assert.equal(f.res.body.messages[0].text,'private original');
});

for (const wachtpunt of ['bestaan','codenaam','verbinden'])
  for (const actie of ['blijft','intrek','kind-verhuist','kind-volwassen'])
    test('oudercontact ' + wachtpunt + ' met ' + actie, async () => {
      const begonnen=Promise.withResolvers(), hervat=Promise.withResolvers();
      const kind={ handle:'kind',gezinCode:'GEZIN',beschermd:true,codenaam:'Kind' };
      let geldig=true, opslag=[], calls=0, saves=0;
      const wacht=async () => { begonnen.resolve(); await hervat.promise; };
      const ctx={ db:{ data:{} }, save() { saves++; }, sseToCustomer() {},
        opslag:{ lijst:() => opslag }, rtf:{ socialProfielen:() => [kind] },
        codeBestaat:async () => { calls++; if ((wachtpunt==='bestaan' && calls===1) || (wachtpunt==='verbinden' && calls===2)) await wacht(); return wachtpunt!=='codenaam' || calls>1; },
        gidsZoekCodenaam:async () => { await wacht(); return [{ key:'ander' }]; },
        isBeschermdHandle:()=>false, isGeblokkeerd:()=>false, sociaalRate:()=>true,
        connectieTussen:()=>undefined, codenaamVan:k=>k };
      const engine=require('../server/kern/sociaal/vrienden/verbinden')(ctx);
      const klaar=engine.ouderVerbind('GEZIN','kind','ander',{ authority:()=>geldig });
      await begonnen.promise;
      if (actie==='intrek') geldig=false;
      if (actie==='kind-verhuist') kind.gezinCode='ANDER';
      if (actie==='kind-volwassen') kind.beschermd=false;
      hervat.resolve(); const r=await klaar;
      assert.equal(r.status,actie==='blijft' ? 200 : 401);
      assert.equal(opslag.length,actie==='blijft' ? 1 : 0);
      assert.equal(saves,actie==='blijft' ? 1 : 0);
    });
