'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto: { subtle } } = require('node:crypto');
const { maakToestellen } = require('../server/kern/identiteit/toestellen');
const { bindingTekst } = require('../server/kern/identiteit/toestelsleutels');
async function fixture() {
  const t = maakToestellen(require('./lib/los-geheugen')());
  const teken = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const jwk = await subtle.exportKey('jwk', teken.publicKey);
  const nieuw = async () => {
    const p = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
    return subtle.exportKey('jwk', p.publicKey);
  };
  const naam = await nieuw();
  async function bind(getekend = naam, aangeboden = getekend) {
    const { nonce } = t.uitdaging('user-1');
    const tekst = bindingTekst(nonce, getekend);
    const sig = Buffer.from(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, teken.privateKey, Buffer.from(tekst))).toString('base64url');
    return t.bind('user-1', jwk, sig, 'Toestel', getekend === null ? {} : { naamJwk: aangeboden });
  }
  return { t, jwk, naam, nieuw, bind };
}
test('afzonderlijke encryptiesleutel wordt uitsluitend met getekende binding geregistreerd', async () => {
  const f = await fixture(), r = await f.bind();
  assert.equal(r.ok, true);
  assert.equal(f.t.publiekeSleutelVan('user-1', r.toestelId, 'naamdeling').x, f.naam.x);
  assert.equal(f.t.publiekeSleutelVan('user-2', r.toestelId, 'naamdeling'), null);
  assert.equal(f.t.publiekeSleutelVan('user-1', r.toestelId).x, f.jwk.x);
  assert.equal(f.t.trekIn('user-1', r.toestelId).ok, true);
  assert.equal(f.t.publiekeSleutelVan('user-1', r.toestelId, 'naamdeling'), null);
  assert.ok((await f.bind()).error);
});
test('een andere sleutel dan getekend, private sleutel en hergebruik van de tekensleutel weigeren', async () => {
  const f = await fixture();
  assert.ok((await f.bind(f.naam, await f.nieuw())).error);
  assert.ok((await f.bind(f.jwk, f.jwk)).error);
  assert.ok((await f.bind(f.naam, { ...f.naam, d: 'privaat' })).error);
  assert.deepEqual(f.t.lijst('user-1'), []);
});
test('gewone oude bindaanroep wist de encryptiesleutel niet; een andere sleutel vereist nieuwe inrichting', async () => {
  const f = await fixture(), eerste = await f.bind();
  assert.equal(eerste.ok, true);
  assert.equal((await f.bind(null, undefined)).ok, true);
  assert.equal(f.t.publiekeSleutelVan('user-1', eerste.toestelId, 'naamdeling').x, f.naam.x);
  const anders = await f.nieuw();
  assert.ok((await f.bind(anders)).error);
  assert.equal(f.t.publiekeSleutelVan('user-1', eerste.toestelId, 'naamdeling').x, f.naam.x);
});
