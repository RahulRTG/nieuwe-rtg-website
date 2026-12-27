/* HOE HET STAAT MET EEN GEPLANDE POST (./balie.js).

   Een Salon-post met een moment gaat naar de PR-klok, en die is van de PR-kamer
   (routes/supplier/prplus.js): er is een planning, geen twee. De balie bewaart dus
   alleen DAT zij plande, en vraagt bij elke lezing aan de uitgang hoe het ermee
   staat (`uitgangen.salon.stand`). Zo klopt wat de manager, de ochtend, de planning
   en de Post Analyst zien, ook als de klok hem intussen plaatste, tegenhield, of
   als iemand hem in de PR-kamer weghaalde. Er wordt hier niets geschreven.

   Een voorstel van voor 22 december 2026 zei bij het inplannen al `uitgevoerd` en
   heeft geen `gepland`; dat herkennen we aan zijn moment.

   "ZOALS GEPLAND" STAAT ER ALLEEN ALS HET ZO IS. De klok haalt een post in als de server
   stilstond. Ging hij tien minuten of meer na zijn moment, dan zegt de uitkomst hoeveel later.
   Een post die al meer dan zes uur te laat was, plaatst de klok niet meer; wat er van voor die
   regel staat kan dus dagen later zijn gegaan. */
'use strict';

const MINUUT = 60000, RUIM_LATER = 10;
function hoeLaat(op, geplaatstOp) {
  const n = Math.floor((Date.parse(geplaatstOp) - Date.parse(op)) / MINUUT);
  if (!Number.isFinite(n)) return '';
  if (n < RUIM_LATER) return ', zoals gepland';
  return ', ' + (n < 120 ? n + ' minuten' : n < 2880 ? Math.round(n / 60) + ' uur' : Math.round(n / 1440) + ' dagen') + ' later dan gepland';
}

const kan = (v) => v.status === 'goedgekeurd' && !v.verwijzing && !!(v.gepland || v.moment);

module.exports = (uit) => (code) => (v) => {
  if (!kan(v)) return v;
  const vraag = (uit[v.uitgang] || {}).stand;
  const s = typeof vraag === 'function' ? vraag(code, v) : null;
  if (!s && !v.gepland) return v;
  const op = (s && s.op) || (v.gepland && v.gepland.op) || v.moment;
  const n = { ...v, uitgevoerd: false, uitgangReden: null, gepland: { op, stand: s ? s.stand : 'weg' } };
  if (n.gepland.stand === 'geplaatst') {
    return { ...n, uitgevoerd: true, uitkomst: 'geplaatst op De Salon' + hoeLaat(op, s.geplaatstOp), verwijzing: { soort: 'salon', id: String(s.id) }, buitenOp: s.geplaatstOp || op };
  }
  if (n.gepland.stand === 'gepland') return n;
  return { ...n, uitkomst: null, uitgangReden: n.gepland.stand === 'weg' ? 'de geplande post is in de PR-kamer weggehaald' : 'niet geplaatst: ' + (s.reden || 'de PR-klok hield hem tegen') };
};
