/* Modebezorg (deelmodule): BETALEN BIJ HET BESTELLEN, en het geld terug bij een retour.

   Besluit van de eigenaar, 29 december 2026: een modebezorging wordt vooraf via RTG
   Pay betaald. Er kwam hiervoor nergens geld langs: de winkel telde omzet over
   leveringen die niemand had afgerekend.

   EEN SLEUTEL PER BEZORGING. Betalen gaat met `mode:<ref>` en terugbetalen met
   `mode-terug:<ref>`. Een tweede tik, een herstart halverwege of een nieuwe poging
   is daardoor dezelfde boeking en nooit een tweede.

   DE FACTUUR KOMT BIJ DE OVERHANDIGING en niet bij het betalen: tot dan kan het stuk
   terug, en een teruggebracht stuk is geen verkoop. */
'use strict';
const { blijvend, nuVast } = require('../../db/blijvend');
const { maakFactuurVoorLid, regelsVanItems } = require('../lidacties/factuur');
const OPEN = 'wacht-op-betaling', DICHT = 'geannuleerd';
const ONZEKER = 'Er kwam geen bevestiging van uw betaling. Is er toch iets afgeschreven, dan gaat uw bezorging door of komt uw geld vanzelf terug.';

module.exports = ({ save, nu, bewerkCollectie, lijst, zetLijst, voorraad, payVan, facturatieVan }) => {
  const cent = n => Math.round((Number(n) || 0) * 100);
  const euro = n => '\u20AC\u00A0' + (cent(n) / 100).toFixed(2).replace('.', ',');
  const pay = () => { try { return (payVan && payVan()) || null; } catch (e) { return null; } };

  const vind = ref => lijst().find(x => x.ref === ref);
  const poging = require('../../lib/betaalpoging')({ vind, save });
  const ontvangst = b => { const p = pay(); return p ? p.ontvangstZaak({ codenaam: b.codenaam, supplierCode: b.supplierCode, idem: 'mode:' + b.ref, ref: b.ref }) : null; };
  function boekModegeld(b) { b.betaling = { centen: cent(b.waarde + b.kosten), op: nu(), codenaam: b.codenaam }; delete b.poging; }

  const teller = {
    // null als het lid precies dit bedrag bevestigde
    toets(totaal, gezien) {
      if (gezien != null && gezien !== '' && cent(gezien) === cent(totaal)) return null;
      return { status: 409, code: 'BEVESTIG_BEDRAG', totaal: cent(totaal) / 100,
        error: 'De bezorging kost ' + euro(totaal) + '. Bevestig dit bedrag om te betalen.' };
    }
  };

  /* De bezorging en haar nummer liggen vast VOOR er geld beweegt. Botst het verzoek daarna, dan vindt de volgende poging
     haar terug en gaat onder dezelfde sleutel verder. Anders is er betaald voor niets, en daarna nog een keer. */
  async function legVast(ref) {
    await nuVast(bewerkCollectie, { modeBezorg: 'lijst', retailApart: 'lijst', suppliers: 'lijst' }, null, 'mode-wacht:' + ref);
    return vind(ref);
  }

  /* Een poging waarvoor vaststaat dat er niets is afgeschreven, laat de stukken weer los. De bezorging lag al vast
     (./winkel.js), dus dit blijft ook staan als het antwoord een weigering is. */
  const { laatLos, ligtKlaar } = voorraad;
  const laatVallen = ({ ref }) => blijvend(() => {
    laatLos(ref);
    zetLijst(lijst().filter(x => x.ref !== ref));
    save();
  });

  async function betaal(b) {
    const p = pay();
    if ((!p || typeof p.betaalZaak !== 'function') && b.poging) return { status: 503, error: 'RTG Pay is niet bereikbaar. ' + ONZEKER };
    if (!p || typeof p.betaalZaak !== 'function') { laatVallen(b); return { status: 503, error: 'RTG Pay is niet bereikbaar. Er is niets afgeschreven.' }; }
    const centen = cent(b.waarde + b.kosten);
    poging.begin(b.ref, { at: nu() });
    let r;
    try {
      r = await p.betaalZaak({ codenaam: b.codenaam, supplierCode: b.supplierCode, centen, bijlageCenten: 0,
        soort: 'bestelling', oms: 'Bezorging van ' + b.supplierName, ref: b.ref, idem: 'mode:' + b.ref });
    } catch (e) {
      /* Onzeker: de bezorging blijft wachten en dezelfde aanvraag gaat verder. */
      return { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel.' };
    }
    if (r.error) {
      // 4xx is een weigering voor er geld bewoog; al het andere is onzeker en blijft staan
      if (r.status >= 400 && r.status < 500 && b.status === OPEN && !ontvangst(b)) laatVallen(b);
      return { status: r.status || 402, error: r.error, code: r.code };
    }
    if (b.status === DICHT) { // intussen gestopt: het geld gaat meteen terug
      if (!b.betaling) boekModegeld(b);
      save(); await geldTerug(b);
      return { status: 409, error: 'Deze bezorging gaat niet door. Het geld gaat terug naar uw RTG Pay.' };
    }
    if (b.status !== OPEN) return { ok: true, herhaald: true }; // een gelijktijdige tik was eerst
    b.status = 'aangevraagd';
    boekModegeld(b);
    b.stappen.push({ status: 'aangevraagd', at: b.betaling.op });
    save();
    return { ok: true };
  }

  /* Geld terug gaat voor de stand. Lukt het niet, dan verandert er niets en hoort de
     winkel waarom. Is het lid intussen weg, dan bestaat zijn rekening niet meer: dan
     boekt de software niets en regelt de winkel het zelf. */
  async function geldTerug(b) {
    if (!b.betaling || b.terugbetaald) return { ok: true, centen: b.terugbetaald ? b.terugbetaald.centen : 0 };
    if (!b.key) return { ok: true, centen: 0, zelfRegelen: true };
    const p = pay();
    if (!p || typeof p.terugZaak !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
    let r;
    try { r = await p.terugZaak({ codenaam: b.betaling.codenaam, supplierCode: b.supplierCode, centen: b.betaling.centen,
      bijlageCenten: 0, oms: 'Retour ' + b.supplierName, ref: b.ref, idem: 'mode-terug:' + b.ref }); }
    catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
    if (r.error) return { status: r.status || 409, error: r.error };
    b.terugbetaald = { centen: r.terugCenten, op: nu() };
    save();
    return { ok: true, centen: r.terugCenten };
  }

  /* VIEL HET ANTWOORD WEG, dan vroeg niemand het na: het lid had betaald en de winkel zag
     niets. De uurronde vraagt RTG Pay om het bewijs. Liggen de stukken er nog, dan gaat de
     bezorging door; anders stopt zij en komt het geld terug. */
  async function stop(b) {
    if ((ontvangst(b) || {}).ok && !b.betaling) boekModegeld(b);
    if (b.status === OPEN) { b.status = DICHT; laatLos(b.ref); }
    save();
    return geldTerug(b);
  }
  async function verloop(afronden, meld) {
    let n = 0;
    for (const { ref } of lijst().filter(b => b && b.key && (b.status === OPEN || (b.status === DICHT && !b.terugbetaald && (b.betaling || b.poging))))) {
      const b = vind(ref);
      if (b.status === OPEN && !(ontvangst(b) || {}).ok) {
        // een online bestelling houdt de voorraad een uur vast; komt de betaling later nog binnen, dan gaat zij terug
        if (b.online && Date.parse(b.at) < Date.parse(nu()) - 3600000) { await stop(b); n++; meld(b, 'Uw bestelling bij ' + b.supplierName + ' is vervallen. ' + (b.poging ? ONZEKER : 'Zij is niet betaald; er is niets afgeschreven.')); }
        continue;
      }
      if (b.status === OPEN && ligtKlaar(b)) { if ((await afronden(b)).ok) { n++; meld(b, 'Uw betaling is binnen. ' + b.supplierName + ' maakt uw bezorging klaar.'); } continue; }
      const r = await stop(b);
      if (r.ok && r.centen) { n++; meld(b, 'Uw bezorging van ' + b.supplierName + ' gaat niet door. ' + euro(r.centen / 100) + ' staat weer op uw RTG Pay.'); }
    }
    return n;
  }
  // hij wist zijn account: wat nog wacht stopt, en wat betaald blijkt gaat eerst terug
  async function vertrek(key) {
    for (const { ref } of lijst().filter(b => b && key && b.key === key && (b.status === OPEN || (b.status === DICHT && !b.terugbetaald)))) await stop(vind(ref));
  }

  // wat hij hoort voor hij zijn account wist (opzet/geldbijwissen.js)
  const onzeker = key => lijst().filter(b => b && key && b.key === key && b.poging && !b.betaling && !(ontvangst(b) || {}).ok).map(b => ({ wat: 'uw bezorging van ' + b.supplierName }));

  // de verkoop is rond: een factuur over de stukken en de bezorgkosten
  function boekFactuur(b) {
    if (!b.betaling || !b.key) return null;
    const regels = regelsVanItems(b.items.map(i => ({ naam: i.naam, qty: i.aantal, prijs: i.prijs })));
    if (b.kosten > 0) regels.push({ omschrijving: 'Bezorgkosten', aantal: 1, stuk: b.kosten });
    return maakFactuurVoorLid(facturatieVan && facturatieVan())({ supplierCode: b.supplierCode, supplierNaam: b.supplierName,
      codenaam: b.betaling.codenaam, ref: b.ref, methode: 'rtg', regels });
  }

  return { OPEN, teller, legVast, betaal, geldTerug, stop, verloop, vertrek, onzeker, boekFactuur, euro };
};
