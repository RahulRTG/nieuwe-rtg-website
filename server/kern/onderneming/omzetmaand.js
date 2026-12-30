/* DE OMZET VAN DEZE MAAND, NAAST DEZELFDE DAGEN VAN VORIGE MAAND.

   Een halve maand naast een hele zetten laat elke zaak tot de laatste dag
   krimpen. Daarom loopt vorige maand hier tot hetzelfde moment: 29 december
   14:00 staat naast 1 t/m 29 november 14:00. Had vorige maand die dag niet
   (31 maart), dan telt zij helemaal mee.

   WAT TELT, staat in ../fiscaal/omzetposten.js, dezelfde lijst als de maandboekhouding:
   bestellingen, kassabonnen, ritten en boekingen, elke verkoop een keer, met een
   terugstorting als aftrek in de maand waarin zij gebeurde.

   GEEN VERGELIJKING ZONDER VERLEDEN. Zonder een enkele verkoop van voor deze maand is er
   geen vorige maand om naast te zetten; dan komt er null en geen "+100%". Hetzelfde als
   de bronnen niet ver genoeg teruggaan (`sinds`): bestellingen verhuizen naar het archief
   en oude bonnen vallen af. Ligt die grens in deze maand, dan mist ook het bedrag zelf
   iets, en dat zegt `let`. Was vorige maand nul, dan komt er geen percentage. */
'use strict';

const tijdzone = require('../tijdzone');
const { omzetposten } = require('../fiscaal/omzetposten');

const altijd = () => true;

function omzetmaand(zaak, bronnen, wanneer, sinds) {
  const h = tijdzone.huis(wanneer);
  const eerste = h.datum.slice(0, 8) + '01';
  const vorigeEerste = tijdzone.plusDagen(eerste, -1).slice(0, 8) + '01';
  const zelfdeDag = tijdzone.plusDagen(vorigeEerste, Number(h.datum.slice(8)) - 1);
  const start = tijdzone.middernacht(eerste).toISOString();
  const vorigeStart = tijdzone.middernacht(vorigeEerste).toISOString();
  const tot = zelfdeDag < eerste ? tijdzone.moment(zelfdeDag, h.minuten).toISOString() : start;

  let nu = 0, toen = 0, verleden = false;
  for (const p of omzetposten(zaak, bronnen, altijd)) {
    const at = String(p.at || ''), bedrag = Number(p.bedrag) || 0;
    if (!at) continue;
    if (at >= start) nu += bedrag;
    else {
      verleden = true;
      if (at >= vorigeStart && at < tot) toen += bedrag;
    }
  }
  const waarde = Math.round(nu);
  if (sinds && sinds > start) return { waarde, vorige: null, let: 'Verkopen van eerder deze maand zijn niet allemaal bewaard; het echte bedrag kan hoger zijn.' };
  if (!verleden || (sinds && sinds > vorigeStart)) return { waarde, vorige: null };
  toen = Math.round(toen);
  return { waarde, vorige: { waarde: toen, van: vorigeEerste, tot: zelfdeDag < eerste ? zelfdeDag : tijdzone.plusDagen(eerste, -1),
    procent: toen > 0 ? Math.round((waarde - toen) / toen * 1000) / 10 : null } };
}

/* De bronnen van een zaak, met het moment vanaf waar ze samen compleet zijn. */
function maakOmzetVan({ db, ordersVanZaak, boekingenVanZaak }) {
  const { volledigSinds } = require('../kassa/bonlade');
  const { omzetbronnen } = require('../fiscaal'), { mallomzet } = require('../mall/verkoopvorm');
  return (zaak, wanneer) => {
    const bronnen = { ...omzetbronnen(db, zaak), orders: ordersVanZaak(zaak.code).concat(mallomzet(db.data.winkelBestellingen, zaak.code)), boekingen: boekingenVanZaak(zaak.code) };
    const archief = new Date(bronnen.archief).toISOString(), lade = volledigSinds(bronnen.kassabonnen);
    return omzetmaand(zaak, bronnen, wanneer, lade && lade > archief ? lade : archief);
  };
}

module.exports = { omzetmaand, maakOmzetVan };
