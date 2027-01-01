/* RTG Werk OS (deellaag): MAG DEZE MENS DEZE UITGAVE NU BETALEN van de rekening van
   de entiteit? Dit leest alleen, en wijzigt niets. ./entiteitbetaling.js vraagt het
   twee keer: aan de deur, en nog eens op de stand die wordt vastgelegd. */
'use strict';

module.exports = (sctx) => {
  const { eigenVeld } = sctx;
  /* Dezelfde druk nog eens krijgt het antwoord van toen; een ander verzoek niet. */
  const vinger = (g, b) => {
    const inhoud = { ...b }; delete inhoud.lidToken; delete inhoud.beheerToken;
    return sctx.crypto.createHash('sha256').update(JSON.stringify([g.l.id, inhoud])).digest('hex');
  };
  const uitgaveVan = (g, id) => (g.w ? eigenVeld(g.w.uitgaven || {}, String(id || '')) : null);

  /* De opdracht aan de bank, met de uitgave als idempotentiesleutel. De binding legt vast
     WAT er is aangeboden: een nieuwe druk mag nooit stil een ander bedrag of IBAN sturen.
     Na een heropening (./uitgave-teruggekomen.js) is het een nieuwe betaling, met een nieuwe sleutel. */
  const sleutel = (g, u) => g.w.code + ':' + u.id + ((u.eerdereBetalingen || []).length ? ':' + (u.eerdereBetalingen.length + 1) : '');
  const opdracht = (g, u) => ({ entiteitId: u.betaalGestart ? u.betaalGestart.entiteitId : g.w.entiteitId, naarIban: u.iban,
    begunstigde: u.begunstigde, centen: Number(u.waardeCenten), oms: 'Uitgave ' + u.id + ': ' + u.omschrijving, sleutel: sleutel(g, u) });
  const binding = (g, u) => sctx.crypto.createHash('sha256').update(JSON.stringify(opdracht(g, u))).digest('hex');

  /* Waarom deze uitgave NU niet van de rekening van de entiteit af mag; null: het mag. */
  function waaromNiet(g, u) {
    const s = sctx.regelStand(g.w, 'uitgave', u);
    if (!s.mag) return { error: 'Deze uitgave is nog niet goedgekeurd. Nog nodig: ' + s.ontbreekt.join(' en ') + '.' };
    const bw = sctx.betaalwijze(g.w);
    if (bw.wijze !== 'entiteit') return { error: 'Deze werkruimte betaalt niet vanaf een entiteit.' + (bw.reden ? ' ' + bw.reden : ''), betaalwijze: bw.wijze };
    if (!u.iban) return { error: 'Deze uitgave heeft geen IBAN van de begunstigde; er valt niets over te maken.' };
    if (!Number.isSafeInteger(Number(u.waardeCenten)) || Number(u.waardeCenten) <= 0) return { error: 'Deze uitgave mist een geldig bedrag.' };
    if (u.betaalGestart && u.betaalGestart.entiteitId !== g.w.entiteitId) return { error: 'De eerdere betaalpoging hoort bij een andere entiteit.' };
    return u.betaalGestart && u.betaalGestart.binding && u.betaalGestart.binding !== binding(g, u)
      ? { error: 'De eerdere betaalpoging heeft een andere bronbinding. Stem eerst die bankuitkomst af.' } : null;
  }

  /* `nee` is het hele antwoord. Anders `u`, met een `bezwaar` als er wel een betaling
     loopt maar er geen nieuwe meer mag. */
  function keur(g, b) {
    const nee = (status, body) => ({ nee: { status, body } });
    if (g.directie || !g.l || !g.l.id || g.alleenLezen || g.l.extern) return nee(403, { error: 'Betalen vraagt een persoonlijk lid met schrijfrechten.', recht: 'geld' });
    const u = uitgaveVan(g, b.id);
    if (!u) return nee(404, { error: 'Die uitgave kennen we niet.' });
    if (u.betaald) return u.betaalBon && u.betaalBon.vinger === vinger(g, b)
      ? nee(200, u.betaalBon.antwoord) : nee(409, { error: 'Deze uitgave is al betaald, sinds ' + u.betaald.at + '.' });
    if (u.door.lidId === g.l.id) return nee(409, {
      error: 'U diende deze uitgave in, dus u betaalt hem niet. Wie een betaling maakt en hem ook uitvoert, heeft de hele keten alleen in handen.' });
    const bezwaar = waaromNiet(g, u);
    return bezwaar && !u.betaalGestart ? nee(409, bezwaar) : { u, bezwaar };
  }

  return { vinger, uitgaveVan, waaromNiet, keur, opdracht, binding };
};
