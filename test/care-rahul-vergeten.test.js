'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/fluister');
const { metBroncontrole } = require('../server/ai-context');
function omgeving(t, nieuw = false, client = null) {
  const oud = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  t.after(() => { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; });
  t.mock.method(require('../server/db'), 'ordersVanKlant', () => []);
  // De synthetische bron is direct actueel; de echte PG-proef gebruikt gedeelde herlezing.
  const db = { async verversVerzoekCollectie() {}, data: { suppliers: [], fluister: {} }, writable: true };
  if (nieuw) db.data = require('../server/db/mutatietracker').bewaak(db.data);
  const verzoeken = [];
  let meld, voltooi;
  const gestart = new Promise(r => { meld = r; });
  const model = new Promise(r => { voltooi = r; });
  const k = maak({ db, save() {}, schoon: (v, n) => String(v || '').slice(0, n), acties: {},
    anthropic: { messages: { async create(p) { verzoeken.push(structuredClone(p)); meld(); return client ? client.messages.create(p) : model; } } } });
  if (!nieuw) {
    k.fluisterOnthoud('user-17', 'SYNTHETISCH-GEHEIM');
    k.fluisterOnthoud('user-17', 'BEHOUDEN-VOORKEUR');
  }
  const zeg = (q = 'Vertel iets over de kleuren van de zee') => metBroncontrole(() => true, () =>
    k.fluisterZeg('user-17', 'Testlid', q, { key: 'user-17', tier: 'rtg' }));
  return { k, db, zeg, gestart, verzoeken, klaar: () => voltooi({ content: [{ text: 'SYNTHETISCH-GEHEIM' }] }) };
}
for (const actie of ['alles', 'enkel', 'gesprekscommando', 'account']) test('lopende modelbeurt wordt gestopt na wissen: ' + actie, async t => {
  const x = omgeving(t);
  const lopend = x.zeg();
  await x.gestart;
  assert.match(JSON.stringify(x.verzoeken[0]), /SYNTHETISCH-GEHEIM/);
  if (actie === 'gesprekscommando') await x.zeg('vergeet alles');
  else if (actie === 'account') delete x.db.data.fluister['user-17'];
  else x.k.fluisterVergeet('user-17', actie === 'enkel' ? 0 : 'alles', x.k.fluisterProfiel('user-17').wisVersie);
  x.klaar();
  const r = await lopend;
  assert.equal(r.status, 409);
  assert.doesNotMatch(JSON.stringify(r), /SYNTHETISCH-GEHEIM/);
  if (actie === 'account') assert.equal(x.db.data.fluister['user-17'], undefined);
  else assert.deepEqual(x.db.data.fluister['user-17'].gesprek, []);
});
test('enkel weetje wissen verwijdert ook afgeleide gesprekscontext, behoudt andere weetjes', async t => {
  const x = omgeving(t);
  x.db.data.fluister['user-17'].gesprek = [{ u: 'vraag', a: 'SYNTHETISCH-GEHEIM', contextGeneratie: 1 }];
  assert.match((await x.zeg('wat weet je over mij')).antwoord, /vervalt ook ons korte gesprek/);
  const r = x.k.fluisterVergeet('user-17', 0, x.k.fluisterProfiel('user-17').wisVersie);
  assert.equal(r.weetjes.length, 1);
  assert.equal(r.weetjes[0].tekst, 'BEHOUDEN-VOORKEUR');
  assert.deepEqual(x.db.data.fluister['user-17'].gesprek, []);
});
test('ongeldige wisopdracht onderbreekt een geldige modelbeurt niet', async t => {
  const x = omgeving(t); const lopend = x.zeg(); await x.gestart;
  assert.equal(x.k.fluisterVergeet('user-17', 99).status, 404);
  x.klaar(); const r = await lopend;
  assert.equal(r.viaModel, true);
  assert.equal(x.db.data.fluister['user-17'].gesprek.length, 1);
});
test('wissen voor een ander profiel onderbreekt deze beurt niet', async t => {
  const x = omgeving(t); const lopend = x.zeg(); await x.gestart;
  x.k.fluisterVergeet('user-18', 'alles');
  x.klaar(); assert.equal((await lopend).viaModel, true);
});
test('opnieuw onthouden van dezelfde tekst heropent een verouderde beurt niet', async t => {
  const x = omgeving(t); const lopend = x.zeg(); await x.gestart;
  x.k.fluisterVergeet('user-17', 0, x.k.fluisterProfiel('user-17').wisVersie);
  x.k.fluisterOnthoud('user-17', 'SYNTHETISCH-GEHEIM');
  x.klaar(); assert.equal((await lopend).status, 409);
  assert.deepEqual(x.db.data.fluister['user-17'].gesprek, []);
});
test('nieuwe vraag na wissen gebruikt overgebleven weetjes zonder oude gesprekscontext', async t => {
  const x = omgeving(t);
  x.db.data.fluister['user-17'].gesprek = [{ u: 'vraag', a: 'SYNTHETISCH-GEHEIM', contextGeneratie: 1 }];
  x.k.fluisterVergeet('user-17', 0, x.k.fluisterProfiel('user-17').wisVersie);
  const lopend = x.zeg(); await x.gestart;
  assert.doesNotMatch(JSON.stringify(x.verzoeken[0]), /SYNTHETISCH-GEHEIM/);
  assert.match(JSON.stringify(x.verzoeken[0]), /BEHOUDEN-VOORKEUR/);
  x.klaar(); assert.equal((await lopend).viaModel, true);
});

test('nieuw profiel via echte opslagproxy krijgt geen onterechte wisweigering', async t => {
  const x = omgeving(t, true); const lopend = x.zeg(); await x.gestart;
  x.klaar(); assert.equal((await lopend).viaModel, true);
  assert.equal(x.db.data.fluister['user-17'].gesprek.length, 1);
});
test('wissen tijdens eerste modelbeurt werkt ook via de echte opslagproxy', async t => {
  const x = omgeving(t, true); const lopend = x.zeg(); await x.gestart;
  x.k.fluisterVergeet('user-17', 'alles'); x.klaar();
  assert.equal((await lopend).status, 409);
  assert.deepEqual(x.db.data.fluister['user-17'].gesprek, []);
});
test('gewist terwijl een handeling liep: het gebeurde wordt gezegd en niet bewaard, een voorstel vervalt', () => {
  const p = { gesprek: [], wacht: { soort: 'tik' } }; let weg = null, n = 0;
  const b = require('../server/kern/fluister/gesprek-bewaren')({ p, q: 'SYNTHETISCH', geheugen: () => weg, save() { n++; }, nu: () => 'nu' });
  b.klaar('een', true); b.klaarStil('twee', true); assert.equal(p.gesprek.length, 2); assert.equal(n, 2);
  assert.doesNotMatch(JSON.stringify(p.gesprek[1]), /SYNTHETISCH/);
  p.gesprek = []; weg = { status: 409, error: 'gewijzigd' };
  assert.deepEqual([b.klaar('gedaan', true).antwoord, b.klaar('gedaan', true).geleerd, b.klaarStil('stil', true).geleerd], ['gedaan', true, true]);
  assert.equal(b.klaar('zeg ja', false, true).status, 409);
  assert.deepEqual(p, { gesprek: [], wacht: null, wachtGeg: null });
});
test('Rahul geeft het zorgprofiel mee bij een tafel, met de reden erbij', () => {
  const bron = require('node:fs').readFileSync(require.resolve('../server/kern/fluister'), 'utf8');
  const door = bron.slice(bron.indexOf("require('./fluister/acties')("));
  assert.match(door.slice(0, 400), /\bzorgMee\b/, 'anders gaat een allergie bij een gesproken reservering stil verloren');
});


test('wissen blokkeert verzending van geheugen dat in de echte modelrij wacht', { timeout:10000 }, async t => {
  const http=require('node:http'), LocalAI=require('../server/local-ai');
  const gestart=Promise.withResolvers(); let eersteRes, aantal=0;
  const antwoord=JSON.stringify({ choices:[{ message:{ content:'antwoord' },finish_reason:'stop' }] });
  const srv=http.createServer((req,res)=> { req.resume(); req.on('end',()=> {
    aantal++; if (aantal===1) { eersteRes=res; gestart.resolve(); } else res.end(antwoord);
  }); });
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  t.after(()=> { srv.closeAllConnections(); srv.close(); });
  const client=new LocalAI({ baseURL:'http://127.0.0.1:'+srv.address().port,model:'fixture',gelijktijdig:1,maxRetries:0 });
  const eerste=metBroncontrole(() => true, () => client.messages.create({ messages:[{ role:'user',content:'andere beurt' }],max_tokens:20 }));
  await gestart.promise;
  const x=omgeving(t,false,client), tweede=x.zeg(); await x.gestart;
  x.k.fluisterVergeet('user-17','alles'); eersteRes.end(antwoord);
  await eerste; assert.equal((await tweede).status,409);
  assert.equal(aantal,1,'gewist geheugen mag de providerwachtrij niet verlaten');
});
test('fluister weigert late sessie-intrekking zonder uitwijk of geheugenopslag', async t => {
  const x=omgeving(t), ctx=require('../server/ai-context'); let geldig=true;
  const req={ documentAuthority:()=>geldig,session:{ key:'user-17' } };
  const bezig=ctx.inContext({ req },()=>x.zeg());
  const uit=bezig.then(v=>({ waarde:v }),e=>({ fout:e }));
  await x.gestart; geldig=false; x.klaar();
  assert.equal((await uit).fout?.code,'AI_BEVOEGDHEID_INGETROKKEN');
  assert.deepEqual(x.db.data.fluister['user-17'].gesprek,[]);
});
