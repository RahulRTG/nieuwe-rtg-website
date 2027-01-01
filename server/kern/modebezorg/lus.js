/* Modebezorg (deelmodule): DE LUS NA HET BETALEN, voor wat niet aan de deur gebeurt.

   - annuleren door het lid, zolang het pakket er nog ligt: eerst het geld, dan de stand;
   - versturen per post: de winkel meldt de vervoerder en de volgcode;
   - ontvangst: het lid bevestigt, of na veertien dagen zonder bericht is het rond. Zegt het
     lid dat er niets kwam, dan stopt die klok en is de winkel aan zet;
   - reageert de winkel veertien dagen niet, dan krijgt het lid zijn geld terug.

   Terugsturen na ontvangst loopt via de retour die er al was (../commerce/retourlus.js). */
'use strict';
const DAG = 86400000, REACTIE_DAGEN = 14, HERINNER_DAGEN = 5, ONTVANGST_DAGEN = 14, VRAAG_DAGEN = 7;
const VOOR_VERTREK = ['aangevraagd', 'klaargezet'];

module.exports = (ctx) => {
  const { save, notify, notifySupplier, sseToCustomer, sseToSupplier, sseToOffice, bezorgcode, schoon, lijst, nu, KLAAR, betaling, voorraad } = ctx;
  const { OPEN, geldTerug, stop, teller, euro, boekFactuur } = betaling;
  const vind = ref => lijst().find(b => b && b.ref === String(ref || ''));
  const vanLid = (key, ref) => { const b = vind(ref); return b && key && b.key === key ? b : null; };
  const weg = { status: 404, error: 'Bezorging niet gevonden.' };
  const lid = (b, body) => { if (b.key) { notify(b.key, { icon: '\u{1F45C}', title: b.supplierName, body, scope: 'orders' }); sseToCustomer(b.key, 'sync', { scope: 'modebezorg' }); } };
  const zaak = (b, title, body) => { notifySupplier(b.supplierCode, { icon: '\u{1F45C}', title, body }); sseToSupplier(b.supplierCode, 'sync', { scope: 'modebezorg' }); };
  const wat = b => b.items.map(i => (i.aantal || 1) + '× ' + i.naam).join(', ');
  const stap = (b, status, door) => { b.status = status; b.stappen.push({ status, at: nu(), ...(door ? { door } : {}) }); };

  // geleverd: aan de deur (./koerier.js) of per post
  async function rondAf(b, { at, door }) {
    b.status = 'afgeleverd'; b.afgeleverdAt = at;
    voorraad.geleverd(b.ref, at);
    b.loc = null; b.gps = null; // een bezorgpunt verdwijnt bij het einde van de levering (NAVIGATIE.md N20)
    b.stappen.push({ status: 'afgeleverd', at, door: door || null });
    save();
    await boekFactuur(b);
    sseToSupplier(b.supplierCode, 'sync', { scope: 'modebezorg' }); sseToOffice('sync', { scope: 'modebezorg' });
  }

  async function breekAf(b, waarom, door) {
    if (b.retourBezig) return { status: 409, error: 'Deze bezorging wordt net verwerkt. Probeer het zo nog eens.' };
    b.retourBezig = true;
    const ref = b.ref, open = b.status === OPEN;
    try {
      const r = open ? await stop(b) : await geldTerug(b);
      const n = vind(ref);
      if (r.error && !open) return r;
      if (!open && n.wijze !== 'post') { const dicht = await bezorgcode.sluit({ ref, supplierCode: n.supplierCode, door, waarom }); if (dicht.error) return dicht; }
      if (!open) { voorraad.laatLos(ref); stap(n, 'geannuleerd', door); n.loc = null; n.gps = null; }
      n.reden = waarom; save();
      return { status: 200, ok: true, centen: r.centen || 0, open, let: r.error ? 'Er kwam geen bevestiging van uw betaling. Is er iets afgeschreven, dan komt dat vanzelf terug.' : null };
    } finally { const n = vind(ref); delete b.retourBezig; if (n) delete n.retourBezig; }
  }

  async function annuleer(key, ref) {
    const b = vanLid(key, ref);
    if (!b) return weg;
    if (b.status === 'geannuleerd') return { status: 200, ok: true, herhaald: true };
    if (b.status !== OPEN && !VOOR_VERTREK.includes(b.status))
      return { status: 409, error: KLAAR[b.status] ? 'Deze bestelling loopt niet meer.' : 'Uw bestelling is al onderweg. Daarna kunt u haar terugsturen.' };
    const r = await breekAf(b, 'U heeft geannuleerd.', 'lid');
    if (r.error) return r;
    if (!r.open) zaak(vind(ref), 'Bestelling geannuleerd', b.codenaam + ' annuleerde ' + wat(b) + '.' + (r.centen ? ' Het geld is terugbetaald.' : ''));
    return { status: 200, ok: true, terugCenten: r.centen, ...(r.let ? { let: r.let } : {}) };
  }

  function verstuur(code, ref, { vervoerder, volgcode } = {}, actor) {
    const b = vind(ref);
    if (!b || b.supplierCode !== code || b.status === OPEN) return weg;
    if (b.wijze !== 'post') return { status: 409, error: 'Deze bestelling gaat met een koerier mee.' };
    if (b.status === 'onderweg') return { status: 200, ok: true, herhaald: true };
    if (!VOOR_VERTREK.includes(b.status) || b.retourBezig || b.terugbetaald) return { status: 409, error: 'Deze bestelling loopt niet meer.' };
    const wie = schoon(vervoerder, 40), volg = schoon(volgcode, 60);
    if (wie.length < 2) return { status: 400, error: 'Vul in met welke vervoerder u het pakket verstuurt.' };
    b.zending = { vervoerder: wie, volgcode: volg || null, at: nu() };
    stap(b, 'onderweg', (actor && actor.name) || null); save();
    lid(b, 'Uw bestelling is verstuurd met ' + wie + (volg ? ', volgcode ' + volg : '') + '. Laat in Mijn Mall weten als het er is.');
    return { status: 200, ok: true };
  }

  async function ontvangst(key, ref, goed) {
    const b = vanLid(key, ref);
    if (!b) return weg;
    if (b.wijze !== 'post') return { status: 409, error: 'Bij een koerier geeft u de bezorgcode.' };
    if (b.status === 'afgeleverd' && goed) return { status: 200, ok: true, herhaald: true };
    if (b.status !== 'onderweg' || b.terugbetaald || b.retourBezig) return { status: 409, error: 'Deze bestelling is nu niet onderweg.' };
    if (goed) { delete b.nietOntvangen; await rondAf(b, { at: nu(), door: 'lid' }); return { status: 200, ok: true }; }
    if (b.nietOntvangen) return { status: 200, ok: true, herhaald: true };
    b.nietOntvangen = nu(); save();
    zaak(b, 'Pakket niet aangekomen', b.codenaam + ' meldt dat ' + wat(b) + ' niet is aangekomen. Zoek het uit met de vervoerder, of betaal het geld terug met Retour.');
    return { status: 200, ok: true };
  }

  // een betaling die de vorige keer onzeker bleef, alsnog doen
  async function betaalAlsnog(key, ref, totaal) {
    const b = vanLid(key, ref);
    if (!b) return weg;
    if (b.betaling) return { status: 200, ok: true, herhaald: true };
    if (b.status !== OPEN) return { status: 409, error: 'Deze bestelling loopt niet meer.' };
    return teller.toets(b.waarde + b.kosten, totaal) || ctx.afronden(b);
  }

  // loopt mee in de uurronde (opzet/verloopronde.js); twee keer draaien doet niets extra
  async function ronde() {
    const t = Date.parse(nu()); let n = 0;
    const oud = (at, dagen) => Date.parse(at) < t - dagen * DAG;
    for (const { ref } of lijst().filter(b => b && !KLAAR[b.status] && b.status !== OPEN)) {
      const b = vind(ref);
      if (b.online && b.key && VOOR_VERTREK.includes(b.status)) {
        if (b.terugbetaald || oud(b.at, REACTIE_DAGEN)) {
          const r = await breekAf(b, 'De winkel reageerde niet op tijd.', 'RTG'), v = vind(ref);
          if (r.ok) { n++; lid(v, 'Uw bestelling ' + wat(v) + ' gaat niet door.' + (r.centen ? ' ' + euro(r.centen / 100) + ' staat weer op uw RTG Pay.' : '')); zaak(v, 'Bestelling vervallen', wat(v) + ' van ' + v.codenaam + ' is vervallen: er is niet op tijd verstuurd.'); }
          else if (r.status === 402 && !v.tekortGemeld) { v.tekortGemeld = true; save(); zaak(v, 'Terugbetalen lukt niet', euro(v.betaling.centen / 100) + ' voor ' + wat(v) + ' moet terug naar ' + v.codenaam + ', maar uw RTG Pay-saldo is te laag. Vul het aan; RTG probeert het elk uur opnieuw.'); }
        } else if (!b.herinnerd && oud(b.at, HERINNER_DAGEN)) { b.herinnerd = nu(); save(); n++; zaak(b, 'Bestelling wacht op u', wat(b) + ' van ' + b.codenaam + ' wacht al ' + HERINNER_DAGEN + ' dagen. Na ' + REACTIE_DAGEN + ' dagen gaat het geld terug.'); }
      } else if (b.wijze === 'post' && b.status === 'onderweg' && !b.nietOntvangen) {
        if (oud(b.zending.at, ONTVANGST_DAGEN)) { await rondAf(b, { at: nu(), door: 'RTG' }); n++; lid(vind(ref), 'Wij hoorden niets meer over uw pakket, dus uw bestelling staat op ontvangen. Terugsturen kan nog via uw bestellingen.'); }
        else if (!b.ontvangstGevraagd && oud(b.zending.at, VRAAG_DAGEN)) { b.ontvangstGevraagd = nu(); save(); n++; lid(b, 'Is uw pakket aangekomen? Laat het weten in Mijn Mall. Horen wij niets, dan staat het over een week op ontvangen.'); }
      }
    }
    return n;
  }

  // het geld van een retour is terug (../commerce/retourlus.js); een keer per retour
  function retourBetaald(ref, centen, retourId, bezorgCenten) {
    const b = vind(ref); if (!b || !b.betaling) return false;
    b.retouren = b.retouren || [];
    if (!b.retouren.some(r => r.id === retourId)) { b.retouren.push({ id: retourId, centen, op: nu(), ...(bezorgCenten ? { bezorgCenten } : {}) }); save(); }
    return true;
  }

  return { rondAf, annuleer, verstuur, ontvangst, betaalAlsnog, ronde, retourBetaald };
};
