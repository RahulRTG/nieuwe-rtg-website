/* RTG Thuis, deel "geldbesluit": EEN MEDEWERKER BESLIST OVER EEN KLACHT (../ledenbalie-klacht.js)
   en kiest hoeveel de gast terugkrijgt. Staat het geld nog vast, dan gaat het daaruit. Is de
   verhuurder al betaald, dan betaalt RTG de gast en houdt dat in op de volgende uitbetalingen
   van de verhuurder (./geldvoorschot.js). */
'use strict';
const { MAX_BOEKING } = require('./geldstukken');
const cent = n => Math.round((Number(n) || 0) * 100);

module.exports = ({ geld, voorschot, save, bezig, metVoorschot }) => {
  const { vast, terug, vind } = geld;

  /* HET BESLUIT VAN EEN MENS over een klacht: hoeveel gaat er terug naar de gast. Nul is
     vrijgeven, alles is alles. De rest volgt de gewone weg. `sleutel` = de klacht. */
  async function besluit(ref, terugEuro, sleutel) {
    const b = vind(String(ref || ''));
    if (!b || !b.geld) return { status: 404, error: 'Voor dit verblijf staat er geen geld vast bij RTG.' };
    const centen = cent(terugEuro);
    if (!Number.isFinite(Number(terugEuro)) || terugEuro === '' || terugEuro == null || centen < 0) return { status: 400, error: 'Vul in hoeveel de gast terugkrijgt; nul mag ook.' };
    if (bezig.has(b.ref)) return { status: 409, error: 'Er loopt al iets met dit geld. Probeer het zo opnieuw.' };
    const waarom = 'klacht-' + sleutel, al = b.geld.terug.some(t => t.waarom === waarom);
    // de verhuurder is al betaald: RTG schiet voor wat er niet meer vaststaat
    if (!al && b.geld.vrij && !b.gastWeg && centen > vast(b)) {
      if (b.geld.plan || centen > voorschot.ruimte(b)) return { status: 409, error: 'De gast kan hooguit ' + geld.euro(b.geld.plan ? 0 : voorschot.ruimte(b)) + ' terugkrijgen.' };
      const voor = centen - vast(b), r = await metVoorschot(b.ref, centen, waarom);
      return r.error ? r : { ok: true, terugCenten: centen, vastCenten: 0, voorschotCenten: voor, verblijf: vind(b.ref) };
    }
    if (!al && !b.gastWeg && centen > MAX_BOEKING && centen <= vast(b) && !b.geld.plan) {
      const heel = centen === vast(b) && b.status === 'bevestigd' && b.van > geld.vandaag();
      await metVoorschot(b.ref, centen, waarom, x => { if (heel) Object.assign(x, { status: 'geannuleerd', terugPct: 100, reden: 'RTG besliste na een klacht.' }); });
      const nu = vind(b.ref); return { ok: true, terugCenten: centen, vastCenten: vast(nu) - (nu.geld.plan ? nu.geld.plan.centen : 0), verblijf: nu };
    }
    bezig.add(b.ref);
    try {
      const r = await terug(b, centen, waarom);
      if (r.error) return r;
      const nu = vind(b.ref);
      // de gast is weg: zijn deel blijft staan als taak voor het kantoor (./geldrest.js)
      if (r.zelfRegelen) return { ok: true, terugCenten: centen, vastCenten: vast(nu) - centen, zelfRegelen: true, verblijf: nu };
      // alles terug voor het begon: dan is er ook geen verblijf meer
      if (vast(nu) === 0 && nu.status === 'bevestigd' && nu.van > geld.vandaag()) { Object.assign(nu, { status: 'geannuleerd', terugPct: 100, reden: 'RTG besliste na een klacht.' }); save(); }
      return { ok: true, terugCenten: r.centen, vastCenten: vast(nu), verblijf: nu };
    } finally { bezig.delete(b.ref); }
  }

  // wat het kantoor bij een klacht moet weten: het bedrag, niet wie
  const stand = ref => { const b = vind(String(ref || '')); return b && b.geld ? { betaald: b.geld.centen / 100, vast: vast(b) / 100, terug: geld.zicht(b).terug, naarHost: geld.zicht(b).naarHost, hooguit: b.geld.plan ? 0 : (b.geld.vrij && !b.gastWeg ? voorschot.ruimte(b) : vast(b)) / 100 } : null; };

  return { besluit, stand };
};
