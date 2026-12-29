'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const SOURCE = fs.readFileSync(path.join(__dirname, '../public/shared/interface/world-widget-data.js'), 'utf8');
const child = (id = 'a', token = 'ta') => ({ code: 'family-' + id, token,
  profiel: { id, rol: 'kind', leeftijdBevestigd: true, gast: false } });
function fixture(initial = child()) {
  const events = new EventTarget(), requests = [];
  let sessie = initial, memberUnchanged = true;
  const w = { Sessie: { huidig: () => sessie },
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
    RTGModuleSDK: { define: (_, factory) => factory } };
  vm.runInNewContext(SOURCE, { window: w, AbortController, Date, Error, Promise, Object, JSON, Math });
  const run = (_, body) => new Promise((resolve, reject) => requests.push({ body, resolve, reject }));
  const session = { unchanged: () => memberUnchanged };
  const module = w.RTGWidgetData.definition()({ services: { familyRequest: run }, request: run, session });
  const read = (id = 'foundation-leren', fresh = false) => module.actions['desktop.widget.read'].run({ id, fresh });
  return { w, module, requests, read, session, memberChanged() { memberUnchanged = false; }, set(s, notify = true) { sessie = s; if (notify) events.dispatchEvent(new Event('rtf-session-changed')); },
    storage(key) { const e = new Event('storage'); e.key = key; events.dispatchEvent(e); } };
}
const denied = p => assert.rejects(p, e => e.status === 403);
const changed = p => assert.rejects(p, e => e.status === 401);
test('verversen na een mutatie wacht niet op een oudere aanvraag en bewaart geen laat oud antwoord', async () => {
  const f = fixture(null), old = f.read('notities'), fresh = f.read('notities', true);
  assert.equal(f.requests.length, 2);
  assert.equal(f.read('notities', true), fresh, 'gelijktijdige verse lezers delen hun aanvraag');
  f.requests[1].resolve({ eigen: ['nieuw'] }); await fresh;
  f.requests[0].resolve({ eigen: ['oud'] }); await old;
  assert.deepEqual((await f.read('notities')).eigen, ['nieuw']);
  f.module.destroy();
});
test('een taakwijziging gebruikt nooit stilzwijgend een nieuw account of een laat succes van het oude', async () => {
  const f = fixture(null), run = () => f.module.actions['desktop.task.check'].run({ id: 'a', index: 0, af: true });
  const p = run(), rejected = changed(p); f.memberChanged();
  f.requests[0].resolve({ ok: true }); await rejected;
  await changed(run()); assert.equal(f.requests.length, 1); f.module.destroy();
});
test('leerlingpreview: ouder, gast, ontbrekende en onbevestigde leeftijd doen geen leerlingverzoek', async () => {
  for (const sessie of [null, { code: 'g', token: 't', profiel: { id: 'p', rol: 'ouder', beheerder: true } },
    { ...child(), profiel: { ...child().profiel, leeftijdBevestigd: false } },
    { ...child(), profiel: { id: 'p', rol: 'kind' } },
    { ...child(), profiel: { ...child().profiel, gast: true } }, { ...child(), token: '' }]) {
    const f = fixture(sessie);
    assert.equal(f.w.RTGWidgetData.previewAvailable('foundation-leren'), false);
    assert.equal(f.w.RTGWidgetData.supports('foundation-leren'), true, 'functie blijft in catalogus');
    await denied(f.read()); assert.equal(f.requests.length, 0);
    f.module.destroy();
  }
});
test('passende leerling vraagt echte bron; server403 wordt niet omgezet in lege succesvolle inhoud', async () => {
  const f = fixture();
  assert.equal(f.w.RTGWidgetData.previewAvailable('foundation-leren'), true);
  const p = f.read(); f.requests[0].resolve({ stukken: [{ naam: 'Eigen les' }] });
  assert.equal((await p).stukken[0].naam, 'Eigen les');
  assert.equal((await f.read()).stukken[0].naam, 'Eigen les'); assert.equal(f.requests.length, 1);
  const q = f.read('foundation-leren', true), e = new Error('Leerlingpas ingetrokken'); e.status = 403;
  f.requests[1].reject(e); await assert.rejects(q, x => x === e);
  f.module.destroy();
});
test('ouderagenda blijft beschikbaar; alleen leerlingpreview wordt automatisch geweerd', async () => {
  const f = fixture({ code: 'g', token: 't', profiel: { id: 'p', rol: 'ouder' } });
  assert.equal(f.w.RTGWidgetData.previewAvailable('foundation-agenda'), true);
  const p = f.read('foundation-agenda'); f.requests[0].resolve({ afspraken: [] }); await p;
  assert.equal(f.requests.length, 1); f.module.destroy();
});
test('profielwisseling houdt oude pending, cache en callbacks buiten nieuwe sessie', async () => {
  const f = fixture();
  const a = f.read(); const aRejected = changed(a);
  f.set(child('b', 'tb'));
  const b = f.read(); assert.equal(f.requests.length, 2);
  f.requests[0].resolve({ stukken: [{ naam: 'Privé A' }] }); await aRejected;
  // Oude finally mag de nieuwe pending niet wissen.
  assert.equal(f.read(), b); assert.equal(f.requests.length, 2);
  f.requests[1].resolve({ stukken: [{ naam: 'Privé B' }] });
  assert.equal((await b).stukken[0].naam, 'Privé B');
  f.set(child('a', 'ta')); const opnieuw = f.read();
  assert.equal(f.requests.length, 3); f.requests[2].resolve({ stukken: [] }); await opnieuw;
  f.module.destroy();
});
test('profielmetadata zonder event, storage en destroy maken ook late antwoorden ongeldig', async () => {
  const f = fixture();
  const a = f.read(), pa = changed(a);
  f.set({ ...child(), profiel: { ...child().profiel, leeftijdBevestigd: false } }, false);
  f.requests[0].resolve({ stukken: [{ naam: 'Te laat' }] }); await pa;
  await denied(f.read());
  f.set(child()); const b = f.read(), pb = changed(b);
  f.storage('rtf_sessie'); f.requests[1].resolve({ stukken: [] }); await pb;
  const c = f.read(), pc = changed(c); f.module.destroy();
  f.requests[2].resolve({ stukken: [] }); await pc; await changed(f.read());
});
test('cacheantwoord wordt niet na een synchrone profielwissel alsnog geleverd', async () => {
  const f = fixture(); const p = f.read(); f.requests[0].resolve({ stukken: [{ naam: 'A' }] }); await p;
  const cache = f.read(), rejected = changed(cache); f.set(child('b', 'tb')); await rejected;
  f.module.destroy();
});

test('memberwisseling weigert verse aanvraag, cache en late callback via runtimecontract', async () => {
  const f = fixture(null);
  const eerste = f.read('notities'); f.requests[0].resolve({ lijsten: ['Privé A'] }); await eerste;
  const cache = f.read('notities'), cacheNee = changed(cache);
  const bezig = f.read('agenda'), bezigNee = changed(bezig);
  f.memberChanged();
  await cacheNee;
  f.requests[1].resolve({ afspraken: ['Privé A'] }); await bezigNee;
  await changed(f.read('notities')); await changed(f.read('agenda', true));
  assert.equal(f.requests.length, 2); f.module.destroy();
});
test('ontbrekend member-sessioncontract faalt gesloten; familie blijft eigen grens gebruiken', async () => {
  const f = fixture(); delete f.session.unchanged;
  await changed(f.read('notities')); assert.equal(f.requests.length, 0);
  const familie = f.read('foundation-agenda');
  f.requests[0].resolve({ afspraken: [] }); await familie;
  f.module.destroy();
});
test('expliciete bronfouten worden niet als lege inhoud gecachet, voor leden en gezinnen', async () => {
  for (const id of ['notities', 'geld', 'attenties', 'training', 'foundation-leren', 'foundation-agenda', 'foundation-schrijven']) {
    for (const bad of [{ ok:false, eigen:[], stukken:[] }, { error:'uitval', saldo:0 }, { status:503, items:[] }, null, []]) {
      const f=fixture(), failed=f.read(id);f.requests[0].resolve(bad);await assert.rejects(failed);
      const next=f.read(id);assert.equal(f.requests.length,2,'een fout is geen cachetreffer');f.requests[1].resolve({ok:true,items:[]});await next;
      assert.equal((await f.read(id)).ok,true);assert.equal(f.requests.length,2);f.module.destroy();
    }
  }
});
test('een expliciete toegangsfout behoudt de toegangstoestand bij HTTP 200',async()=>{
 for(const status of [401,403]){const f=fixture(),p=f.read('notities');f.requests[0].resolve({status,error:'geen toegang',eigen:[]});await assert.rejects(p,e=>e.status===status);f.module.destroy();}
});
test('taakbevestiging vereist expliciet succes en precies de volgende bronrevisie',async()=>{
 for(const bad of [{},{ok:false,revisie:5},{ok:true,error:'niet bewaard',revisie:5},{ok:true,status:503,revisie:5},{ok:true},{ok:true,revisie:4},{ok:true,revisie:6},{ok:true,revisie:'5'}]){
  const f=fixture(null),p=f.module.actions['desktop.task.check'].run({id:'nt1234abcd',index:0,af:true,revisie:4});f.requests[0].resolve(bad);await assert.rejects(p);f.module.destroy();
 }
 const f=fixture(null),p=f.module.actions['desktop.task.check'].run({id:'nt1234abcd',index:0,af:true,revisie:4});f.requests[0].resolve({ok:true,revisie:5});assert.equal((await p).revisie,5);f.module.destroy();
});
test('taakmutatie blokkeert vervolgverzoeken tot een geldige bronherlezing', async () => {
  const f = fixture(null), payload = {id:'nt1234abcd', index:0, af:true, revisie:4};
  const run = () => f.module.actions['desktop.task.check'].run(payload);
  const pending = run();
  const duplicate = run(); assert.equal(f.requests.length, 1); await assert.rejects(duplicate);
  await assert.rejects(f.read('notities', true)); assert.equal(f.requests.length, 1);
  f.requests[0].reject(new Error('antwoord verloren')); await assert.rejects(pending);
  await assert.rejects(run()); assert.equal(f.requests.length, 1);
  const bad = f.read('notities', true); f.requests[1].resolve({ok:true}); await assert.rejects(bad);
  await assert.rejects(run()); assert.equal(f.requests.length, 2);
  const read = f.read('notities', true); f.requests[2].resolve({eigen:[],gedeeld:[]}); await read;
  const next = run(); f.requests[3].resolve({ok:true,revisie:5}); await next;
  await assert.rejects(run()); assert.equal(f.requests.length, 4, 'ook na succes eerst de nieuwe bron lezen');
  f.module.destroy();
});
test('een lezing van voor een taakmutatie kan het herstel niet vrijgeven of de cache vullen', async () => {
  const f=fixture(null), old=f.read('notities');
  const write=f.module.actions['desktop.task.check'].run({id:'nt1234abcd',index:0,af:true,revisie:4});
  f.requests[1].resolve({ok:true,revisie:5}); await write;
  f.requests[0].resolve({eigen:[],gedeeld:[]}); await assert.rejects(old);
  const read=f.read('notities'); assert.equal(f.requests.length,3);
  f.requests[2].resolve({eigen:[],gedeeld:[]}); await read;
  f.module.destroy();
});
test('een cachelezing die nog moet worden geleverd overleeft geen taakmutatie', async () => {
  const f=fixture(null), first=f.read('notities');
  f.requests[0].resolve({eigen:[],gedeeld:[]}); await first;
  const cached=f.read('notities');
  const write=f.module.actions['desktop.task.check'].run({id:'nt1234abcd',index:0,af:true,revisie:4});
  await assert.rejects(cached);
  f.requests[1].resolve({ok:true,revisie:5}); await write; f.module.destroy();
});
