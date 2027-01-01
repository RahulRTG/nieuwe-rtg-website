/* RTG Thuis, deel "geldvrij": WANNEER HET GELD VAN EEN VERBLIJF NAAR DE VERHUURDER GAAT.

   Vanaf de dag na vertrek, vanzelf, in de uurronde van het huis (./seinen.js
   `thuisVerloop`). Is een verblijf afgezegd, dan krijgt de gast eerst zijn deel en de
   verhuurder daarna de rest.

   EEN OPEN KLACHT HOUDT HET TEGEN tot een medewerker beslist: vrijgeven, of een deel of
   alles terug (./geldbesluit.js). Kan de klachtenlijst niet worden gelezen, dan gaat er niets
   weg. Lukt een boeking niet, zoals bij een volle wallet van de verhuurder, dan blijft
   het geld staan, ziet hij waarom, en probeert de volgende ronde het opnieuw. */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');
const { maakFactuurVoorLid } = require('../lidacties/factuur');
const huisklok = require('../../lib/klok').nu;
const { MAX_BOEKING, stukken } = require('./geldstukken');

module.exports = ({ geld, voorschot, boekingen, huizen, save, facturatieVan, hostNaam }) => {
  const { OPEN, vast, terug, deel, vind, pay } = geld;
  const bezig = new Set();

  /* Boven de grens van een boeking in stukken; wat al weg is staat op de boeking (`uit`). */
  async function stukVoorStuk(b, p, naar, centen, al) {
    const ref = b.ref; let som = 0;
    for (const [i, c] of stukken(centen).entries()) {
      som += c; if (som <= al) continue;
      const r = await p.boekAsync({ van: p.rekPartner(ref), naar, centen: c, soort: 'verblijf', oms: 'Verblijf ' + b.van + ' tot ' + b.tot, ref,
        economischeSleutel: maakSleutel('pay-handeling', i ? ['thuis-vrij', ref, String(i + 1)] : ['thuis-vrij', ref]) });
      if (!r || r.error) return r;
      if (som < centen) { vind(ref).geld.uit = som; save(); }
    }
    return { ok: true };
  }

  async function naarHost(b) {
    let centen = vast(b) - (b.geld.zelfRegelen || 0); const ref = b.ref, host = String(b.host || '');
    if (centen <= 0 && !(b.geld.inhoud && !b.geld.vrij)) return false;
    if (b.hostWeg || !host) { if (b.geld.hostRest !== centen) { b.geld.hostRest = centen; save(); } return false; } // een taak voor het kantoor (./geldrest.js)
    const zaak = host.startsWith('zaak:') ? host.slice(5) : null, p = pay();
    if (!p) return false;
    // schoot RTG eerder iets voor deze verhuurder voor, dan gaat dat er eerst af (./geldvoorschot.js)
    const in_ = await voorschot.houdIn(b, centen);
    const al = b.geld.uit || 0; // van een eerdere poging in stukken
    if (!in_.error) centen = in_.centen - (b.geld.zelfRegelen || 0) + al;
    const r = in_.error ? in_ : await stukVoorStuk(b, p, zaak ? p.rekPartner(zaak) : p.rekLid(host), centen, al);
    const nu = vind(ref); if (!nu) return false;
    if (!r || r.error) { const w = String((r && r.error) || 'RTG Pay gaf geen antwoord.').slice(0, 160); if (nu.geld.wacht !== w) { nu.geld.wacht = w; save(); } return false; }
    if (nu.geld.vrij) return false;
    delete nu.geld.uit;
    // een zaak verkoopt een verblijf; een lid dat zijn huis verhuurt schrijft geen factuur
    const metFactuur = !!zaak && !nu.gastWeg && nu.status !== 'geannuleerd';
    const ingehouden = (nu.geld.inhoud || []).reduce((s, i) => s + i.centen, 0), verdiend = centen + ingehouden;
    nu.geld.vrij = { centen, ...(ingehouden ? { ingehouden } : {}), ...(metFactuur ? { factuur: true } : {}), op: new Date(huisklok()).toISOString() }; delete nu.geld.wacht;
    save();
    if (metFactuur) await maakFactuurVoorLid(facturatieVan && facturatieVan())({ supplierCode: zaak,
      supplierNaam: hostNaam(host), codenaam: nu.gast, ref, methode: 'rtg', regels: [{ omschrijving: 'Verblijf ' + nu.titel, aantal: 1, stuk: verdiend / 100 }] });
    return true;
  }

  /* Annuleren met geld: eerst het deel van de gast terug, dan `zet` de stand. De
     verhuurder krijgt wat overblijft meteen, of na een open klacht. */
  async function annuleer(ref, pct, waarom, zet) {
    if (bezig.has(ref)) return { status: 409, error: 'Er loopt al iets met dit geld. Probeer het zo opnieuw.' };
    // in stukken: de stand eerst, zodat een storing halverwege geen half teruggegeven verblijf laat doorgaan
    if (deel(vind(ref), pct) > MAX_BOEKING && !vind(ref).gastWeg) {
      const centen = deel(vind(ref), pct), m = await metVoorschot(ref, centen, waarom, zet);
      await geefVrij(ref);
      return vind(ref).geld.plan ? m : { ok: true, terugCenten: centen }; // soms lukt het meteen daarna alsnog
    }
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
    if (b && b.status !== OPEN) geld.vindGastgeld(b); // het antwoord viel weg, het geld niet
    if (!b || !b.geld || (vast(b) <= 0 && !b.geld.plan && !(b.geld.inhoud && !b.geld.vrij)) || bezig.has(ref)) return false;
    bezig.add(ref);
    try {
      if (b.geld.plan) { await voorschot.voltooi(ref); return false; } // eerst de gast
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

  /* De gast krijgt geld terug dat al bij de verhuurder is: RTG schiet het voor. De stand mag
     eerst, want het plan ligt vast; lukt het boeken nu niet, dan doet de uurronde het. */
  async function metVoorschot(ref, centen, waarom, zet) {
    if (bezig.has(ref)) return { status: 409, error: 'Er loopt al iets met dit geld. Probeer het zo opnieuw.' };
    bezig.add(ref);
    try {
      voorschot.maakPlan(vind(ref), centen, waarom, zet);
      const r = await voorschot.voltooi(ref);
      return { ok: true, terugCenten: r.error ? 0 : centen, ...(r.error ? { let: geld.restzin(vind(ref)) } : {}) };
    } finally { bezig.delete(ref); }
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

  const kandidaten = () => boekingen().filter(b => b && ((b.viaRtg && b.status === OPEN) || vast(b) > 0 || (b.geld && (b.geld.plan || (b.geld.inhoud && !b.geld.vrij))) || ((b.poging || (b.delen && !b.geld)) && !b.gastWeg))).map(b => b.ref);

  return { annuleer, metVoorschot, stopLaat, geefVrij, vervalOnbetaald, kandidaten, ...require('./geldbesluit')({ geld, voorschot, save, bezig, metVoorschot }) };
};
