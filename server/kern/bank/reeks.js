/* RTG Bank, deel "reeks": een batch is EEN handeling. Alles wordt geboekt of niets.

   De batch controleerde het totaal vooraf en boekte daarna post voor post. Tussen twee
   posten kwam een andere batch of overboeking aan de beurt, en dan paste de rest niet
   meer: twee runs tegelijk gaven 2 van 3 en 1 van 3 geboekt, allebei met "gelukt" en het
   volle totaal.

   - Zonder motor loopt de reeks synchroon: er zit geen wachtmoment meer tussen de
     controle en de laatste post.
   - Met de Rust-motor houdt de reeks het schrijfslot vast tot hij klaar is. Valt de motor
     halverwege weg, dan is het antwoord een fout met het aantal dat al vaststaat. Elke
     post draagt een eigen sleutel, dus dezelfde opdracht opnieuw sturen boekt alleen wat
     nog ontbreekt. */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');

module.exports = ({ guardCheck, boek, boekMotor, metSlot, geldModus, grootboek, saldoVan, bodem }) => {
  const rond = p => Math.round(Number(p && p.centen));
  function past(van, posten, soort) {
    let totaal = 0;
    for (const p of posten) {
      const c = rond(p);
      /* Alles wat tot nu toe in de batch zit gaat mee: samen mogen de posten niet over de
         eigen grens van het lid heen, ook als elke post er los onder blijft. */
      const fout = guardCheck({ van, naar: p.naar, c, soort, alvast: totaal });
      if (fout) return fout;
      totaal += c;
    }
    return saldoVan(van) - totaal < bodem(van)
      ? { status: 402, error: 'Onvoldoende saldo of rood-staan-ruimte voor de hele batch.' } : null;
  }

  /* `kenmerk` is de identiteit van de opdracht (bronrekening + idem-sleutel). */
  async function boekReeks({ van, posten, soort, kenmerk }) {
    if (geldModus !== 'motor') {
      const fout = past(van, posten, soort);
      if (fout) return fout;
      for (const p of posten) {
        const b = boek({ van, naar: p.naar, centen: p.centen, soort, oms: p.oms });
        // kan na `past` alleen nog door een uitgezette betaalstand: dan al bij de eerste post
        if (b.error) return b;
      }
      return { ok: true, geboekt: posten.length };
    }
    return metSlot(async () => {
      const gezien = new Map();
      const rijen = posten.map(p => {
        const zelfde = p.naar + '|' + rond(p), n = (gezien.get(zelfde) || 0) + 1;
        gezien.set(zelfde, n);                       // de volgorde van de regels telt niet mee
        return { ...p, sleutel: maakSleutel('pay-handeling', ['bank-batch', kenmerk, zelfde, String(n)]) };
      });
      const staat = new Set(grootboek().filter(r => r && r.van === van && r.soort === soort && r.ref).map(r => r.ref));
      const open = rijen.filter(r => !staat.has(r.sleutel));
      const fout = open.length ? past(van, open, soort) : null;
      if (fout) return fout;
      let geboekt = rijen.length - open.length;
      for (const r of open) {
        const b = await boekMotor({ van, naar: r.naar, centen: r.centen, soort, oms: r.oms, ref: r.sleutel, economischeSleutel: r.sleutel });
        if (b.error) return { status: b.status || 502, code: 'batch-onvolledig', geboekt, aantal: rijen.length,
          error: 'De opdracht is nog niet compleet: ' + geboekt + ' van ' + rijen.length +
            ' betalingen staan vast. Verstuur dezelfde opdracht opnieuw; wat al vaststaat wordt niet nog eens geboekt.' };
        geboekt++;
      }
      return { ok: true, geboekt };
    });
  }
  return { boekReeks };
};
