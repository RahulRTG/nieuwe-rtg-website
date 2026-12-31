/* Mobility OS (deelmodule): WIE HOORT WAT, EN WAAR OPENT HET.

   De reiziger kreeg bij elke stap een bewaarde melding, maar die opende het
   OV-scherm en niet zijn rit. De vervoerder kreeg niets: een nieuwe rit, een
   annulering of een overgeboekte rit zag hij pas als hij toevallig op zijn bord
   keek. Beide kanten staan nu hier, naast elkaar.

   WAT DE VERVOERDER LEEST VOLGT HET BORD. Een rit die nog van niemand is, draagt
   daar geen codenaam (./dispatch.js, marktBeeld); de melding dus ook niet. */
'use strict';
const { MELDING } = require('./keten');

const BORD = '/apps/dispatch.html';
const OPEN = ['aangevraagd', 'geprijsd', 'aangeboden'];
const MAX_MARKT = 20;   // zoveel vervoerders horen van een vrije rit; het bord toont hem aan allemaal

module.exports = (ctx) => {
  const { notify, opslag } = ctx;
  const ritLink = (o, view) => '/apps/rit.html?rit=' + encodeURIComponent(o.ref) + '&view=' + (view || 'chauffeur');
  const route = o => ((o.van && o.van.label) || 'vertrek') + ' naar ' + ((o.naar && o.naar.label) || 'bestemming');

  function reizigerHoort(o, status, tekst) {
    if (!o.reiziger) return;
    notify(o.reiziger, { icon: 'auto', title: 'RTG Vervoer', body: tekst || MELDING[status] || 'Uw rit is bijgewerkt.',
      scope: 'mobiliteit', link: ritLink(o) });
  }
  function vervoerderHoort(code, titel, tekst) {
    if (!code || typeof ctx.notifySupplier !== 'function') return;
    ctx.notifySupplier(code, { icon: 'auto', title: titel, body: tekst, link: BORD });
  }
  /* Een nieuwe rit. Heeft hij al een vervoerder, dan die; anders de vervoerders
     die hem nu echt kunnen rijden. Een rit die op akkoord wacht, is van niemand. */
  function nieuweRitGemeld(o) {
    if (o.goedkeuring && o.goedkeuring.status === 'wacht') return;
    if (!OPEN.includes(o.status)) return;
    if (o.vervoerder) return vervoerderHoort(o.vervoerder, 'Nieuwe rit', o.ref + ': ' + route(o) + '.');
    const gezien = new Set();
    for (const a of opslag.lees('mobAssets')) {
      if (gezien.size >= MAX_MARKT) break;
      if (!a || gezien.has(a.vervoerder) || !ctx.magOpDeMarkt(o, a.vervoerder)) continue;
      if (!ctx.assetInzetbaar(a, {}).inzetbaar) continue;
      gezien.add(a.vervoerder);
      vervoerderHoort(a.vervoerder, 'Nieuwe rit in uw stad', route(o) + '. Hij staat vrij op uw bord.');
    }
  }
  /* De werkgever: er wacht een rit op een mens. Alleen de leiding leest dit. */
  function akkoordGevraagd(o) {
    if (!o.organisatie || typeof ctx.notifySupplier !== 'function') return;
    ctx.notifySupplier(o.organisatie, { icon: 'auto', title: 'Rit wacht op uw akkoord',
      body: (o.medewerkerNaam || 'Een medewerker') + ': ' + route(o) + '.', link: '/apps/zakelijk.html', alleenVoor: { staffId: null } });
  }
  return { ritLink, ritRoute: route, reizigerHoort, vervoerderHoort, nieuweRitGemeld, akkoordGevraagd };
};
