/* HET EINDE VAN EEN GESPREK -- ophangen, gemist, en de lijn die stopt omdat de
   medewerker zijn toegang kwijt is. Opbellen en aannemen staan in
   ./gesprek-lijn.js; de naad ligt daar vanwege keuringsregel 13. */
'use strict';

module.exports = function maakGesprekEinde(c) {
  const { G, vind, ververs, stand, kort, nu, schoon, zaken, loop, save, sseToCustomer, sseToOffice } = c;

  /* `melder`: hangt het lid zelf op, dan alleen in zijn eigen gesprek. */
  async function eind(id, { door, melder } = {}) {
    await ververs();
    const g = vind(id);
    if (!g || (melder !== undefined && g.melder !== melder)) return { status: 404, error: 'Deze oproep kennen wij niet.' };
    if (g.status === 'beeindigd') return { ok: true, gesprek: kort(g), let: 'Dit gesprek was al voorbij.' };
    // Verlopen terwijl het rinkelde is ook gemist: er heeft niemand opgenomen.
    const gemist = stand(g) !== 'bezig';
    g.status = 'beeindigd'; g.beeindigdAt = nu();
    g.seconden = g.aangenomenAt ? Math.round((Date.parse(g.beeindigdAt) - Date.parse(g.aangenomenAt)) / 1000) : null;
    const z = zaken.vind(g.zaak);
    if (z) {
      /* EEN GEMIST GESPREK IS GEEN NUL SECONDEN. Wie hier een duur van 0 zou
         wegschrijven, telt straks gemiste oproepen mee in een gemiddelde
         gespreksduur -- en dan wordt dat gemiddelde beter naarmate er minder
         mensen worden geholpen. */
      loop.noteer(z, { wat: 'gesprek', naar: gemist ? 'gemist' : 'beeindigd',
        gesprek: g.id, door: schoon(door, 60) || null, seconden: g.seconden });
      if (gemist) {
        loop.bericht(z.id, { van: 'systeem',
          tekst: 'U heeft gebeld en wij hebben niet opgenomen. Uw melding staat hier; wij reageren erop.' });
      }
    }
    save();
    if (typeof sseToCustomer === 'function') {
      try { sseToCustomer(g.melder, 'servicebel', { kind: 'hangup', gesprek: g.id, zaak: g.zaak }); } catch (e) {}
    }
    return { ok: true, gesprek: kort(g) };
  }

  /* Wie zijn toegang tot het kantoor kwijtraakt, blijft niet aan de lijn: elk
     lopend gesprek van deze medewerker stopt, aan beide kanten. */
  async function eindVanMens(mens) {
    if (!mens) return 0;
    await ververs();
    const lopend = G().filter(g => g.mens === String(mens) && stand(g) === 'bezig').map(g => g.id);
    for (const id of lopend) {
      if (typeof sseToOffice === 'function') {
        try { sseToOffice('servicebel', { kind: 'hangup', gesprek: id }, { mens: String(mens), balie: true }); } catch (e) {}
      }
      await eind(id, { door: 'toegang ingetrokken' });
    }
    return lopend.length;
  }

  return { eind, eindVanMens };
};
