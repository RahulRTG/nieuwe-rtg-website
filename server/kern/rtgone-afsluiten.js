/* RTG One: de terugweg van wat er al stond.

   Een intentie, een frictie, een voorbereide automatisering en een wachtend
   voorstel konden worden gemaakt en daarna niet meer worden afgesloten: de
   teller van actieve intenties daalde nooit, de verborgen kosten telden alleen
   op, en een voorstel dat de aanvrager zelf niet meer wilde bleef op de agenda
   tot een ander het afwees.

   Niets wordt hier verwijderd. Elk ding krijgt een eindstand met een reden en
   een regel in het spoor, zodat te zien blijft wat er was en waarom het dicht
   ging. Geen rollen en geen oordeel over een besluit: dat blijft in
   ./rtgone-bestuur.js. */
module.exports = ({ S, save, vind, tekst, nu, log }) => {
  const sluit = (x, status, reden, door) => { x.status = status; x.geslotenAt = nu(); x.slotReden = reden; x.geslotenDoor = tekst(door, 80); };

  /* Herzien op de afgesproken datum: opnieuw bevestigen met een nieuwe datum,
     of afsluiten omdat de bedoeling is bereikt of vervallen. */
  function intentieHerzie(body, actor) {
    const x = vind(S().intenties, body.id); if (!x) return { status: 404, error: 'Intentie niet gevonden.' };
    if (x.status !== 'actief') return { status: 400, error: 'Deze intentie is al afgesloten.' };
    const reden = tekst(body.reden, 400);
    if (body.uitkomst === 'bevestigd') {
      const op = tekst(body.herzieOp, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(op)) return { status: 400, error: 'Kies de datum waarop u opnieuw kijkt.' };
      x.herzieOp = op; x.herzienAt = nu(); x.herzienDoor = tekst(actor, 80);
      log(actor, 'intentie-bevestigd', x.id, x.huis);
    } else if (body.uitkomst === 'afgesloten') {
      if (!reden) return { status: 400, error: 'Zeg waarom deze intentie dicht gaat.' };
      sluit(x, 'afgesloten', reden, actor); log(actor, 'intentie-afgesloten', x.id, x.huis);
    } else return { status: 400, error: 'Kies bevestigen of afsluiten.' };
    save(); return { ok: true, intentie: x };
  }

  /* Opgelost (het schuurt niet meer) of onjuist (het was nooit zo): in beide
     gevallen telt de frictie niet langer mee in de verborgen kosten. */
  function frictieSluit(body, actor) {
    const x = vind(S().fricties, body.id); if (!x) return { status: 404, error: 'Frictie niet gevonden.' };
    if (x.status && x.status !== 'open') return { status: 400, error: 'Deze frictie is al afgesloten.' };
    if (!['opgelost', 'onjuist'].includes(body.uitkomst)) return { status: 400, error: 'Kies opgelost of onjuist.' };
    const reden = tekst(body.reden, 400); if (!reden) return { status: 400, error: 'Zeg kort wat er is veranderd.' };
    sluit(x, body.uitkomst, reden, actor); log(actor, 'frictie-' + body.uitkomst, x.id, x.huis);
    save(); return { ok: true, frictie: x };
  }

  /* Voorbereid en toch niet doen: er is niets uitgevoerd, dus er valt niets
     terug te draaien. */
  function automatiseringVervalt(idRuw, actor) {
    const x = vind(S().automatiseringen, idRuw); if (!x) return { status: 404, error: 'Automatisering niet gevonden.' };
    if (x.status !== 'voorbereid') return { status: 400, error: 'Alleen een voorbereide automatisering kan vervallen.' };
    x.status = 'vervallen'; x.vervallenAt = nu();
    log(actor, 'automatisering-vervallen', x.id, x.huis); save(); return { ok: true, automatisering: x };
  }

  /* Alleen de aanvrager, en alleen zolang niemand heeft besloten. Wie al
     gestemd heeft ziet de intrekking met de reden terug. */
  function goedkeuringTrekIn(body, context) {
    const x = vind(S().goedkeuringen, body.id); if (!x) return { status: 404, error: 'Besluit niet gevonden.' };
    if (!context || !context.key || x.aanvrager !== context.key) return { status: 403, error: 'Alleen de aanvrager trekt een voorstel in.' };
    if (x.status !== 'wacht') return { status: 400, error: 'Dit besluit is al gesloten.' };
    const reden = tekst(body.reden, 400); if (!reden) return { status: 400, error: 'Zeg waarom u het voorstel intrekt.' };
    x.status = 'ingetrokken'; x.beslotenAt = nu(); x.intrekReden = reden;
    log(context.label, 'besluit-ingetrokken', x.id, x.huis); save(); return { ok: true, goedkeuring: x };
  }

  return { intentieHerzie, frictieSluit, automatiseringVervalt, goedkeuringTrekIn };
};
