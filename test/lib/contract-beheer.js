'use strict';
const assert = require('node:assert/strict');
module.exports = async () => {
  const f = await require('./ondernemen')(), dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const roep = (pad, b = {}, wie = f.eigenaar.context) => f.api('/api/bedrijf/' + pad, { ...wie, ...b });
  const a = await roep('contract/zet', { titel: 'Software abonnement', wederpartij: 'Proefleverancier', soort: 'licentie',
    begint: dag(-365), eindigt: dag(20), opzegtermijnDagen: 30, waarde: 1200 });
  assert.equal(a.status, 200, JSON.stringify(a.body)); const id = a.body.contract.id;
  const lezen = () => roep('contract/beheer/beeld', { contractId: id });
  const d = await lezen(); assert.equal(d.status, 200, JSON.stringify(d.body));
  for (const partij of ['wij', 'wederpartij']) assert.equal((await roep('contract/teken', { contractId: id, partij,
    naam: 'Genoteerde ondertekenaar ' + partij, voorwaardenVersie: d.body.contract.voorwaardenVersie })).status, 200);
  assert.equal((await roep('licentie/zet', { product: 'Software', aantal: 3, kostenPerJaar: 120, verlooptOp: dag(20) })).status, 200);
  assert.equal((await roep('licentie/toewijzen', { product: 'Software', lidId: f.eigenaar.id })).status, 200);
  return { f, id, dag, roep, lezen };
};
