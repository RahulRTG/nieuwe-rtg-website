/* Echte chatkern/route met begrensde opslag- en provideradapters. Geen bewijs
   van providerintegratie; wel dat basisservice geen betaald model aanroept. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakAi } = require('../server/kern/ai');
const { metBroncontrole } = require('../server/ai-context');

function wereld() {
  const staten = new Map(), modellen = [], kantoor = [], overdrachten = [];
  const accounts = {
    getMemberState: id => staten.get(id),
    saveMemberState: (id, state) => staten.set(id, state),
    wijzigGesprek(id,fn) { const s=structuredClone(staten.get(id)||{}), r=fn(s); if(r.bewaar) staten.set(id,s); return r.waarde; },
    phoneOf: () => null
  };
  const hulp = maakAi({ db: { data: {} }, save() {}, PERSONAS: {}, accounts,
    anthropic: { messages: { async create() { modellen.push(true); throw new Error('model hoort niet te worden gebruikt'); } } },
    broadcastSync() {}, sseToOffice: (...x) => kantoor.push(x) });
  hulp.zetServiceOverdracht((u, tekst) => overdrachten.push({ u, tekst }));
  return { hulp, accounts, staten, modellen, kantoor, overdrachten };
}

test('basisservice gebruikt geen betaald model en geen conciergemelding', async () => metBroncontrole(() => true, async () => {
  const w = wereld();
  await w.hulp.memberSays({ id: 41, tier: 'guest' }, 'ik wil een mens', 'app', 'nl');
  assert.equal(w.overdrachten.length, 1);
  assert.equal(w.overdrachten[0].u.id, 41);
  assert.equal(w.staten.get(41).needsConcierge, false);
  assert.equal(w.staten.get(41).conversation.at(-1).from, 'service');
  assert.equal(w.modellen.length, 0);
  assert.equal(w.kantoor.length, 0);
}));

for (const tier of ['lifestyle', 'business']) test(tier + ' behoudt de conciergelijn', async () => metBroncontrole(() => true, async () => {
  const w = wereld();
  await w.hulp.memberSays({ id: 41, tier }, 'ik wil een mens', 'app', 'nl');
  assert.equal(w.staten.get(41).needsConcierge, true);
  assert.equal(w.staten.get(41).conversation.length, 1);
  assert.equal(w.modellen.length, 0);
  assert.equal(w.overdrachten.length, 0);
  assert.deepEqual(w.kantoor, [['sync', { scope: 'concierge' }]]);
}));

test('chatroute gebruikt de effectieve basispas, niet de opgeslagen oude betaalde pas', async () => metBroncontrole(() => true, async () => {
  const w = wereld(), routes = new Map();
  require('../server/routes/member/assistent')({
    app: { post: (pad, ...fns) => routes.set(pad, fns.at(-1)) }, auth() {},
    ...w.hulp, accounts: w.accounts, werkLid: { trChat: async x => x }, talen: { taalVan: () => 'nl' }
  });
  const account = { id: 41, tier: 'business' };
  let antwoord;
  await routes.get('/api/chat/send')({ get:()=>undefined, session: { account, tier: 'guest' },
    body: { text: 'ik wil een medewerker', tier: 'business', accountId: 999 } },
  { json: x => { antwoord = x; } });
  assert.equal(antwoord.mode, 'service');
  assert.equal(account.tier, 'business', 'geen stilzwijgende mutatie van het opgeslagen account');
  assert.equal(w.overdrachten[0].u.id, 41);
  assert.equal(w.overdrachten[0].u.tier, 'guest');
  assert.equal(w.modellen.length, 0);
  assert.equal(w.kantoor.length, 0);
}));

for (const actie of ['intrek','gewist','gewijzigd','ander-veld','blijft','provider-intrek','stream-gewist'])
test('AI-chat bewaart geen vervallen context na modelwacht: ' + actie, { timeout:3000 }, async () => {
  const gestart=Promise.withResolvers(), hervat=Promise.withResolvers();
  let geldig=true, saves=0, signalen=0, tekststukken=0;
  let staat={ conversation:[{ from:'member',text:'oude privécontext',channel:'assistent' }], anderVeld:'oud' };
  const accounts={ getMemberState:()=>staat, saveMemberState(_id,s) { saves++; staat=s; } };
  const ai=maakAi({ db:{ data:{} },save() {},accounts,PERSONAS:{ rtg:{ codename:'Valk',since:'2026' } },
    anthropic:{ messages:{ create:async opts => { gestart.resolve(); await hervat.promise;
      if (actie==='stream-gewist') opts.opTekst('private vervolgtekst');
      if (actie==='provider-intrek') throw Object.assign(Error('intrekking'),{ code:'AI_BEVOEGDHEID_INGETROKKEN' });
      return { content:[{ type:'text',text:'nieuw antwoord' }] }; } } },
    broadcastSync() { signalen++; },sseToOffice() { signalen++; } });
  const req={ documentAuthority:()=>geldig,session:{ key:'user-41' } };
  const bezig=require('../server/ai-context').inContext({ req },()=>ai.memberSays({ id:41,tier:'rtg' },'een nieuwe vraag','app','nl',{ opTekst:()=>tekststukken++ }));
  const uitslag=bezig.then(()=>null,e=>e);
  await gestart.promise;
  const vroeg=staat.conversation.length;
  if (actie==='intrek') geldig=false;
  if (actie==='gewist' || actie==='stream-gewist') staat={ conversation:[],anderVeld:'nieuw' };
  if (actie==='gewijzigd') staat.conversation.push({ from:'member',text:'gelijktijdige beurt' });
  if (actie==='ander-veld') staat={ ...staat,anderVeld:'nieuw' };
  hervat.resolve(); const fout=await uitslag;
  assert.equal(vroeg,1,'een wachtend antwoord heeft de opgeslagen historie nog niet gewijzigd');
  const geweigerd=['intrek','gewist','gewijzigd','provider-intrek','stream-gewist'].includes(actie);
  assert.equal(saves,geweigerd ? 0 : 1); assert.equal(signalen,geweigerd ? 0 : 1);
  if (geweigerd) assert.ok(fout,'intrekking of veranderde bron moet de afleider stoppen');
  else { assert.equal(fout,null); assert.equal(staat.conversation.at(-1).text,'nieuw antwoord'); }
  if (actie==='gewist' || actie==='stream-gewist') { assert.deepEqual(staat.conversation,[]); assert.equal(tekststukken,0); }
  if (actie==='ander-veld') assert.equal(staat.anderVeld,'nieuw','geen oude nevenvelden terugschrijven');
});

for (const pad of ['/api/ai','/api/chat/history','/api/chat/send'])
for (const intrek of [false,true]) test('chatroute ' + pad + ' hercontroleert uitvoer na wachten: ' + intrek, { timeout:3000 }, async () => {
  const gestart=Promise.withResolvers(), hervat=Promise.withResolvers(), routes={};
  let geldig=true, antwoord;
  const wacht=async () => { gestart.resolve(); await hervat.promise; };
  const kern={ app:{ post(p,...f) { routes[p]=f.at(-1); } },auth() {},
    anthropic:{ messages:{ create:async () => { await wacht(); return { content:[{ type:'text',text:'private uitvoer' }] }; } } },
    aiSystemPrompt:()=>'',cannedAnswer:()=> 'private terugval',convOf:()=>[],
    memberSays:async()=>{},werkLid:{ trChat:async()=> { await wacht(); return [{ text:'private historie' }]; } },
    accounts:{ phoneOf:()=> 'private telefoon' },talen:{ taalVan:()=> 'nl' } };
  require('../server/routes/member/assistent')(kern);
  const req={ get:()=>undefined,documentAuthority:()=>geldig,session:{ key:'user-41',tier:'rtg',account:{ id:41 } },
    body:{ text:'vraag',messages:[{ role:'user',content:'vraag' }] } };
  const bezig=require('../server/ai-context').inContext({ req },()=>routes[pad](req,{ json:r=>{ antwoord=r; } }));
  const uitslag=bezig.then(()=>null,e=>e);
  await gestart.promise; if (intrek) geldig=false; hervat.resolve(); const fout=await uitslag;
  if (intrek) { assert.equal(fout.code,'AI_BEVOEGDHEID_INGETROKKEN'); assert.equal(antwoord,undefined); }
  else { assert.equal(fout,null); assert.ok(antwoord); }
});

for (const leeg of [false,true]) test('de echte wisactie sluit een wachtend AI-gesprek, ook als het al leeg is: ' + leeg, { timeout:3000 }, async () => {
  const gestart=Promise.withResolvers(), hervat=Promise.withResolvers();
  let staat={ conversation:leeg ? [] : [{ from:'rahul',text:'te wissen',channel:'assistent' }] }, saves=0, stukken=0;
  const accounts={ getMemberState:()=>staat,saveMemberState(_id,s) { saves++; staat=s; },
    wijzigGesprek(_id,fn) { const s=structuredClone(staat),r=fn(s); if(r.bewaar) { saves++; staat=s; } return r.waarde; } };
  const ai=maakAi({ db:{ data:{} },save() {},accounts,PERSONAS:{ rtg:{ codename:'Valk',since:'2026' } },
    anthropic:{ messages:{ create:async o => { gestart.resolve(); await hervat.promise; o.opTekst('mag niet verschijnen');
      return { content:[{ type:'text',text:'mag niet bewaard worden' }] }; } } },broadcastSync() {},sseToOffice() {} });
  const req={ documentAuthority:()=>true,session:{ key:'user-41' } }, user={ id:41,tier:'rtg' };
  const bezig=require('../server/ai-context').inContext({ req },()=>ai.memberSays(user,'nieuwe vraag','app','nl',{ opTekst:()=>stukken++ }));
  const uit=bezig.then(()=>null,e=>e); await gestart.promise;
  const wis=require('../server/kern/ai/draad')({ accounts,broadcastSync() {} })(user,{ ok:true });
  assert.equal(wis.ok,true); assert.equal(saves,1);
  hervat.resolve(); assert.equal((await uit)?.code,'AI_BEVOEGDHEID_INGETROKKEN','wisrevisie moet de afleiding weigeren');
  assert.equal(saves,1,'alleen de wisactie is bewaard'); assert.equal(stukken,0);
  assert.deepEqual(staat.conversation,[]); assert.match(staat.aiGesprekVersie,/^[a-f0-9-]{36}$/);
});

test('de echte assistentroute projecteert geen oude beurt na wissen van het chatdraadje', async () => {
  const w=wereld(), gestart=Promise.withResolvers(), hervat=Promise.withResolvers(); let route, antwoord;
  w.staten.set(41,{ conversation:[] });
  const wis=require('../server/kern/ai/draad')({ accounts:w.accounts,broadcastSync() {} });
  require('../server/routes/member/persoonlijk-rahul')({ ...w.hulp,
    app:{ post(_p,...f) { route=f.at(-1); } },auth() {},liveCodename:()=> 'Valk',
    pestgrens:{ poort:()=>null },contextDomeinen:{ scherm:()=>({}) },
    fluister:{ wisDraad:wis,async fluisterZeg() {
      gestart.resolve(); await hervat.promise; return { ok:true,pakte:true,antwoord:'oude privéafleiding' };
    } } });
  const account={ id:41,tier:'rtg' }, req={ body:{ q:'vraag' },session:{ account,key:'user-41',tier:'rtg' },documentAuthority:()=>true };
  const bezig=require('../server/ai-context').inContext({ req },()=>route(req,{ json:r=>{ antwoord=r; } }));
  const uit=bezig.then(()=>null,e=>e);
  await gestart.promise; wis(account,{ ok:true }); hervat.resolve();
  assert.equal((await uit)?.code,'AI_CONTEXT_GEWIJZIGD','de route moet aan de oorspronkelijke wisrevisie blijven gebonden');
  assert.equal(antwoord,undefined); assert.deepEqual(w.staten.get(41).conversation,[]);
});
