'use strict';
const assert = require('node:assert/strict');

// Vervolg op de echte Studio-publicatie. Geen databasefixtures: accounts,
// lidmaatschappen, rollen, beleid en uitgaven lopen door de productieroutes.
module.exports = async function uitgaveKeten({ api, werkruimte, token }) {
  const vraag = (pad, body, wie = token) => api('/api/bedrijf/' + pad, { werkruimte, ...body }, wie);
  async function betaalstop(id, wie) {
    const r = await vraag('uitgave/betaald', { id, kenmerk: 'extern-' + id }, wie);
    assert.equal(r.status, 503, JSON.stringify(r.body));
    assert.equal(r.body.code, 'betalingen-uit');
  }
  async function stand(id, verwacht) {
    const r = await vraag('uitgaven', {});
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const u = r.body.uitgaven.find(u => u.id === id);
    assert.equal(u.stand, verwacht);
    assert.equal(u.betaald, null, 'deze productieproef heeft geen actieve betaalrail');
    const keuring = await vraag('keuring', { soort: 'uitgave', id });
    assert.equal(keuring.status, 200, JSON.stringify(keuring.body));
    assert.deepEqual(keuring.body.ontbreekt, u.ontbreekt);
  }
  async function collega(naam, rol) {
    const r = await api('/api/auth/register', { name: naam, email: naam + '@voorbeeld.test',
      phone: '0612345678', password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const t = r.body.token;
    const a = await vraag('lid/aanmeld', { naam }, t);
    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal((await vraag('lid/besluit', { lidId: a.body.lidId, akkoord: true })).status, 200);
    assert.equal((await vraag('lid/rollen', { lidId: a.body.lidId, rollen: [rol], reden: 'Ketenproef goedkeuring' })).status, 200);
    return { token: t, lidId: a.body.lidId };
  }
  const leeg = await vraag('uitgaven', {});
  assert.equal(leeg.status, 200, JSON.stringify(leeg.body));
  assert.deepEqual(leeg.body.uitgaven, []);
  for (const soort of ['uitgave', 'contract', 'besluit']) {
    const afwezig = await vraag('keuring', { soort, id: 'ontbreekt' });
    assert.equal(afwezig.status, 404, JSON.stringify(afwezig.body));
  }
  const fiLid = await collega('goedkeurder', 'directie');
  const financieel = fiLid.token;
  const juridisch = (await collega('jurist', 'jurist')).token;
  const huidige = await vraag('regels', {});
  const p = await api('/api/experience/intent/preview', { werkruimte, intent: 'workos.command.execute',
    version: 1, world: 'work', parameters: { regelsVersie: huidige.body.regelsVersie,
      regelVoorstel: { soort: 'uitgave', boven: 5000, eist: ['recht'] } } }, token);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  const publicatie = await api('/api/experience/intent/execute', { werkruimte,
    previewId: p.body.preview.id, confirmed: true, idempotencyKey: 'uitgave-keten-regel-5000' }, token);
  assert.equal(publicatie.status, 200, JSON.stringify(publicatie.body));

  for (const bedrag of [500, 500.01, 5000, 5000.01]) {
    const maak = await vraag('uitgave/maak', { bedrag, omschrijving: 'Drempelproef ' + bedrag,
      begunstigde: 'Proefleverancier' });
    assert.equal(maak.status, 200, JSON.stringify(maak.body));
    const id = maak.body.uitgave.id;
    const extra = bedrag > 5000;
    const eisen = extra ? ['geld.goedkeuren', 'recht'] : ['geld.goedkeuren'];
    assert.deepEqual([...maak.body.uitgave.eist].sort(), eisen);
    assert.equal(maak.body.uitgave.stand, 'wacht op goedkeuring');
    assert.equal((await vraag('keur', { soort: 'uitgave', id, recht: 'geld.goedkeuren' })).status, 409,
      'de indiener keurt nooit zichzelf goed');
    await betaalstop(id, financieel);
    await stand(id, 'wacht op goedkeuring');
    if (extra) {
      assert.equal((await vraag('lid/tekengrens', { lidId: fiLid.lidId, bedrag: 5000 })).status, 200);
      const grens = await vraag('keur', { soort: 'uitgave', id, recht: 'geld.goedkeuren' }, financieel);
      assert.equal(grens.status, 403, JSON.stringify(grens.body));
      await stand(id, 'wacht op goedkeuring');
      assert.equal((await vraag('lid/tekengrens', { lidId: fiLid.lidId, bedrag: 6000 }, financieel)).status, 409,
        'de goedkeurder mag zijn eigen versmalling niet opheffen');
      assert.equal((await vraag('lid/tekengrens', { lidId: fiLid.lidId, bedrag: 6000 })).status, 200);
    }
    const fi = await vraag('keur', { soort: 'uitgave', id, recht: 'geld.goedkeuren' }, financieel);
    assert.equal(fi.status, 200, JSON.stringify(fi.body));
    assert.deepEqual(fi.body.ontbreekt, extra ? ['recht'] : []);
    if (extra) {
      await stand(id, 'wacht op goedkeuring');
      await betaalstop(id, financieel);
      assert.equal((await vraag('keur', { soort: 'uitgave', id, recht: 'recht' }, financieel)).status, 409,
        'ook een directielid met beide rechten telt maar eenmaal');
      const ju = await vraag('keur', { soort: 'uitgave', id, recht: 'recht' }, juridisch);
      assert.equal(ju.status, 200, JSON.stringify(ju.body));
      assert.deepEqual(ju.body.ontbreekt, []);
    }
    await stand(id, 'goedgekeurd');
    await betaalstop(id, token);
    await betaalstop(id, financieel);
    await stand(id, 'goedgekeurd');
  }
};
