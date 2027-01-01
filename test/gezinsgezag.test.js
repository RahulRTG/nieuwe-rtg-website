'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function wereld() {
  const g = { code: 'GEZIN', profielen: { ouder: { id: 'ouder', rol: 'ouder' }, gast: { id: 'gast', rol: 'gast' } } };
  const gezinnen = { GEZIN: g }, gctx = {}; let saves = 0;
  const gezag = require('../server/foundation/gezinsgezag')({
    G: () => gezinnen, gctx, save: () => saves++, nu: () => '2026-12-08T00:00:00.000Z',
    eigenVeld: (o, k) => Object.hasOwn(o, k) ? o[k] : undefined,
    gezinVan: (req, res) => req.gezin === 'GEZIN' ? g : (res.status(403).json({ error: 'gezin geweigerd' }), null),
    profielVan: (g, token) => Object.hasOwn(g.profielen, token) ? g.profielen[token] : null,
    tokenUit: req => req.token, isGast: p => p.rol === 'gast'
  });
  let status, body;
  const res = { status(n) { status = n; return this; }, json(v) { body = v; } };
  return { g, gezinnen, gctx, gezag, res, status: () => status, body: () => body, saves: () => saves };
}
test('gezinsdeur weigert onbekend gezin en ontbrekend profiel', () => {
  const w = wereld();
  assert.equal(w.gezag.sessieVan({ gezin: 'vreemd', token: 'ouder' }, w.res), null);
  assert.equal(w.status(), 403);
  assert.equal(w.gezag.sessieVan({ gezin: 'GEZIN', token: 'vreemd' }, w.res), null);
  assert.equal(w.status(), 403);
  assert.match(w.body().error, /Log opnieuw/);
  assert.equal(w.saves(), 0);
});
test('gast heeft een sessie maar geen toegang tot privezaken', () => {
  const w = wereld(), req = { gezin: 'GEZIN', token: 'gast' };
  assert.equal(w.gezag.sessieVan(req, w.res).p, w.g.profielen.gast);
  assert.equal(w.gezag.familieVan(req, w.res), null);
  assert.equal(w.status(), 403);
  assert.equal(w.gezag.familieVan({ ...req, token: 'ouder' }, w.res).p, w.g.profielen.ouder);
});
test('passkey wordt pas aan het opnieuw opgezochte profiel gekoppeld', () => {
  const w = wereld(), sessie = { g: w.g, p: w.g.profielen.ouder };
  const vers = { id: 'ouder', rol: 'ouder' };
  w.g.profielen.ouder = vers;
  assert.equal(w.gezag.koppelPasskey(sessie, 'passkey-id'), true);
  assert.deepEqual(vers.passkey, { userId: 'passkey-id', at: '2026-12-08T00:00:00.000Z' });
  assert.equal(sessie.p.passkey, undefined);
  delete w.g.profielen.ouder;
  assert.equal(w.gezag.koppelPasskey(sessie, 'later'), false);
  delete w.gezinnen.GEZIN;
  assert.equal(w.gezag.koppelPasskey(sessie, 'nog-later'), false);
  assert.equal(w.saves(), 1);
});
test('late passkeymontage blijft dezelfde levende gezinscontext gebruiken', () => {
  const w = wereld(), poort = () => 'poort';
  assert.equal(w.gctx.passkeyVan, undefined);
  w.gezag.setPasskey(poort);
  assert.equal(w.gctx.passkeyVan, poort);
  assert.equal(w.saves(), 0);
});

function socialeSessie() {
  const req = { body: { code:'GEZIN', token:'bewijs' } };
  let s = { g:{ code:'GEZIN' }, p:{ id:'ouder', rol:'beheerder' }, handle:'rtf:ouder',
    gast:false, beheerder:true, beschermd:false, kind:false };
  const authority = require('../server/foundation/gezinsgezag').bindSociaal(req, s, () => s);
  return { req, authority, sessie:() => s, zet:v => { s=v; } };
}
for (const actie of ['intrek','gast','rol','profiel','gezin','token','code','callback','storing'])
  test('sociale gezinssessie sluit blijvend bij ' + actie, () => {
    const f=socialeSessie(), oud=f.sessie(); assert.equal(f.authority(),true);
    if (actie==='intrek') f.zet(null);
    if (actie==='gast') f.zet({ ...oud,gast:true });
    if (actie==='rol') f.zet({ ...oud,p:{ ...oud.p,rol:'lid' },beheerder:false });
    if (actie==='profiel') f.zet({ ...oud,p:{ ...oud.p,id:'ander' } });
    if (actie==='gezin') f.zet({ ...oud,g:{ code:'ANDER' } });
    if (actie==='token' || actie==='code') f.req.body[actie]='ander';
    if (actie==='callback') f.req.socialAuthority=() => true;
    if (actie==='storing') f.zet({ get gast() { throw Error('bron onbereikbaar'); } });
    assert.equal(f.authority(),false);
    f.zet(oud); f.req.body={ code:'GEZIN',token:'bewijs' }; f.req.socialAuthority=f.authority;
    assert.equal(f.authority(),false, 'hernieuwde toegang hervat geen oud verzoek');
  });
test('actuele gezinssnapshot met dezelfde geloofsbrief blijft geldig', () => {
  const f=socialeSessie(); f.zet(structuredClone(f.sessie())); assert.equal(f.authority(),true);
});

// De werkelijke routecallbacks wachten op de bron; de geloofsbrief wordt dan ingetrokken.
for (const soort of ['find','connect','pin/connect','pin/live','pin/live/kijk','pin/live/verbind','link/los'])
  for (const intrek of [false,true]) test('gezinsroute ' + soort + ' controleert na bronwacht: ' + intrek, async () => {
    const f=socialeSessie(), routes={}, begonnen=Promise.withResolvers(), hervat=Promise.withResolvers();
    let bonnen=0, contextGezien;
    const antwoord={ status:200, st:'aangevraagd', key:'doel', codename:'Valk', token:'tijdelijke-code', results:[] };
    const wacht=async (...args) => { contextGezien=args.at(-1); begonnen.resolve(); await hervat.promise; return antwoord; };
    const kern={ app:{ post(p,...handlers) { routes[p]=handlers.at(-1); } }, express:{ json:() => () => {} },
      sociaalRoutes:{ socialZoek:async (...a) => { await wacht(...a); return [{ codename:'verborgen' }]; },
        socialVerbind:wacht, pinVerbind:wacht, liveMaak:wacht, liveKijk:wacht, liveVerbind:wacht },
      linkLos:wacht };
    const ctx={ kern, rtfSociaal:() => f.sessie(), gezinsPoort() {}, nietBeschermd() {},
      linkBon() { bonnen++; } };
    require('../server/routes/social/gezinnen/vrienden')(ctx);
    require('../server/routes/social/gezinnen/pin')(ctx);
    require('../server/routes/social/gezinnen/link')(ctx);
    f.req.gezinslid=f.sessie(); Object.assign(f.req.body,{ q:'valk',key:'doel',pin:'pin',bevestiging:'bewijs',livecode:'qr' });
    const res={ code:200, status(v) { this.code=v; return this; }, json(v) { this.body=v; return this; } };
    const pad='/api/rtf/'+(soort==='link/los' ? soort : 'social/'+soort);
    const klaar=routes[pad](f.req,res); await begonnen.promise;
    if (intrek) f.zet(null);
    hervat.resolve(); await klaar;
    // De schrijfroute gebruikt de bestaande kerncontrole, getoetst in sociaal-index.
    if (['connect','pin/connect','pin/live/verbind'].includes(soort)) {
      assert.equal(typeof contextGezien.authority,'function');
      assert.equal(contextGezien.authority(),!intrek);
    }
    {
      assert.equal(res.code,intrek ? 403 : 200);
      if (intrek) { assert.doesNotMatch(JSON.stringify(res.body),/verborgen|tijdelijke-code|Valk/); assert.equal(bonnen,0); }
    }
  });
