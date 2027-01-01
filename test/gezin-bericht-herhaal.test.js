/* EEN BERICHT AAN HET GEZIN MET EEN HERHAALSLEUTEL STAAT ER EEN KEER, OOK NA
   EEN HERSTART (19 oktober 2026).

   De voltooiproef van de stand Gezin (scripts/lib/voltooi/gezin.js) zag een
   dubbele tik op "Stuur" het bericht twee keer bij het gezin plaatsen. De stand
   stuurt nu per geschreven bericht een sleutel mee. Een geheugenlaag vangt een
   dubbeltik binnen een proces al op; na een crash is die leeg, en dan herkent
   alleen de gastenkern (server/foundation/gasten/koppeling.js) de herhaling,
   omdat de sleutel op het bericht staat. Deze toets herstart de server op
   dezelfde datamap en zakt zonder die herkenning. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stopHard, stopNet } = require('./helper');

const MAP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gezin-herhaal-'));
let srv;
test.after(async () => { await stopHard(srv && srv.child); fs.rmSync(MAP, { recursive: true, force: true }); });
const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
let n = 0;
const lid = async () => { const u = Date.now().toString().slice(-7) + (n++);
  return (await api('/api/auth/register', { name: 'Gezinslid ' + u, email: 'gh' + u + '@x.nl', phone: '061' + u.slice(-7),
    password: 'geheim12345', geboortedatum: '1985-05-05', tier: 'rtg' })).body.token; };

test('dezelfde sleutel na een herstart is hetzelfde bericht; een nieuwe sleutel een tweede', async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: MAP } });
  const ouder = await lid(), oppas = await lid(), ander = await lid();
  const voor = await api('/api/state', {}, oppas);
  assert.equal(voor.status, 200);
  assert.equal(voor.body.state.user.tier, 'guest');
  assert.equal(Object.hasOwn(voor.body.state, 'foundation'), false, 'een gratis account zonder binding krijgt geen Foundation-inhoud');
  const g = await api('/api/rtf/eigen-gezin/maak', { gezinsnaam: 'Gezin Herhaal', naam: 'Beheerder', bevoegdGezin: true, privacyAkkoord: true }, ouder);
  const s = (await api('/api/rtf/eigen-gezin/sessie', { profielId: g.body.profielen[0].id }, ouder)).body;
  const u = (await api('/api/foundation/gezin/uitnodiging/maak', { code: s.code, token: s.token, naam: 'Oppas', rol: 'gast', relatie: 'oppas' })).body;
  assert.equal((await api('/api/rtf/uitnodiging/accepteer', { uitnodiging: u.uitnodiging }, oppas)).status, 200);
  const gekoppeld = await api('/api/state', {}, oppas);
  assert.equal(gekoppeld.status, 200);
  assert.equal(gekoppeld.body.state.user.tier, 'guest', 'de uitnodiging verleent geen betaalde pas');
  assert.equal(gekoppeld.body.state.foundation?.gekoppeld.length, 1, 'de echte aanvaarde binding verschijnt ook bij een gratis account');
  assert.equal(gekoppeld.body.state.foundation.gekoppeld[0].code, s.code);
  const vreemd = await api('/api/state', { code: s.code, account: voor.body.state.user.id }, ander);
  assert.equal(vreemd.status, 200);
  assert.equal(Object.hasOwn(vreemd.body.state, 'foundation'), false, 'een vreemde bodycode schept geen gezinsbinding');
  const lijf = { code: s.code, tekst: 'Ze slapen.', idem: 'toets-gezin-1' };
  assert.equal((await api('/api/rtf/bericht', lijf, oppas)).status, 200);
  await stopNet(srv.child, 15000);
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: MAP } });
  assert.equal((await api('/api/rtf/bericht', lijf, oppas)).status, 200);
  assert.equal((await api('/api/rtf/bericht', Object.assign({}, lijf, { idem: 'toets-gezin-2' }), oppas)).status, 200);
  const r = await fetch(srv.base + '/api/foundation/gezin/' + s.code + '/berichten', { headers: { Authorization: 'Bearer ' + s.token } });
  const berichten = (await r.json()).berichten || [];
  assert.equal(berichten.filter(b => b.tekst === 'Ze slapen.').length, 2, 'een herhaling na de herstart telt niet, een nieuwe sleutel wel');
  assert.ok(!JSON.stringify(berichten).includes('toets-gezin-1'), 'de sleutel gaat niet naar de lezer');
  assert.equal((await api('/api/rtf/ontkoppel', { code: s.code }, oppas)).status, 200);
  const los = await api('/api/state', {}, oppas);
  assert.deepEqual(los.body.state.foundation?.gekoppeld || [], [], 'na intrekken verdwijnt de binding ook uit de eigen projectie');
  assert.equal((await api('/api/rtf/kanaal', { code: s.code }, oppas)).status, 403, 'de projectie geeft geen blijvend gezinsrecht');
});

test('sociale gezinsantwoorden worden na intrekking niet uit een herhaalkast gehaald', async () => {
  const maak=async naam => {
    const r=await api('/api/foundation/gezin/maak',{ gezinsnaam:naam,naam:'Ouder',pin:'2468',bevoegdGezin:true,privacyAkkoord:true });
    assert.equal(r.status,200); return { code:r.body.code,token:r.body.token };
  };
  const a=await maak('Cachehuis A'), b=await maak('Cachehuis B');
  const mij=(await api('/api/rtf/social/connections',a)).body.me;
  const ander=(await api('/api/rtf/social/connections',b)).body.me;
  assert.equal((await api('/api/rtf/social/connect',{ ...a,key:ander })).status,200);
  assert.equal((await api('/api/rtf/social/respond',{ ...b,key:mij,action:'accept' })).status,200);
  const gevallen=[];
  const vraag=async (pad,body,vorm,sleutel) => {
    const r=await fetch(srv.base+pad,{ method:'POST',headers:{ 'Content-Type':'application/json',
      ...(vorm==='header' ? { 'Idempotency-Key':sleutel } : {}) },
    body:JSON.stringify({ ...a,...body,...(vorm==='header' ? {} : { [vorm]:sleutel }) }) });
    return { status:r.status,body:await r.json() };
  };
  for (const vorm of ['idem','idempotentieSleutel','idempotencyKey','header']) {
    for (const [pad,body] of [
      ['/api/rtf/social/connections',{}], ['/api/rtf/social/find',{ q:'Valk' }],
      ['/api/rtf/social/pin',{}], ['/api/rtf/link/koppelingen',{}],
      ['/api/rtf/social/dm',{ withKey:ander }],
      ['/api/rtf/social/dm/send',{ toKey:ander,text:'privébericht '+vorm }]
    ]) {
      const sleutel='gezinscache-'+vorm+'-'+pad;
      assert.equal((await vraag(pad,body,vorm,sleutel)).status,200,pad);
      if (pad==='/api/rtf/social/dm/send') {
        const herhaald=await vraag(pad,body,vorm,sleutel);
        assert.equal(herhaald.status,200);
        assert.equal(herhaald.body.messages.filter(m=>m.text===body.text).length,1);
        assert.equal((await vraag(pad,{ ...body,text:'gewijzigde inhoud' },vorm,sleutel)).status,409);
      }
      gevallen.push({ pad,body,vorm,sleutel });
    }
  }
  assert.equal((await api('/api/foundation/gezin/sessie/intrek',a)).status,200);
  for (const { pad,body,vorm,sleutel } of gevallen) {
    const r=await vraag(pad,body,vorm,sleutel);
    assert.equal(r.status,403,pad+' via '+vorm+' moet opnieuw de gezinsdeur passeren');
    assert.doesNotMatch(JSON.stringify(r.body),/privébericht|connections|messages|results/);
  }
});
