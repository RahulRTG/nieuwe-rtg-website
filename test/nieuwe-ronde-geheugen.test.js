/* WAT MAAR EEN KEER MAG, IN EEN VERZOEK DAT DE SERVER ZELF OPNIEUW BEGINT (server/db/terugdraaien.js, `houdRij`).

   Een code, een uitdaging en de beurten in een gesprek wonen in het geheugen van de server. Botst het verzoek bij het
   opslaan, dan draait het nog een keer. Zonder de regel die hier bewaakt wordt was de code dan "al gebruikt", of telde
   een zin voor twee beurten. Elke plek krijgt hier een echte botsing. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');

/* Een verzoek dat `doe` aanroept, iets opslaat, en `botsingen` keer botst. */
async function wereld(t, doe) {
  let rondes = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use(herkans.terugpunt);
    app.post('/api/doe', async (req, res) => { rondes++; const uit = await doe(req.body); state.db.data.boek.push({ id: crypto.randomUUID() }); save(); res.json({ uit }); });
  });
  w.motor.code = 'PG_REQUEST_CONFLICT';
  const vraag = async (body, botsingen = 1) => {
    let nog = botsingen; rondes = 0;
    w.motor.faal = () => nog-- > 0;
    const r = await w.post('/api/doe', body);
    return { status: r.status, uit: r.body.uit, rondes };
  };
  return vraag;
}

const SESSIE = { key: 'lid', account: { id: 1 } };
const EENMALIG = {
  'de code uit de authenticator-app': () => {
    const { totpOk, totpCode } = require('../server/kern/totp'), geheim = 'JBSWY3DPEHPK3PXP', nu = Date.now();
    return () => totpOk(geheim, totpCode(geheim, nu, 30), nu);
  },
  'de uitdaging van een passkey': () => {
    const o = require('../server/kern/webauthn-ceremonie').maakCeremonieOpslag(); o.zet('lid', 'uitdaging');
    return () => !!o.pak('lid');
  },
  'een getekend bewijsje (nonce)': () => {
    const g = require('../server/kern/commercie/bewijstoken/geheugen').geheugenGezien();
    return () => { const mag = !g.zag('n1'); g.onthoud('n1', Date.now() + 60000); return mag; };
  },
  'de toestemming van een contactpin': () => {
    const pin = require('../server/kern/sociaal/pin-intent')({ crypto });
    const vraag = { actor: 'a', doel: 'b', bron: 'pin', referentie: 'r' }, { token } = pin.pinIntentMaak(vraag);
    return async () => !!(await pin.pinIntentGebruik(token, vraag));
  },
  'het gesprek aan de kantoordeur': () => {
    const k = require('../server/kern/kantoorgesprek').maakKantoorgesprek({ OFFICE_CODE: 'CODE', veiligGelijk: (a, b) => a === b, totpOk: () => false, crypto,
      rememberSession() {}, officeState: () => ({}), logInlog() {}, loginFails: new Map(), noteFailedTry() {} });
    const { id } = k.kantoorStart('ip'); return () => k.kantoorZeg(id, 'code', 'ip', {}).status === 200;
  },
  'de livecode van een contactpin': () => {
    const o = require('../server/kern/sociaal/pin-live-opslag')({ crypto, ttlMs: 60000, maxOpen: 10 }), nu = Date.now();
    o.plaats('Reiger', 'ref', nu);
    return () => !!o.neem('ref', nu);
  }
};

for (const [naam, maak] of Object.entries(EENMALIG))
  test(naam + ': een botsing kost hem niet, en daarna is hij op', async t => {
    delete process.env.REDIS_URL;
    const vraag = await wereld(t, maak());
    assert.deepEqual(await vraag({}), { status: 200, uit: true, rondes: 2 });
    assert.deepEqual(await vraag({}, 0), { status: 200, uit: false, rondes: 1 }, 'een tweede keer kan niet');
  });

/* `max`: zoveel beurten heeft een gesprek. Met een botsing per zin zou elke zin er twee kosten. */
const GESPREK = {
  'het inloggesprek met sleutelwoorden': { max: 6, maak: () => {
    const sw = require('../server/kern/sleutelwoorden-uitdaging').maakUitdaging({ crypto, accounts: { findByLogin: () => null }, herken: async () => false,
      teLang: () => 'Dat is te lang.', slot: { dicht: () => false } });
    const { id } = sw.swStart('iemand'); return () => sw.swZeg(id, 'x');
  } },
  'het aanmeldgesprek': { max: 60, maak: () => {
    const g = require('../server/kern/aanmeldgesprek').maakAanmeldgesprek({ db: { data: {} }, schoon: (s, n) => String(s).trim().slice(0, n), leeftijdVan: () => 30 });
    const { id } = g.intakeStart(); return () => g.intakeZeg(id, '');
  } },
  'het gesprek over ontbrekende gegevens': { max: 30, maak: () => {
    const g = require('../server/kern/gegevensgesprek').maakGegevensgesprek({ accounts: {}, saveMemberState() {}, getMemberState: () => ({}), schoon: s => String(s), onboarding: null,
      gegevenspoort: { ontbreekt: () => [{ veld: 'telefoon', waarom: 'zodat de zaak je kan bellen' }] } });
    const { id } = g.gegevensStart(SESSIE, 'bestellen'); return () => g.gegevensZeg(SESSIE, id, 'waarom?');
  } }
};
for (const [naam, { max, maak }] of Object.entries(GESPREK))
  test(naam + ': een zin is een beurt, ook als het verzoek botste', async t => {
    const vraag = await wereld(t, maak()), standen = [];
    for (let i = 0; i <= max; i++) { const r = await vraag({}); assert.equal(r.status, 200); standen.push((r.uit || {}).status); }
    assert.equal(standen.indexOf(429), max, 'pas na ' + max + ' zinnen is het op');
  });

test('een por die niet werd vastgelegd, houdt de volgende niet tegen', async t => {
  const db = { data: {} }, comm = require('../server/kern/comm').maakComm({ db, save() {}, crypto, codenaamVan: k => ({ 'user-1': 'Vos', 'user-2': 'Ster' })[k] || null });
  const g = comm.gesprekMaak({ soort: 'personal', deelnemers: ['user-1', 'user-2'] });
  const vraag = await wereld(t, () => { try { return comm.nudge('user-1', g.id); } catch (e) { return e.message; } });
  assert.equal((await vraag({}, Infinity)).status, 409);
  assert.equal((await vraag({}, 0)).uit, true);
  assert.match((await vraag({}, 0)).uit, /Even wachten/);
});
