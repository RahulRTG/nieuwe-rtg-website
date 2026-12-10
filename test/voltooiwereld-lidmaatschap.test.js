'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const {maakWereld,nieuwLid,inloggen} = require('../scripts/lib/voltooiwereld');
test('voltooiscenario bereikt de betaalde functie met een verklaarde fixture; gratis tegenproef blijft dicht', async () => {
  const w = await maakWereld('lidmaatschap');
  try {
    const gratis = await nieuwLid(w,'gratis','guest'), betaald = await nieuwLid(w,'betaald');
    for (const opnieuw of [false,true]) {
      if (opnieuw) await w.herstart();
      for (const [lid,tier,status] of [[gratis,'guest',403],[betaald,'rtg',200]]) {
        const token = opnieuw ? await inloggen(w,lid) : lid.token;
        assert.equal((await w.post('/api/auth/me',{},token)).data.user.tier,tier);
        assert.equal((await w.post('/api/site/mijn',{},token)).status,status);
      }
    }
  } finally {w.klaar();}
});
test('een betaalde voltooifixture zonder eigen testdatamap wordt geweigerd', async () => {
  await assert.rejects(nieuwLid({post:async()=>({status:200,data:{token:'test'}})},'geen-map'),/testdatamap/);
});
