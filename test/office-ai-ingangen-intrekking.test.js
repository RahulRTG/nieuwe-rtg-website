'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const deuren = [
  ['lid', '/api/kantoorpakket/ai', 'documentAuthority'],
  ['zaak', '/api/supplier/kantoorpakket/ai', 'zaakAuthority'],
  ['kantoor', '/api/office/kantoorpakket/ai', 'officeAuthority']
];
function opzet(deur, { fout = false } = {}) {
  const [, pad, veld] = deur, routes = new Map();
  const begonnen = Promise.withResolvers(), vrij = Promise.withResolvers();
  const bron = { geldig: true, storing: false }; let aanroepen = 0;
  const authority = () => true;
  authority.ververs = async () => { if (bron.storing) throw Error('PRIVE-BRON'); return bron.geldig; };
  const req = { body: { id: 'doc', opdracht: 'samenvatten' },
    session: { key: 'lid', tier: 'member' }, supplier: { code: 'zaak' } };
  const auth = (q, r, next) => { q[veld] = authority; next(); };
  require('../server/routes/kantoorpakket')({ app: { post: (p, ...h) => routes.set(p, h) },
    auth, supplierAuth: auth, officeAuth: auth, rtf: {}, werkplek: {},
    express: { json: () => (_q, _r, next) => next() },
    office: { ai: async (...args) => { aanroepen++; begonnen.resolve(args); await vrij.promise;
      if (fout) throw Error('PRIVE-VOORSTEL'); return { voorstel: 'PRIVE-VOORSTEL' }; } } });
  const res = { statusCode: 200, status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } };
  async function doe() {
    const handlers = routes.get(pad);
    for (let i = 0; i < handlers.length; i++) {
      let verder = false; await handlers[i](req, res, () => { verder = true; });
      if (!verder) break;
    }
    return res;
  }
  const ontbreekt = () => { delete authority.ververs; };
  return { req, bron, doe, begonnen, vrij, ontbreekt, aanroepen: () => aanroepen };
}
function geweigerd(r) {
  assert.equal(r.statusCode, 403, 'ingetrokken of onzekere bevoegdheid geeft geen schrijfvoorstel vrij'); assert.doesNotMatch(JSON.stringify(r.body), /PRIVE|voorstel|werkkaart/);
}
for (const deur of deuren) {
  test(deur[0] + ': geldige schrijfhulp blijft beschikbaar', async () => {
    const x = opzet(deur); x.vrij.resolve(); const r = await x.doe();
    assert.equal(r.statusCode, 200); assert.equal(r.body.voorstel, 'PRIVE-VOORSTEL'); assert.equal(x.aanroepen(), 1);
  });
  for (const [naam, wijzig] of [
    ['intrekking', x => { x.bron.geldig = false; }],
    ['bronstoring', x => { x.bron.storing = true; }],
    ['ontbrekende herlezing', x => x.ontbreekt()]
  ]) test(deur[0] + ': ' + naam + ' voorkomt uitvoering', async () => {
    const x = opzet(deur); wijzig(x); x.vrij.resolve(); geweigerd(await x.doe()); assert.equal(x.aanroepen(), 0);
  });
  for (const [naam, wijzig] of [
    ['intrekking', x => { x.bron.geldig = false; }],
    ['bronstoring', x => { x.bron.storing = true; }],
    ['vervangen bevoegdheid', x => { const a = () => true; a.ververs = async () => true; x.req[deur[2]] = a; }]
  ]) test(deur[0] + ': ' + naam + ' houdt wachtend voorstel tegen', async () => {
    const x = opzet(deur), bezig = x.doe(); await x.begonnen.promise; wijzig(x); x.vrij.resolve(); geweigerd(await bezig);
  });
  test(deur[0] + ': intrekking schermt ook foutpad af', async () => {
    const x = opzet(deur, { fout: true }), bezig = x.doe(); await x.begonnen.promise;
    x.bron.geldig = false; x.vrij.resolve(); geweigerd(await bezig);
  });
}
