/* De reizigersingangen van Mobility OS. De motor wordt in index.js gebouwd;
   hier wordt dat ene model tot antwoorden voor het ledenkanaal samengesteld. */
'use strict';

const huisklok = require('../../lib/klok');
const { annuleerCenten, euro } = require('./ritafspraak');
module.exports = function maakReiziger({ ctx, schoon }) {
  const mobToegang = require('./werktoegang')(ctx);
  /* Wat een reiziger te kiezen heeft, hier, nu. Dit antwoord bouwt de app uit
     de actuele modules op, zodat de keuzes nooit naast het register bestaan. */
  function mobAanbod(waar = {}) {
    /* Hoeveel wagens hier echt mogen rijden. Zonder dit getal noemde het scherm
       een soort vervoer beschikbaar zodra de module aanstond, ook zonder wagen. */
    const wagens = ctx.opslag.lees('mobAssets').filter(a => ctx.assetInzetbaar(a, waar).inzetbaar
      && (!waar.stad || !(a.gebieden || []).length || a.gebieden.includes(waar.stad)));
    const uit = [];
    for (const [cat, c] of Object.entries(ctx.CATEGORIEEN)) {
      const m = ctx.modAan(c.module, waar);
      if (!m.aan) continue;
      uit.push({ categorie: cat, naam: c.naam, laag: c.laag, boeking: c.boeking, module: c.module,
        plaatsen: c.plaatsen, bagage: c.bagage, rolstoel: !!c.rolstoel,
        voertuigen: wagens.filter(a => a.categorie === cat).length });
    }
    /* Charter hoort bij elk voertuig dat op aanvraag te boeken is. Voor de
       overige ritsoorten bepaalt het centrale register de vereiste module. */
    const soorten = ctx.RITSOORTEN.filter(r => {
      if (r === 'charter') return uit.some(c => c.boeking === 'aanvraag');
      const modId = ctx.moduleVoor(r, null);
      return modId ? ctx.modAan(modId, waar).aan : false;
    });
    return { ok: true, waar, categorieen: uit, ritsoorten: soorten,
      direct: uit.filter(c => c.boeking === 'direct'),
      opAanvraag: uit.filter(c => c.boeking === 'aanvraag'),
      ervaringen: uit.filter(c => c.boeking === 'ervaring') };
  }

  function mobMijn(session) {
    const toegang = mobToegang.mobEigenToegang(session); if (toegang.error) return toegang;
    const eigen = ctx.opdrachtenVan(session.key);
    const lopend = eigen.find(o => !['afgerekend', 'geannuleerd', 'voltooid', 'no-show'].includes(o.status) && !ctx.ritVerlopen(o)) || null;
    return { ok: true,
      lopend: lopend ? Object.assign(ctx.opdrachtBeeld(lopend, true),
        { positie: lopend.positie || null, mag: ctx.opdrachtVolgende(lopend) }) : null,
      ritten: eigen.slice(0, 25).map(o => ctx.opdrachtBeeld(o)),
      favorieten: session.tier === 'guest' ? [] : ctx.favLijst(session).favorieten };
  }

  function mobVraag(session, body = {}) {
    const toegang = mobToegang.mobVraagToegang(session, body); if (toegang.error) return toegang;
    return ctx.opdrachtMaak({ soort: 'lid', key: session.key, session, groep: session.tier, vraagtAkkoord: true,
      org: toegang.organisatie,
      stad: schoon(body.stad, 40) || null }, body);
  }

  /* Alleen de reiziger zelf kan zijn rit annuleren; dispatch heeft een eigen
     ingang met zijn eigen bevoegdheidscontrole. */
  async function mobAnnuleer(session, body = {}) {
    const toegang = mobToegang.mobEigenToegang(session); if (toegang.error) return toegang;
    const o = ctx.opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.reiziger !== session.key) return { status: 403, error: 'Dit is uw rit niet.' };
    // onderweg stapt niemand meer uit zijn rekening; daarvoor is de knop "er klopt iets niet"
    if (['ingestapt', 'rijdt', 'voltooid', 'betaalprobleem', 'no-show'].includes(o.status))
      return { status: 409, error: 'Deze rit is al begonnen of klaar en kan niet meer geannuleerd worden.' };
    // een rit uit de ledenapp: daar hangt de betaling aan, dus daar begint de annulering (de route)
    if (o.uitApp && o.appRit) return { status: 409, code: 'APP_RIT', appRit: o.appRit, error: 'Annuleer deze rit bij uw ritten in de app.' };
    /* Kost annuleren nu geld, dan eerst het bedrag en daarna pas de knop. Annuleren gaat
       altijd door; lukt de betaling niet, dan staat het bedrag open bij de rit. */
    const nuCenten = annuleerCenten(o, huisklok.nu()), opRekening = !!(o.betaler && o.betaler.soort === 'organisatie');
    if (nuCenten && Number(body.centen) !== nuCenten) return { status: 409, code: 'BEVESTIG_RITKOSTEN', centen: nuCenten,
      error: 'De gratis tijd is voorbij. Annuleren kost nu ' + euro(nuCenten) + (opRekening ? '; dat komt op de rekening van uw werkgever.' : '. U betaalt met RTG Pay.') };
    const r = ctx.opdrachtAnnuleer(o.ref, 'lid', body.reden);
    if (r.error || !r.kosten || opRekening) return r;
    const pay = await ctx.ritKostenBetaal(session, { ref: o.ref, centen: r.kosten });
    return Object.assign(r, { betaald: !pay.error, opdracht: pay.opdracht || r.opdracht,
      kostenUitleg: r.kostenUitleg + (pay.error ? ' Betalen lukte nog niet: ' + pay.error + ' Het bedrag staat open bij uw rit.' : ' Het is betaald met RTG Pay.') });
  }

  return { mobAanbod, mobMijn, mobVraag, mobAnnuleer, mobToegang };
};
