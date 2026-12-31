/* De echte routehandlers behouden de veilige uitkomst; interne gegevens verlaten de route niet. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
for (const opslagUitkomst of ['niet-uitgevoerd', 'onzeker']) for (const ingang of ['lid-wis', 'lid-chat', 'staff-wis', 'staff-chat']) {
  test(ingang + ' bewaart opslaguitkomst ' + opslagUitkomst + ' en wacht op de kern', async () => {
    const routes = new Map(), antwoorden = [], gewist = []; let klaar, doel;
    const wacht = new Promise(resolve => { klaar = resolve; });
    const app = { post(pad, ...fns) { routes.set(pad, fns.at(-1)); } };
    const f = key => { doel = key; return wacht; };
    const ctx = { app, auth() {}, supplierAuth() {}, liveCodename: () => 'SYNTHETISCH', accounts: {}, lidGesprek: { bewaak: () => () => {} }, ervaringLid: {}, idGeverifieerd: () => false,
      pestgrens: { poort: () => null }, contextDomeinen: { scherm: () => ({}) },
      fluister: { fluisterVergeet: f, fluisterZeg: f, wisDraad: (wie, r) => { gewist.push(wie); return r; } } };
    const staff = ingang.startsWith('staff'), chat = ingang.endsWith('chat');
    const modulePad = staff ? '../server/routes/staff/dienst-fluister'
      : chat ? '../server/routes/member/persoonlijk-rahul' : '../server/routes/member/persoonlijk';
    require(modulePad)(ctx);
    const pad = '/api/' + (staff ? 'staff/' : '') + 'fluister' + (chat ? '' : '/vergeet');
    const res = { code: 200, status(n) { this.code = n; return this; }, json(v) { antwoorden.push({ code: this.code, v }); } };
    const bezig = routes.get(pad)({ session: { key: 'user-17', account: { id: 17 } }, supplier: { code: 'TEST' }, actor: { staffId: '17' },
      body: { q: 'vergeet alles', wat: 'alles', key: 'andere-persoon' } }, res);
    assert.equal(antwoorden.length, 0);
    assert.equal(doel, staff ? 'staff:TEST:17' : 'user-17');
    klaar({ status: 503, error: 'Veilige uitleg', opslagUitkomst, stack: 'PRIVE', cause: 'PRIVE', snapshot: 'PRIVE' });
    await bezig;
    assert.deepEqual(antwoorden, [{ code: 503, v: { error: 'Veilige uitleg', opslagUitkomst } }]);
    // kan het geheugen al weg zijn, dan ook het draadje in de chat; is er niets gebeurd, dan blijft dat staan
    if (ingang === 'lid-wis') assert.deepEqual(gewist, opslagUitkomst === 'onzeker' ? [{ id: 17 }] : []);
  });
}
