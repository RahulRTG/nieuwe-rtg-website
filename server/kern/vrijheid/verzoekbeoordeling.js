/* Aanvraag en hervatte beoordeling gebruiken dezelfde rechten en besluitweg.
   Rechten blijven bij contract/payroll; boekingen blijven bij Vrijheid. */
'use strict';
const B = require('./besluit');
const C = require('./categorieen');

module.exports = ({ org, afwezig, beoordelingsbron }) => (code, team, verzoek, opties) => {
  const id = verzoek.id;
  if (id && !verzoek.aanvraag) {
    let delen;
    try { delen = JSON.parse(verzoek.inhoud); } catch (e) { delen = null; }
    if (verzoek.soort === 'SHIFT_SWAP' || !Array.isArray(delen) || delen[6])
      return { uitkomst: 'UNKNOWN', stappen: [{ stap: 'RIGHTS_POLICY', stand: 'UNKNOWN',
        uitleg: 'De oorspronkelijke ruil- of vervangingsinvoer ontbreekt. Trek het oude verzoek in en dien het opnieuw in.' }] };
  }
  verzoek = verzoek.aanvraag || verzoek;
  const o = opties || (beoordelingsbron && beoordelingsbron(code, team, verzoek));
  if (!o || !o.beleid) return null;
  const staat = org(code), jaar = String(verzoek.datum || '').slice(0, 4);
  const rtg = o.beleid.waarde('rtgDag.perJaar'), r = o.rechten || {};
  const saldi = C.saldi({ wettelijk: r.wettelijk != null ? r.wettelijk : null,
    contractueel: r.contractueel != null ? r.contractueel : null, rtgDag: rtg.open ? null : rtg.waarde },
    staat.boekingen.filter(b => b.persoon === verzoek.persoon && !b.ingetrokken && String(b.datum).startsWith(jaar)));
  for (const t of ['wettelijk', 'contractueel'])
    if (saldi[t] && saldi[t].recht == null && r.waarom && r.waarom[t]) saldi[t].reden = r.waarom[t];
  return B.beoordeel({ team, beleid: o.beleid, verzoek, afwezig: afwezig(code, id),
    grootboek: staat.grootboek, saldi, vandaag: o.vandaag });
};
