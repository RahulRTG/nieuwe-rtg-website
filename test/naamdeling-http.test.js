'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const { startServer, stop } = require('./helper');
const { bindNaamToestel } = require('./lib/naamdeling-ronde');
require('../public/shared/naamdeling');
const N = globalThis.RTGNaamdeling;
test('echte HTTP: twee gebonden contacten delen en lezen E2E; privacycentrum trekt werkelijk in', { timeout: 60000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-naam-http-'));
  let srv;
  try {
    srv = await startServer({ env: { RTG_DATA_DIR: dir, SMTP_URL: '', RTG_BEZITSBEWIJS: '' } });
    async function api(pad, body = {}, lid, zonderBewijs = false) {
      const p = '/api' + pad, headers = { 'Content-Type': 'application/json' };
      if (lid) headers.Authorization = 'Bearer ' + lid.token;
      if (lid?.teken && !zonderBewijs) {
        const kop = Buffer.from(JSON.stringify({ jti: randomUUID(), tijd: Date.now(), methode: 'POST', pad: p })).toString('base64url');
        headers['RTG-Bezitsbewijs'] = kop + '.' + await lid.teken(kop);
      }
      if (pad.startsWith('/member/naam/delen/')) {
        headers['Idempotency-Key'] = 'zelfde-naamroute-' + pad.split('/').pop();
        body = { ...body, idem: 'zelfde-naamroute' };
      }
      if (pad === '/toestemming/intrek') {
        headers['Idempotency-Key'] = 'naamintrek-' + body.id;
        body = { ...body, idem: 'naamintrek-' + body.id };
      }
      const r = await fetch(srv.base + p, { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') };
    }
    async function lid() {
      const id = randomUUID();
      const r = await api('/auth/register', { name: 'Testlid', email: id + '@test.nl', phone: '0612345678',
        password: 'geheim123', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      assert.ok(r.body.token, JSON.stringify(r.body));
      return bindNaamToestel(api, r.body.token);
    }
    const a = await lid(), b = await lid();
    assert.equal((await api('/member/naam/delen/bereid', { naar: b.key }, a)).status, 403);
    assert.equal((await api('/member/connect', { key: b.key }, a)).status, 200);
    assert.equal((await api('/member/connect/respond', { key: a.key, action: 'accept' }, b)).status, 200);
    assert.notEqual((await api('/member/naam/delen/bereid', { naar: b.key }, a, true)).status, 200);
    const p = await api('/member/naam/delen/bereid', { naar: b.key }, a);
    assert.equal(p.status, 200, JSON.stringify(p.body));
    const envelopes = {};
    for (const o of p.body.ontvangers) envelopes[o.context.toestel] = await N.versleutel(a.naam, o.sleutel, o.context, 'Privé sociale naam');
    assert.equal((await api('/member/naam/delen/activeer', { id: p.body.id, envelopes }, a)).body.ok, true);
    const r = await api('/member/naam/delen/lees', {}, b);
    assert.equal(r.cache, 'private, no-store');
    assert.equal(r.body.namen.length, 1);
    const n = r.body.namen[0];
    assert.equal(await N.ontsleutel(b.naam, n.afzenderSleutel, n.context, n.envelop), 'Privé sociale naam');
    const c = await api('/toestemming', {}, a);
    assert.ok(c.body.toestemmingen.some(x => x.laag === 'sociale-naam' && x.id === p.body.id));
    assert.equal((await api('/toestemming/intrek', { laag: 'sociale-naam', id: p.body.id }, a)).body.ok, true);
    assert.deepEqual((await api('/member/naam/delen/lees', {}, b)).body.namen, []);
    assert.equal((await api('/member/naam/delen/activeer', { id: p.body.id, envelopes }, a)).status, 403);
    const tweede = await api('/member/naam/delen/bereid', { naar: b.key }, a);
    assert.equal(tweede.status, 200);
    const tweedeEnvelopes = {};
    for (const o of tweede.body.ontvangers) tweedeEnvelopes[o.context.toestel] = await N.versleutel(a.naam, o.sleutel, o.context, 'Tweede naam');
    assert.equal((await api('/member/naam/delen/activeer', { id: tweede.body.id, envelopes: tweedeEnvelopes }, a)).body.ok, true);
    assert.equal((await api('/toestemming/intrek', { laag: 'sociale-naam', id: tweede.body.id }, b)).status, 403);
    assert.equal((await api('/member/naam/delen/lees', {}, b)).body.namen.length, 1);
    assert.equal((await api('/toestemming/intrek', { laag: 'sociale-naam', id: tweede.body.id }, a)).body.ok, true);
    assert.equal((await api('/toestemming/intrek', { laag: 'sociale-naam', id: tweede.body.id }, a)).body.ok, true);
    assert.deepEqual((await api('/member/naam/delen/lees', {}, b)).body.namen, []);
    assert.equal((await api('/member/naam/delen/activeer', { id: tweede.body.id, envelopes: tweedeEnvelopes }, a)).status, 403);
  } finally { if (srv) await stop(srv); fs.rmSync(dir, { recursive: true, force: true }); }
});
