'use strict';
/* De meetwereld hoort een route te laten draaien die zonder proefwereld op
   "bestaat niet" strandt, en te zeggen wat er niet klaarkwam. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../scripts/lib/wegwerpserver');
const { haalSleutels } = require('../scripts/lib/proefsleutels');
const { zetMeetwereldKlaar, OMGEVING } = require('../scripts/lib/meetwereld');
const { plausibelLijf } = require('../scripts/lib/rolproef');

test('met de proefwereld vindt een route zijn object, met een verzonnen nummer niet', async () => {
  const server = await start({ naam: 'meetwereld-toets', env: OMGEVING });
  try {
    const post = async (pad, lijf, tok, koppen) => {
      const r = await fetch(server.basis + pad, { method: 'POST', body: JSON.stringify(lijf || {}),
        headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(koppen || {}) } });
      const tekst = await r.text();
      let data = null; try { data = JSON.parse(tekst); } catch (e) { /* geen JSON: tekst telt */ }
      return { status: r.status, data, tekst };
    };
    const bos = await haalSleutels({ post });
    const wereld = await zetMeetwereldKlaar({ post, bos, basis: server.basis, datamap: server.datamap });
    assert.deepEqual(wereld.mist, [], 'alle bouwers komen klaar');
    const pad = '/api/service/zaak';
    assert.equal((await post(pad, plausibelLijf(pad), bos.tokenVoor('member'))).status, 404);
    assert.equal((await wereld.roep({ methode: 'POST', pad, rol: 'member' })).status, 200);
    /* Uit elk nieuw domein een route die zonder vers onderwerp "kennen we niet" zegt. */
    for (const [route, rol] of [['/api/office/payroll/run/een', 'office'], ['/api/supplier/payroll/bevindingen', 'supplier'],
      ['/api/office/bureau/lus', 'office'], ['/api/supplier/horeca/pas/pak', 'supplier'], ['/api/member/spel/staat', 'member']]) {
      const u = await wereld.roep({ methode: 'POST', pad: route, rol });
      assert.equal(u.status, 200, route + ' vindt zijn onderwerp: ' + String(u.tekst).slice(0, 160));
    }
    assert.deepEqual(wereld.mist, [], 'en elk vers onderwerp kwam klaar');
  } finally { server.klaar(); }
});
