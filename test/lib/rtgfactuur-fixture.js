/* Een echte open factuur van RTG aan een zaak, langs de echte routes: de enige manager staat
   zelf in de loonrun, vraagt RTG om te tekenen en RTG tekent (test/loon-vervanger.test.js). */
'use strict';
async function rtgLoonfactuur(base, goed, kantoor, code = 'MERIDIAAN') {
  const eigenaarLid = (await goed('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' })).token;
  const zaak = (await goed('/api/supplier/login', { code, staffId: 99, pin: '1234' })).token;
  await goed('/api/office/payroll/contract', { code, staffId: 99, vanaf: '2026-01-01', soort: 'vast', uurloonCenten: 2500, urenPerWeek: 32 }, kantoor);
  const runId = (await goed('/api/office/payroll/run/open', { code, periode: '2026-03' }, kantoor)).run.id;
  await goed('/api/supplier/payroll/vervanger', { runId, soort: 'rtg', akkoordCenten: 605 }, zaak);
  const factuur = (await goed('/api/office/payroll/run/namens', { runId }, kantoor)).factuur;
  return { code, zaak, kantoor, factuur, eigenaarLid };
}
module.exports = { rtgLoonfactuur };
