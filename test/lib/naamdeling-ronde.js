'use strict';
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { bindingTekst } = require('../../server/kern/identiteit/toestelsleutels');
require('../../public/shared/naamdeling');
const N = globalThis.RTGNaamdeling;

// Beide HTTP-proeven gebruiken de echte toestelceremonie en dezelfde client.
async function bindNaamToestel(api, token) {
  const l = { token }, sessies = await api('/mijn/sessies', {}, l);
  l.key = sessies.body.naamScope; assert.ok(l.key);
  l.naam = await N.maak(l.key);
  const kp = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  l.teken = async t => Buffer.from(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, Buffer.from(t))).toString('base64url');
  const jwk = await webcrypto.subtle.exportKey('jwk', kp.publicKey);
  const u = await api('/mijn/toestel/uitdaging', {}, l);
  const b = await api('/mijn/toestel/bind', { jwk, naamJwk: l.naam.publieke,
    handtekening: await l.teken(bindingTekst(u.body.nonce, l.naam.publieke)), naam: 'Proeftoestel' }, l);
  assert.equal(b.body.ok, true, JSON.stringify(b.body));
  l.toestelId = b.body.toestelId;
  return l;
}

async function naamDeelRonde(api, afzender, ontvanger) {
  const a = await bindNaamToestel(api, afzender), b = await bindNaamToestel(api, ontvanger);
  const p = await api('/member/naam/delen/bereid', { naar: b.key }, a);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.ok(p.body.ontvangers.length);
  const envelopes = {};
  for (const o of p.body.ontvangers)
    envelopes[o.context.toestel] = await N.versleutel(a.naam, o.sleutel, o.context, 'Naam in verse proef');
  const activering = await api('/member/naam/delen/activeer', { id: p.body.id, envelopes }, a);
  assert.equal(activering.status, 200, JSON.stringify(activering.body));
  assert.equal(activering.body.ok, true);
  const gelezen = await api('/member/naam/delen/lees', {}, b);
  assert.equal(gelezen.status, 200, JSON.stringify(gelezen.body));
  assert.equal(gelezen.body.namen.length, 1);
  const n = gelezen.body.namen[0];
  assert.equal(await N.ontsleutel(b.naam, n.afzenderSleutel, n.context, n.envelop), 'Naam in verse proef');
  return { a, b, id: p.body.id, envelopes };
}
module.exports = { bindNaamToestel, naamDeelRonde };
