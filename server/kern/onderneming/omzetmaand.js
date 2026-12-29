/* DE OMZET VAN DEZE MAAND, NAAST DEZELFDE DAGEN VAN VORIGE MAAND.

   Een halve maand naast een hele zetten laat elke zaak tot de laatste dag
   krimpen. Daarom loopt vorige maand hier tot hetzelfde moment: 29 december
   14:00 staat naast 1 t/m 29 november 14:00. Had vorige maand die dag niet
   (31 maart), dan telt zij helemaal mee.

   GEEN VERGELIJKING ZONDER VERLEDEN. Een zaak zonder een enkele betaalde
   boeking van voor deze maand heeft geen vorige maand om naast te zetten; dan
   komt er null en geen "+100%". Was vorige maand nul, dan staat het bedrag er
   en geen percentage: delen door nul is geen groei.

   Telt betaalde boekingen die niet zijn teruggestort. Kassabonnen zitten er niet
   in. Dit is de enige optelling: het cijfer en de gezondheid lezen allebei hier. */
'use strict';

const tijdzone = require('../tijdzone');

const som = (rijen) => rijen.reduce((n, b) => n + (Number(b.price) || 0), 0);

function omzetmaand(boekingen, wanneer) {
  const h = tijdzone.huis(wanneer);
  const eerste = h.datum.slice(0, 8) + '01';
  const vorigeEerste = tijdzone.plusDagen(eerste, -1).slice(0, 8) + '01';
  const zelfdeDag = tijdzone.plusDagen(vorigeEerste, Number(h.datum.slice(8)) - 1);
  const start = tijdzone.middernacht(eerste).toISOString();
  const vorigeStart = tijdzone.middernacht(vorigeEerste).toISOString();
  const tot = zelfdeDag < eerste ? tijdzone.moment(zelfdeDag, h.minuten).toISOString() : start;

  const betaald = (boekingen || []).filter(b => b && b.paid && !b.refunded).map(b => ({ at: String(b.at || ''), price: b.price }));
  const waarde = Math.round(som(betaald.filter(b => b.at >= start)));
  if (!betaald.some(b => b.at && b.at < start)) return { waarde, vorige: null };
  const toen = Math.round(som(betaald.filter(b => b.at >= vorigeStart && b.at < tot)));
  return { waarde, vorige: { waarde: toen, van: vorigeEerste, tot: zelfdeDag < eerste ? zelfdeDag : tijdzone.plusDagen(eerste, -1),
    procent: toen > 0 ? Math.round((waarde - toen) / toen * 1000) / 10 : null } };
}

module.exports = { omzetmaand };
