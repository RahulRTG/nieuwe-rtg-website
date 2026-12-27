/* HOE HET STAAT MET EEN GEPLANDE POST (./balie.js).

   Een Salon-post met een moment gaat naar de PR-klok, en die is van de PR-kamer
   (routes/supplier/prplus.js): er is een planning, geen twee. De balie bewaart dus
   alleen DAT zij plande, en vraagt bij elke lezing aan de uitgang hoe het ermee
   staat (`uitgangen.salon.stand`). Zo klopt wat de manager, de ochtend, de planning
   en de Post Analyst zien, ook als de klok hem intussen plaatste, tegenhield, of
   als iemand hem in de PR-kamer weghaalde. Er wordt hier niets geschreven.

   Een voorstel van voor 22 december 2026 zei bij het inplannen al `uitgevoerd` en
   heeft geen `gepland`; dat herkennen we aan zijn moment. */
'use strict';

const kan = (v) => v.status === 'goedgekeurd' && !v.verwijzing && !!(v.gepland || v.moment);

module.exports = (uit) => (code) => (v) => {
  if (!kan(v)) return v;
  const vraag = (uit[v.uitgang] || {}).stand;
  const s = typeof vraag === 'function' ? vraag(code, v) : null;
  if (!s && !v.gepland) return v;
  const op = (s && s.op) || (v.gepland && v.gepland.op) || v.moment;
  const n = { ...v, uitgevoerd: false, uitgangReden: null, gepland: { op, stand: s ? s.stand : 'weg' } };
  if (n.gepland.stand === 'geplaatst') {
    return { ...n, uitgevoerd: true, uitkomst: 'geplaatst op De Salon, zoals gepland', verwijzing: { soort: 'salon', id: String(s.id) }, buitenOp: s.geplaatstOp || op };
  }
  if (n.gepland.stand === 'gepland') return n;
  return { ...n, uitkomst: null, uitgangReden: n.gepland.stand === 'weg' ? 'de geplande post is in de PR-kamer weggehaald' : 'niet geplaatst: ' + (s.reden || 'de PR-klok hield hem tegen') };
};
