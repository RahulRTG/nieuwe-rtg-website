'use strict';
const { versieVan } = require('./regelsimulatie');
const { projecteer } = require('./regelvoorstel');

function bereidVoor(sctx, g, b) {
  if (!g.l?.id || !g.rechten.includes('werkruimte'))
    return { status: 403, error: 'Een regelvoorstel vraagt een persoonlijk lid met werkruimtebeheer.' };
  if (typeof b.regelsVersie !== 'string' || !b.regelsVersie)
    return { status: 428, error: 'Lees de huidige regels voordat u een publicatie voorbereidt.' };
  if (b.regelsVersie !== versieVan(g.w))
    return { status: 409, error: 'De regels zijn gewijzigd. Beoordeel het voorstel opnieuw.' };
  const p = projecteer({ voorstel: b.regelVoorstel, soort: b.regelVoorstel?.soort,
    regelsVersie: b.regelsVersie }, g.w, sctx.normaliseerRegel);
  if (p.error) return p;
  if (!['contract', 'uitgave'].includes(p.regel.soort))
    return { status: 400, error: 'De voorstelketen ondersteunt contract- en uitgaveregels.' };
  const r = p.regel;
  return { velden: { regelsVersie: b.regelsVersie, valuta: g.w.valuta,
    regelId: b.regelVoorstel.regelId || null, soort: r.soort, boven: r.bovenCenten / 100,
    land: r.land, afdeling: r.afdeling, eist: [...r.eist],
    ...(p.herstelIndex == null ? {} : { herstelIndex: p.herstelIndex }) } };
}
function voerUit(sctx, g, plan) {
  const v = plan.velden;
  if (!g.l?.id || !g.rechten.includes('werkruimte'))
    return { ok: false, status: 403, reden: 'Persoonlijk werkruimtebeheer is vereist.' };
  if (!v.regelsVersie || v.regelsVersie !== versieVan(g.w))
    return { ok: false, status: 409, reden: 'De regels zijn gewijzigd. Maak en beoordeel een nieuw plan.' };
  const invoer = sctx.normaliseerRegel(v);
  if (invoer.error) return { ok: false, status: 400, reden: invoer.error };
  const uit = sctx.bewaarRegel(g, invoer);
  if (uit.error) return { ok: false, status: uit.status, reden: uit.error };
  return { ok: true, resultaat: uit.regel, verwijzing: { soort: 'regel', id: uit.regel.id,
    titel: 'Bedrijfsregel ' + uit.regel.soort } };
}
module.exports = { bereidVoor, voerUit };
