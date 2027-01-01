'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const ai = require('../server/ai-context');
function opzet({ fout, provider = false, gast = false } = {}) {
  const routes = new Map(), begonnen = Promise.withResolvers(), vrij = Promise.withResolvers();
  const sess = { handle: 'GEZIN:ouder', p: { id: 'ouder', rol: 'ouder' }, authenticatie: 'proef', gast };
  const bron = { geldig: true, sess: structuredClone(sess) };
  let aanroepen = 0;
  const rtf = { verifieerProfiel: (code, token, vers) => code === 'GEZIN' && token === 'token' && (vers ? bron.geldig : true)
    ? structuredClone(vers ? bron.sess : sess) : null,
    verversFoundation: async controle => controle({ gezinnen: { GEZIN: { code: 'GEZIN' } } }) };
  require('../server/routes/kantoorpakket-huis')({ app: { post: (pad, ...h) => routes.set(pad, h) }, rtf,
    office: { ai: async () => { const wacht = provider && ai.bevoegdheidswacht(); if (wacht) await wacht.actueel();
      aanroepen++; begonnen.resolve(); await vrij.promise; if (fout) throw fout; if (wacht) await wacht.actueel();
      return { voorstel: 'PRIVE-ANTWOORD' }; } }
  }, { stuur: (res, r) => res.status(r.status || 200).json(r), ruim: () => {} });
  const req = { body: { code: 'GEZIN', token: 'token', id: 'doc', opdracht: 'herschrijven' } };
  const res = { statusCode: 200, status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } };
  async function doe() { const [poort, handler] = routes.get('/api/rtf/kantoorpakket/ai'); let mag = false;
    poort(req, res, () => { mag = true; }); if (mag) await ai.inContext({ req }, () => handler(req, res)); return res; }
  return { bron, req, rtf, doe, begonnen, vrij, aanroepen: () => aanroepen };
}
test('Foundation Office geeft een antwoord bij ongewijzigd profiel', async () => {
  const x = opzet(); x.vrij.resolve(); const r = await x.doe();
  assert.equal(r.statusCode, 200); assert.equal(r.body.voorstel, 'PRIVE-ANTWOORD');
});
for (const [naam, wijzig] of [
  ['ingetrokken token', x => { x.bron.geldig = false; }],
  ['gastrol', x => { x.bron.sess.gast = true; x.bron.sess.p.rol = 'gast'; }],
  ['andere identiteit', x => { x.bron.sess.handle = 'GEZIN:ander'; }],
  ['vervangen verzoek', x => { x.req.body.token = 'nieuw'; }]
]) test('Foundation Office stopt wachtend antwoord na ' + naam, async () => {
  const x = opzet(), bezig = x.doe(); await x.begonnen.promise; wijzig(x); x.vrij.resolve();
  const r = await bezig; assert.equal(r.statusCode, 403); assert.doesNotMatch(JSON.stringify(r.body), /PRIVE|voorstel/);
});
test('Foundation Office weigert ontbrekende actuele bron voor uitvoering', async () => {
  const x = opzet(); delete x.rtf.verversFoundation; x.vrij.resolve();
  const r = await x.doe(); assert.equal(r.statusCode, 403); assert.equal(x.aanroepen(), 0);
});

for (const provider of [false, true]) test('Foundation Office weigert intrekking ook bij providercontrole of provideruitval: ' + provider, async () => {
  const x = opzet({ provider, fout: provider ? null : new Error('PRIVE-PROVIDERFOUT') });
  const bezig = x.doe(); await x.begonnen.promise; x.bron.geldig = false; x.vrij.resolve();
  const r = await bezig; assert.equal(r.statusCode, 403); assert.doesNotMatch(JSON.stringify(r.body), /PRIVE|voorstel/);
});
test('Foundation Office blijft bereikbaar met de bestaande providerwacht', async () => {
  const x = opzet({ provider: true }); x.vrij.resolve(); assert.equal((await x.doe()).statusCode, 200);
});
for (const lezen of [async () => false, async () => { throw new Error('bron onbereikbaar'); }])
  test('onzekere Foundation-bron start geen Office-uitvoering', async () => {
    const x = opzet(); x.rtf.verversFoundation = lezen; x.vrij.resolve();
    assert.equal((await x.doe()).statusCode, 403); assert.equal(x.aanroepen(), 0);
  });

for (const gast of [false, true]) {
  test('Foundation voorlezen blijft toegankelijk met leesrecht, gast: ' + gast, async () => {
    const x = opzet({ gast }); x.req.body.opdracht = 'voorlezen'; x.vrij.resolve();
    const r = await x.doe(); assert.equal(r.statusCode, 200); assert.equal(x.aanroepen(), 1);
  });
  test('Foundation voorlezen houdt ingetrokken antwoord tegen, gast: ' + gast, async () => {
    const x = opzet({ gast }); x.req.body.opdracht = 'voorlezen';
    const bezig = x.doe(); await x.begonnen.promise; x.bron.geldig = false; x.vrij.resolve();
    const r = await bezig; assert.equal(r.statusCode, 403); assert.doesNotMatch(JSON.stringify(r.body), /PRIVE|voorstel/);
  });
  test('Foundation voorlezen start niet zonder actuele bron, gast: ' + gast, async () => {
    const x = opzet({ gast }); x.req.body.opdracht = 'voorlezen';
    delete x.rtf.verversFoundation; x.vrij.resolve();
    assert.equal((await x.doe()).statusCode, 403); assert.equal(x.aanroepen(), 0);
  });
}
test('Een leesgast krijgt ook met actuele bron geen schrijfhulp', async () => {
  const x = opzet({ gast: true }); x.vrij.resolve();
  assert.equal((await x.doe()).statusCode, 403); assert.equal(x.aanroepen(), 0);
});
test('Voorlezen blijft aan oorspronkelijke gaststatus gebonden', async () => {
  const x = opzet({ gast: true }); x.req.body.opdracht = 'voorlezen';
  const bezig = x.doe(); await x.begonnen.promise; x.bron.sess.gast = false; x.vrij.resolve();
  assert.equal((await bezig).statusCode, 403);
});
