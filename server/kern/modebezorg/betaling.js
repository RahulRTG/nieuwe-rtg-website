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
const OPEN = 'wacht-op-betaling';

module.exports = ({ save, nu, bewerkCollectie, lijst, zetLijst, apartLijst, payVan, facturatieVan }) => {
  const cent = n => Math.round((Number(n) || 0) * 100);
  const euro = n => '\u20AC\u00A0' + (cent(n) / 100).toFixed(2).replace('.', ',');
  const pay = () => { try { return (payVan && payVan()) || null; } catch (e) { return null; } };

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
    await nuVast(bewerkCollectie, { modeBezorg: 'lijst', retailApart: 'lijst' }, null, 'mode-wacht:' + ref);
    return lijst().find(x => x.ref === ref);
  }

  /* Een poging waarvoor vaststaat dat er niets is afgeschreven, laat de stukken weer los. De bezorging lag al vast
     (./winkel.js), dus dit blijft ook staan als het antwoord een weigering is. */
  const laatVallen = ({ ref }) => blijvend(() => {
    for (const r of apartLijst()) if (r && r.bezorgRef === ref) delete r.bezorgRef;
    zetLijst(lijst().filter(x => x.ref !== ref));
    save();
  });

  async function betaal(b) {
    const p = pay();
    if (!p || typeof p.betaalZaak !== 'function') { laatVallen(b); return { status: 503, error: 'RTG Pay is niet bereikbaar. Er is niets afgeschreven.' }; }
    const centen = cent(b.waarde + b.kosten);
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
      if (r.status >= 400 && r.status < 500 && b.status === OPEN && !p.ontvangstZaak({ codenaam: b.codenaam,
        supplierCode: b.supplierCode, idem: 'mode:' + b.ref, ref: b.ref })) laatVallen(b);
      return { status: r.status || 402, error: r.error, code: r.code };
    }
    if (b.status !== OPEN) return { ok: true, herhaald: true }; // een gelijktijdige tik was eerst
    b.status = 'aangevraagd';
    b.betaling = { centen, op: nu(), codenaam: b.codenaam };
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

  // de verkoop is rond: een factuur over de stukken en de bezorgkosten
  function boekFactuur(b) {
    if (!b.betaling || !b.key) return null;
    const regels = regelsVanItems(b.items.map(i => ({ naam: i.naam, qty: i.aantal, prijs: i.prijs })));
    if (b.kosten > 0) regels.push({ omschrijving: 'Bezorgkosten', aantal: 1, stuk: b.kosten });
    return maakFactuurVoorLid(facturatieVan && facturatieVan())({ supplierCode: b.supplierCode, supplierNaam: b.supplierName,
      codenaam: b.betaling.codenaam, ref: b.ref, methode: 'rtg', regels });
  }

  return { OPEN, teller, legVast, betaal, geldTerug, boekFactuur, euro };
};
