/* Achtergrondwerk commit via dezelfde collectiepoort als HTTP. Interne
   verwijzingen blijven ook na wissen vindbaar voor een vertraagde objectwrite. */
'use strict';
function maakMediaHerstel({ kern, opslag, actief, ruimOp }) {
  let bezig = false;
  return async function herstel() {
    if (bezig || !opslag.gereed) return; bezig = true;
    try {
      const wachtend = [];
      // De leeskopie selecteert kandidaten zonder de hele collectie per app te
      // vergrendelen. Elke beslissing hieronder herleest onder het SQL-slot.
      for (const [sleutel, a] of Object.entries(kern.S().apps || {})) {
        const rijen = (a.samen?.media || []).filter(m =>
          m.stand !== 'klaar' && (m.stand !== 'gewist' || Date.parse(kern.nu()) - Date.parse(m.laatsteWispoging || m.op) > 86400000));
        wachtend.push(...rijen.map(m => ({ sleutel, m })));
      }
      wachtend.sort((a, b) => String(a.m.laatsteWispoging || '').localeCompare(String(b.m.laatsteWispoging || '')));
      let n = 0;
      for (const { sleutel, m } of wachtend) {
        if (n >= 20) return;
        if (actief.has(m.id)) continue;
        if (['controleren', 'bewaren'].includes(m.stand)) {
          if (Date.parse(kern.nu()) - Date.parse(m.op) <= 300000) continue;
          await opslag.bewerk(sleutel, ({ rijen }) => { const vers = rijen.find(x => x.id === m.id);
            if (vers && ['controleren', 'bewaren'].includes(vers.stand) && Date.parse(kern.nu()) - Date.parse(vers.op) > 300000) opslag.markeer(vers); });
        }
        n++; await ruimOp(sleutel, m.id);
      }
    } finally { bezig = false; }
  };
}
module.exports = { maakMediaHerstel };
