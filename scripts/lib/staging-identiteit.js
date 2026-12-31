/* De bestaande naamdeelclient over de echte stagingvoordeur. Twee synthetische
   accounts; sleutels en tokens blijven in deze closure, niet in het verslag. */
'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { naamDeelRonde } = require('../../test/lib/naamdeling-ronde');

module.exports = async function bereidIdentiteit(verzoek) {
  async function api(pad, body = {}, lid) {
    const p = '/api' + pad, headers = { 'content-type': 'application/json' };
    if (lid) headers.authorization = 'Bearer ' + lid.token;
    if (lid?.teken) {
      const kop = Buffer.from(JSON.stringify({ jti: randomUUID(), tijd: Date.now(), methode: 'POST', pad: p })).toString('base64url');
      headers['RTG-Bezitsbewijs'] = kop + '.' + await lid.teken(kop);
    }
    if (pad.startsWith('/member/naam/delen/')) {
      headers['Idempotency-Key'] = 'staging-naam-' + pad.split('/').pop();
      body = { ...body, idem: 'staging-naam' };
    }
    const r = await verzoek(p, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: r.status, body: r.data, cache: r.headers.get('cache-control') };
  }
  async function lid() {
    const r = await api('/auth/register', { name: 'Synthetisch staginglid',
      email: randomUUID() + '@example.test', phone: '0612345678', password: 'Staging-' + randomUUID(),
      geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.equal(r.status, 200, 'Synthetisch stagingaccount moet kunnen registreren');
    assert.ok(r.body.token, 'Registratie mist de sessie');
    const l = { token: r.body.token };
    const sessies = await api('/mijn/sessies', {}, l);
    assert.equal(sessies.status, 200); l.key = sessies.body.naamScope; assert.ok(l.key);
    return l;
  }
  const a = await lid(), b = await lid();
  assert.equal((await api('/member/connect', { key: b.key }, a)).status, 200);
  assert.equal((await api('/member/connect/respond', { key: a.key, action: 'accept' }, b)).status, 200);
  const ronde = await naamDeelRonde(api, a.token, b.token);
  return async function naFailover() {
    const gelezen = await api('/member/naam/delen/lees', {}, ronde.b);
    assert.equal(gelezen.status, 200); assert.equal(gelezen.cache, 'private, no-store');
    assert.equal(gelezen.body.namen.length, 1);
    const n = gelezen.body.namen[0];
    assert.equal(await globalThis.RTGNaamdeling.ontsleutel(ronde.b.naam, n.afzenderSleutel, n.context, n.envelop), 'Naam in verse proef');
    assert.equal((await api('/toestemming/intrek', { laag: 'sociale-naam', id: ronde.id }, ronde.a)).body.ok, true);
    assert.deepEqual((await api('/member/naam/delen/lees', {}, ronde.b)).body.namen, []);
    assert.equal((await api('/member/naam/delen/activeer', { id: ronde.id, envelopes: ronde.envelopes }, ronde.a)).status, 403);
    assert.equal((await api('/logout', {}, ronde.b)).status, 200);
    const afgemeld = await api('/member/naam/delen/lees', {}, ronde.b);
    assert.equal(afgemeld.status, 401); assert.equal(afgemeld.body.namen, undefined);
    return { accounts: 2, client: 'bestaande naamdeelclient met Node WebCrypto',
      gedeeldVoorFailover: true, ontsleuteldNaFailover: true, ingetrokkenNaFailover: true,
      heractiveringGeweigerd: true, herlezingNaAfmeldenGeweigerd: true };
  };
};
