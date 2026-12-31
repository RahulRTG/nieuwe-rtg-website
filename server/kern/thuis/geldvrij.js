/* RTG Thuis, deel "geldvrij": WANNEER HET GELD VAN EEN VERBLIJF NAAR DE VERHUURDER GAAT.

   Vanaf de dag na vertrek, vanzelf, in de uurronde van het huis (./seinen.js
   `thuisVerloop`). Is een verblijf afgezegd, dan krijgt de gast eerst zijn deel en de
   verhuurder daarna de rest.

   EEN OPEN KLACHT HOUDT HET TEGEN tot een medewerker beslist: vrijgeven, of een deel of
   alles terug (`besluit`). Kan de klachtenlijst niet worden gelezen, dan gaat er niets
   weg. Lukt een boeking niet, zoals bij een volle wallet van de verhuurder, dan blijft
   het geld staan, ziet hij waarom, en probeert de volgende ronde het opnieuw. */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');
const { maakFactuurVoorLid } = require('../lidacties/factuur');
const huisklok = require('../../lib/klok').nu;
const cent = n => Math.round((Number(n) || 0) * 100);

module.exports = ({ geld, boekingen, huizen, save, facturatieVan, hostNaam }) => {
  const { OPEN, vast, terug, deel, vind, pay } = geld;
  const bezig = new Set();

  async function naarHost(b) {
    const centen = vast(b) - (b.geld.zelfRegelen || 0), ref = b.ref, host = String(b.host || '');
    if (centen <= 0) return false;
    if (b.hostWeg || !host) { if (b.geld.hostRest !== centen) { b.geld.hostRest = centen; save(); } return false; } // een taak voor het kantoor (./geldrest.js)
    const zaak = host.startsWith('zaak:') ? host.slice(5) : null, p = pay();
    if (!p) return false;
    const r = await p.boekAsync({ van: p.rekPartner(ref), naar: zaak ? p.rekPartner(zaak) : p.rekLid(host), centen, soort: 'verblijf',
      oms: 'Verblijf ' + b.van + ' tot ' + b.tot, ref, economischeSleutel: maakSleutel('pay-handeling', ['thuis-vrij', ref]) });
    const nu = vind(ref); if (!nu) return false;
    if (!r || r.error) { const w = String((r && r.error) || 'RTG Pay gaf geen antwoord.').slice(0, 160); if (nu.geld.wacht !== w) { nu.geld.wacht = w; save(); } return false; }
    if (nu.geld.vrij) return false;
    nu.geld.vrij = { centen, op: new Date(huisklok()).toISOString() }; delete nu.geld.wacht;
    save();
    // een zaak verkoopt een verblijf; een lid dat zijn huis verhuurt schrijft geen factuur
    if (zaak && !nu.gastWeg && nu.status !== 'geannuleerd') await maakFactuurVoorLid(facturatieVan && facturatieVan())({ supplierCode: zaak,
      supplierNaam: hostNaam(host), codenaam: nu.gast, ref, methode: 'rtg', regels: [{ omschrijving: 'Verblijf ' + nu.titel, aantal: 1, stuk: centen / 100 }] });
    return true;
  }

  /* Annuleren met geld: eerst het deel van de gast terug, dan `zet` de stand. De
     verhuurder krijgt wat overblijft meteen, of na een open klacht. */
  async function annuleer(ref, pct, waarom, zet) {
    if (bezig.has(ref)) return { status: 409, error: 'Er loopt al iets met dit geld. Probeer het zo opnieuw.' };
    bezig.add(ref);
    let r;
    try {
      r = await terug(vind(ref), deel(vind(ref), pct), waarom);
      if (r.error) return r;
      zet(vind(ref)); save();
    } finally { bezig.delete(ref); }
    await geefVrij(ref);
    return { ok: true, terugCenten: r.centen };
  }

  /* Is dit verblijf aan de beurt? Geeft true als er geld naar de verhuurder ging. */
  async function geefVrij(ref) {
    let b = vind(ref);
    if (b && b.status !== OPEN) geld.vindBetaling(b); // het antwoord viel weg, het geld niet
    if (!b || !b.geld || vast(b) <= 0 || bezig.has(ref)) return false;
    bezig.add(ref);
    try {
      if (b.geld.laat) { await terug(b, vast(b), 'laat'); return false; }
      if (b.status === 'geannuleerd') {
        const c = b.geld.zelfRegelen ? 0 : deel(b, b.terugPct || 0);
        if (c > 0) { const r = await terug(b, c, 'einde'); if (r.error) return false; }
        b = vind(ref);
      } else if (geld.vandaag() < geld.vrijVanaf(b)) return false;
      if (geld.klachtOpen(b)) return false;
      return await naarHost(b);
    } finally { bezig.delete(ref); }
  }

  /* Stoppen voordat de gast zijn betaling bevestigd zag. Het geld kan alleen naar hem terug,
     dus de stand mag eerst; lukt het boeken nu niet, dan doet de uurronde het. */
  async function stopLaat(ref, zet) {
    const b = vind(ref);
    zet(b); b.terugPct = 100; save();
    await geefVrij(ref);
    const nu = vind(ref) || b;
    return { ok: true, terugCenten: geld.terugTotaal(nu), let: geld.restzin(nu) };
  }

  /* Onbetaald en te laat: is er toch afgeschreven, dan gaat het gewoon door. */
  async function vervalOnbetaald(ref) {
    let b = vind(ref);
    const dicht = !geld.open();
    if (!b || b.status !== OPEN || (!dicht && Date.parse(b.betaalVoor) > huisklok())) return false;
    if (!b.gastWeg && (geld.ontvangst(b) || {}).ok) { await geld.betaal(b); b = vind(ref); if (!b || b.status !== OPEN) return false; }
    // kan betalen via RTG niet, dan vervalt een boeking daar niet om
    if (dicht) { geld.zelfAfspreken(b); save(); return false; }
    Object.assign(b, { status: 'geannuleerd', verlopen: true, terugPct: 0, reden: 'Er is niet op tijd betaald.' });
    save();
    return true;
  }

  /* HET BESLUIT VAN EEN MENS over een klacht: hoeveel gaat er terug naar de gast. Nul is
     vrijgeven, alles is alles. De rest volgt de gewone weg. `sleutel` = de klacht. */
  async function besluit(ref, terugEuro, sleutel) {
    const b = vind(String(ref || ''));
    if (!b || !b.geld) return { status: 404, error: 'Voor dit verblijf staat er geen geld vast bij RTG.' };
    const centen = cent(terugEuro);
    if (!Number.isFinite(Number(terugEuro)) || terugEuro === '' || terugEuro == null || centen < 0) return { status: 400, error: 'Vul in hoeveel de gast terugkrijgt; nul mag ook.' };
    if (bezig.has(b.ref)) return { status: 409, error: 'Er loopt al iets met dit geld. Probeer het zo opnieuw.' };
    bezig.add(b.ref);
    try {
      const r = await terug(b, centen, 'klacht-' + sleutel);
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
  const stand = ref => { const b = vind(String(ref || '')); return b && b.geld ? { betaald: b.geld.centen / 100, vast: vast(b) / 100, terug: geld.zicht(b).terug, naarHost: geld.zicht(b).naarHost } : null; };
  const kandidaten = () => boekingen().filter(b => b && ((b.viaRtg && b.status === OPEN) || vast(b) > 0 || (b.poging && !b.gastWeg))).map(b => b.ref);

  return { annuleer, stopLaat, geefVrij, vervalOnbetaald, besluit, stand, kandidaten };
};
