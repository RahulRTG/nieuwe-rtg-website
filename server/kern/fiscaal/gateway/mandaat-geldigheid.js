/* Actuele mandaatgeldigheid per zaak, soort en datum, met een verklaring.
   Verlenen, intrekken en verzenden blijven bij de bestaande eigenaren. */
'use strict';
module.exports = ({ isDatum, vandaag, lees }) => {
  /* GELDT ER EEN MANDAAT, op deze dag, voor deze zaak en soort. Geeft altijd
     een reden mee -- ook bij ja, want dan staat er WELK mandaat het was, en dat
     is wat er straks bij de zending gestempeld moet worden. */
  function geldt(code, soort, opDatum) {
    const zaak = String(code || '').toUpperCase();
    const d = isDatum(opDatum) ? String(opDatum).slice(0, 10) : vandaag();
    const alle = lees().filter(m => m.code === zaak && m.soort === soort);
    if (!alle.length) return { ok: false, reden: 'Er is geen mandaat voor ' + zaak + ' (' + soort + ').' };
    const geldig = alle.find(m => !m.ingetrokkenOp && m.van <= d && (!m.tot || m.tot >= d));
    if (geldig) return { ok: true, mandaat: geldig,
      reden: 'Mandaat van ' + geldig.doorNaam + ', geldig vanaf ' + geldig.van + (geldig.tot ? ' tot en met ' + geldig.tot : '') + '.' };
    const ingetrokken = alle.find(m => m.ingetrokkenOp);
    if (ingetrokken) return { ok: false,
      reden: 'Het mandaat is ingetrokken op ' + String(ingetrokken.ingetrokkenOp).slice(0, 10) +
        (ingetrokken.reden ? ' (' + ingetrokken.reden + ')' : '') + '.' };
    const verlopen = alle.find(m => m.tot && m.tot < d);
    if (verlopen) return { ok: false, reden: 'Het mandaat liep tot en met ' + verlopen.tot + '.' };
    const later = alle.find(m => m.van > d);
    if (later) return { ok: false, reden: 'Het mandaat gaat pas in op ' + later.van + '.' };
    return { ok: false, reden: 'Er geldt op ' + d + ' geen mandaat voor ' + zaak + '.' };
  }

  return { geldt };
};
