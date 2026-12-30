/* Een reisbureau met een aanvaarde verkoopafspraak dat een reis verkoopt, laat betalen
   en laat leveren; voor test/reiscommissie.test.js en test/reiscommissie.e2e.js. */
'use strict';
const { goed } = require('./reisketen-fixture');

/* Na een herstart is de kantoorsessie weg; daarom logt elke ronde opnieuw in. */
const boardroom = async x => goed(await x.api('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' }), 'boardroom').token;
const ronde = async x => goed(await x.api('/api/office/commercie/ronde', {}, await boardroom(x)), 'ronde').uitslag.commissie;

async function afspraak(x) {
  goed(await x.api('/api/office/commercie/zaakabonnement/zet', { code: x.bureau.code, pas: 'gratis' }, await boardroom(x)), 'abonnement');
  const { versie } = goed(await x.api('/api/supplier/verkoopafspraak', {}, x.bureau.token), 'afspraak lezen');
  goed(await x.api('/api/supplier/verkoopafspraak/aanvaard', { versie, land: 'NL', akkoord: true }, x.bureau.token), 'afspraak aanvaarden');
}

/* `metOfferte: false` als de offerte al via het scherm is aangeboden. */
async function verkoopReis(x, reis, { metOfferte = true, levering = true, pad = '/api/supplier/reisbureau/keten', token = x.bureau.token } = {}) {
  const lees = async () => goed(await x.api('/api/reisbureau/keten', { ref: reis.ref }, x.reiziger.token), 'lezen').reizen[0];
  if (metOfferte) {
    const o = x.offerte(reis);
    o.onderdelen.forEach(p => { p.btwGebied = p.id === 'fiets' ? 'buiten-eu' : 'eu'; });
    goed(await x.api(pad + '/offerte', o, token), 'offerte');
  }
  let nu = await lees();
  goed(await x.api('/api/reisbureau/keten/akkoord', { ref: reis.ref, versie: nu.versie, offerteHash: nu.offerte.hash, idem: 'akkoord-' + reis.ref }, x.reiziger.token), 'akkoord');
  const besluit = async soort => {
    for (const z of [x.hotel, x.transfer, x.fiets]) {
      const eigen = goed(await x.api('/api/supplier/reisbureau/opdrachten', {}, z.token), 'opdrachten').reizen.find(a => a.ref === reis.ref);
      for (const p of (eigen || { opdrachten: [] }).opdrachten) {
        nu = await lees();
        goed(await x.api('/api/supplier/reisbureau/opdracht/besluit', { ref: reis.ref, versie: nu.versie, onderdeel: p.id, besluit: soort,
          bewijsRef: 'PROEF-' + p.id, idem: soort + '-' + p.id + '-' + reis.ref.slice(-12) }, z.token), soort);
      }
    }
  };
  await besluit('accepteer');
  nu = await lees();
  goed(await x.api('/api/reisbureau/keten/betaal', { ref: reis.ref, versie: nu.versie, idem: 'betaal-' + reis.ref }, x.reiziger.token), 'betaal');
  if (levering) await besluit('lever');
  return lees();
}
module.exports = { afspraak, ronde, verkoopReis };
