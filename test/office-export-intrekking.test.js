'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const deuren = [
  ['lid', '/api/kantoorpakket/exporteer', 'documentAuthority'],
  ['zaak', '/api/supplier/kantoorpakket/exporteer', 'zaakAuthority'],
  ['kantoor', '/api/office/kantoorpakket/exporteer', 'officeAuthority'],
  ['gezin', '/api/rtf/kantoorpakket/exporteer', 'aiAuthority'],
  ['werkplek', '/api/werkplek/kantoorpakket/exporteer', 'aiAuthority']
];
function opzet(deur, { gast = false, fout = false } = {}) {
  const [naam, pad, veld] = deur, routes = new Map();
  const begonnen = Promise.withResolvers(), vrij = Promise.withResolvers();
  const bron = { geldig: true, storing: false }; let aanroepen = 0;
  const authority = () => true;
  authority.ververs = async () => { if (bron.storing) throw Error('PRIVE-BRON'); return bron.geldig; };
  const req = { body: { code: 'GEZIN', token: 'token', bedrijf: 'huis', id: 'doc' },
    session: { key: 'lid', tier: 'member' }, supplier: { code: 'zaak' } };
  const sess = { handle: 'ouder', p: { id: 'ouder', rol: gast ? 'gast' : 'ouder' }, authenticatie: 'proef', gast };
  const rtf = { verifieerProfiel: (code, token, vers) => code === 'GEZIN' && token === 'token' && (!vers || bron.geldig) ? sess : null,
    verversFoundation: async controle => { if (bron.storing) throw Error('PRIVE-BRON'); return controle({ gezinnen: { GEZIN: { code: 'GEZIN' } } }); } };
  const werkplek = { kent: () => true, magIn: () => true, bindToegang: () => authority.ververs };
  const auth = (q, r, next) => { q[veld] = authority; next(); };
  require('../server/routes/kantoorpakket-formaten')({ app: { post: (p, ...h) => routes.set(p, h) },
    auth, supplierAuth: auth, officeAuth: auth, rtf, werkplek,
    boardroomWie: { bindGezag: () => ({ key: 'lid', baas: false, authority }) },
    office: { exporteer: async (...args) => { aanroepen++; begonnen.resolve(args); await vrij.promise;
      if (fout) throw Error('PRIVE-BESTAND'); return { bestand: 'PRIVE-BESTAND' }; } } });
  const res = { statusCode: 200, status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } };
  async function doe() {
    const handlers = routes.get(pad);
    for (let i = 0; i < handlers.length; i++) {
      let verder = false; await handlers[i](req, res, () => { verder = true; });
      if (!verder) break;
    }
    return res;
  }
  function ontbreekt() {
    if (naam === 'gezin') delete rtf.verversFoundation;
    else if (naam === 'werkplek') delete werkplek.bindToegang;
    else delete authority.ververs;
  }
  return { req, bron, doe, begonnen, vrij, ontbreekt, aanroepen: () => aanroepen };
}
function geweigerd(r) {
  assert.equal(r.statusCode, 403, 'ingetrokken of onzekere bevoegdheid geeft geen exportbestand vrij'); assert.doesNotMatch(JSON.stringify(r.body), /PRIVE|bestand/);
}
for (const deur of deuren) {
  test(deur[0] + ': geldige export blijft beschikbaar', async () => {
    const x = opzet(deur); x.vrij.resolve(); const r = await x.doe();
    assert.equal(r.statusCode, 200); assert.equal(r.body.bestand, 'PRIVE-BESTAND'); assert.equal(x.aanroepen(), 1);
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
  ]) test(deur[0] + ': ' + naam + ' houdt wachtend bestand tegen', async () => {
    const x = opzet(deur), bezig = x.doe(); await x.begonnen.promise; wijzig(x); x.vrij.resolve(); geweigerd(await bezig);
  });
  test(deur[0] + ': intrekking schermt ook foutpad af', async () => {
    const x = opzet(deur, { fout: true }), bezig = x.doe(); await x.begonnen.promise;
    x.bron.geldig = false; x.vrij.resolve(); geweigerd(await bezig);
  });
}
test('Een geautoriseerde gezinsgast mag exporteren', async () => {
  const x = opzet(deuren[3], { gast: true }); x.vrij.resolve(); assert.equal((await x.doe()).statusCode, 200);
});
