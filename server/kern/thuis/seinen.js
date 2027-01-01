'use strict';
/* RTG Thuis, deel "seinen": WIE HOORT WAT. Thuis kent gast en verhuurder alleen als
   codenaam (of `zaak:CODE`), en niemand hoorde iets: wie zijn scherm niet opende, wist
   niet dat er een aanvraag lag of dat zijn verblijf doorging.

   Eerst zoeken wie de ontvangers zijn, dan pas de handeling, dan de melding: zo staan
   handeling en melding in dezelfde vastlegging. Een melding draagt plaats, data en
   codenaam, nooit wat iemand schreef; de reden van een afzegging is voor de ander
   bedoeld en gaat wel mee. */
const { datumIn, hhmmIn } = require('../tijdzone');
module.exports = (ctx, api, { notify, notifySupplier, keyVan }) => {
  const { boekingen, huizen } = ctx;
  const vind = ref => boekingen().find(x => x.ref === String(ref || ''));

  async function adres(codenaam) {
    const s = String(codenaam || '');
    if (s.startsWith('zaak:')) return { zaak: s.slice(5) };
    try { const t = s && await keyVan(s); return { key: t && t.key }; } catch (e) { return {}; }
  }
  async function kanten(b, huisId) {
    const h = huizen()[b ? b.huisId : huisId] || {}, host = (b && b.host) || h.host;
    return { gast: b ? await adres(b.gast) : null, hosts: await Promise.all([host].concat(h.coHosts || []).filter(Boolean).map(adres)) };
  }
  function stuur(a, body) {
    const n = { icon: 'hotel', title: 'RTG Thuis', body };
    if (a && a.zaak) notifySupplier(a.zaak, n); else if (a && a.key) notify(a.key, { ...n, scope: 'orders' });
  }
  const wanneer = b => b.plaats + ', ' + b.van + ' tot ' + b.tot;
  const betaaldAanGast = (k, b) => stuur(k.gast, 'Je verblijf is betaald en gaat door (' + wanneer(b) + ').');
  const alle = (hosts, body) => hosts.forEach(a => stuur(a, body));

  /* Een handeling op een bestaande boeking: `vertel` krijgt haar na afloop. */
  const met = (naam, vertel) => async (codenaam, ref, ...rest) => {
    const nr = ref && typeof ref === 'object' ? ref.ref : ref;
    const k = await kanten(vind(nr) || null), uit = await api[naam](codenaam, ref, ...rest);
    if (uit && !uit.error && !uit.herhaald) vertel(k, vind(nr), uit, codenaam);
    return uit;
  };
  const termijn = b => datumIn(new Date(b.betaalVoor)) + ' om ' + hhmmIn(new Date(b.betaalVoor)) + ' uur';
  const isGast = (b, codenaam) => b.gast === codenaam;

  const bedrag = n => ctx.geld.euro(Math.round(n * 100));

  const zelf = (k, b) => { const t = 'Betalen via RTG kan nu niet. Het verblijf gaat door (' + wanneer(b) + '); spreek de betaling samen af.', rest = ctx.geld.restzin(b);
    stuur(k.gast, t + (rest ? ' ' + rest : '')); alle(k.hosts, t); };

  /* Het geld van de verblijven: onbetaald vervalt, en de dag na vertrek gaat het naar de
     verhuurder. Een verblijf dat faalt houdt de andere niet op. */
  async function geldRonde() {
    let n = 0;
    for (const ref of ctx.geldvrij.kandidaten()) {
      const voor = vind(ref), k = await kanten(voor), stond = voor.status, terug = ctx.geld.terugTotaal(voor);
      try {
        if (await ctx.geldvrij.vervalOnbetaald(ref)) { const b = vind(ref); n++;
          stuur(k.gast, 'Je boeking is vervallen (' + wanneer(b) + '). ' + (ctx.geld.restzin(b) || 'Er is niet op tijd betaald. Er is niets afgeschreven.'));
          alle(k.hosts, b.gast + ' betaalde niet op tijd (' + wanneer(b) + '). De dagen zijn weer vrij.');
        } else if (stond === 'wacht-op-betaling' && vind(ref).status === 'bevestigd' && !vind(ref).viaRtg) { n++; zelf(k, vind(ref));
        } else if (stond === 'wacht-op-betaling' && vind(ref).status === 'bevestigd') { n++; betaaldAanGast(k, voor); alle(k.hosts, 'De gast heeft betaald. Het verblijf gaat door (' + wanneer(voor) + ').'); }
        const door = await ctx.geldvrij.geefVrij(ref), b = vind(ref), nu = ctx.geld.terugTotaal(b);
        if (nu > terug) stuur(k.gast, (b.hostWeg ? 'Je verblijf gaat niet door: de verhuurder heeft geen account meer. ' : '') + 'Er is ' + bedrag((nu - terug) / 100) + ' terug naar je RTG Pay (' + wanneer(b) + ').');
        if (door) { n++; const g = b.geld.vrij; alle(k.hosts, bedrag(g.centen / 100) + ' van het verblijf in ' + wanneer(b) + ' staat op je RTG-saldo.' + (g.ingehouden ? ' Wij hielden ' + bedrag(g.ingehouden / 100) + ' in, omdat RTG eerder een gast voor je terugbetaalde.' : '')); }
      } catch (e) { console.warn('[thuis] het geld van een verblijf wacht op de volgende ronde:', e && e.message); }
    }
    return n;
  }

  return Object.assign({}, api, {
    // het besluit van het kantoor over een klacht: het lid hoort het bij zijn klacht, de verhuurder hier
    async thuisGeldBesluit(ref, terug, sleutel) {
      const k = await kanten(vind(ref) || null), uit = await api.thuisGeldBesluit(ref, terug, sleutel);
      if (!uit.error) { const { verblijf: b, ...rest } = uit; alle(k.hosts, 'RTG besliste over een klacht bij het verblijf in ' + wanneer(b) + '. Terug naar de gast: ' + bedrag(uit.terugCenten / 100) + '. ' + (uit.voorschotCenten ? 'RTG betaalde dat voor je; wij houden ' + bedrag(uit.voorschotCenten / 100) + ' in op je volgende uitbetalingen.' : 'Voor jou: ' + bedrag(uit.vastCenten / 100) + '.')); return rest; }
      return uit;
    },
    async thuisBoek(codenaam, data) {
      const k = await kanten(null, String((data || {}).id || '')), uit = api.thuisBoek(codenaam, data);
      if (!uit.error && !uit.herhaald) alle(k.hosts, uit.boeking.status === 'aangevraagd'
        ? codenaam + ' vraagt je huis aan (' + wanneer(uit.boeking) + '). Accepteer of wijs af binnen een week; daarna vervalt de aanvraag.'
        : uit.boeking.status === 'bevestigd' ? codenaam + ' heeft je huis geboekt (' + wanneer(uit.boeking) + ').'
          : codenaam + ' boekt je huis (' + wanneer(uit.boeking) + '). Het gaat door zodra de betaling binnen is.');
      return uit;
    },
    thuisBeslis: met('thuisBeslis', (k, b) => stuur(k.gast, b.status === 'wacht-op-betaling'
      ? 'De verhuurder zegt ja (' + wanneer(b) + '). Betaal voor ' + termijn(b) + ' via RTG Pay; daarna vervalt de boeking.' : b.status === 'bevestigd'
      ? 'Je verblijf gaat door (' + wanneer(b) + '). Spreek de betaling af met de verhuurder.' : 'De verhuurder kan je verblijf niet plaatsen (' + wanneer(b) + ').')),
    thuisBetaal: met('thuisBetaal', (k, b, uit) => { if (uit.zelfAfspreken) return zelf(k, b); if (uit.deel) return; betaaldAanGast(k, b);
      alle(k.hosts, b.gast + ' heeft betaald. Het verblijf gaat door (' + wanneer(b) + '). Je krijgt het geld 1 dag na vertrek.'); }),
    thuisAnnuleer: met('thuisAnnuleer', (k, b, uit) => { if (uit.terug != null) stuur(k.gast, 'Je hebt geannuleerd (' + wanneer(b) + '). Er is ' + bedrag(uit.terug) + ' terug naar je RTG Pay.'); else if (uit.let) stuur(k.gast, 'Je hebt geannuleerd (' + wanneer(b) + '). ' + uit.let);
      alle(k.hosts, b.gast + ' heeft geannuleerd (' + wanneer(b) + '). De dagen zijn weer vrij.' + (b.geld && b.geld.vrij ? ' Volgens je voorwaarden krijg jij ' + bedrag(b.geld.vrij.centen / 100) + '.' : '')); }),
    thuisHostAnnuleer: met('thuisHostAnnuleer', (k, b, uit) => stuur(k.gast, 'De verhuurder heeft je verblijf geannuleerd (' + wanneer(b) + '): ' + b.reden + (b.viaRtg ? (uit.terug ? ' Je krijgt alles terug: ' + bedrag(uit.terug) + ' staat op je RTG Pay.' : ' ' + (ctx.geld.restzin(b) || 'Er is niets betaald.')) : ' Betaalde je al iets, vraag dat dan terug bij de verhuurder.'))),
    thuisCheckin: met('thuisCheckin', (k, b) => alle(k.hosts, b.gast + ' is ingecheckt (' + wanneer(b) + ').')),
    thuisCheckuit: met('thuisCheckuit', (k, b, uit, wie) => { const t = 'Het verblijf is afgerond (' + wanneer(b) + '). Je kunt nu een review geven.'; if (isGast(b, wie)) alle(k.hosts, t); else stuur(k.gast, t); }),
    thuisRondAf: met('thuisRondAf', (k, b) => stuur(k.gast, 'De verhuurder heeft je verblijf afgerond (' + wanneer(b) + '). Je kunt nu een review geven.')),
    thuisBericht: met('thuisBericht', (k, b, uit, wie) => { const t = 'Nieuw bericht over het verblijf in ' + wanneer(b) + '.'; if (isGast(b, wie)) alle(k.hosts, t); else stuur(k.gast, t); }),
    async thuisVerloop() {
      const open = boekingen().filter(b => b && b.status === 'aangevraagd'), k = new Map();
      for (const b of open) k.set(b.ref, await kanten(b));
      const weg = api.thuisVerlopen();
      for (const b of weg) { const x = k.get(b.ref); if (!x) continue;
        stuur(x.gast, 'De verhuurder reageerde niet op je aanvraag (' + wanneer(b) + '). Die is vervallen; er is niets betaald.');
        alle(x.hosts, 'Je reageerde niet op tijd op de aanvraag van ' + b.gast + ' (' + wanneer(b) + '). De dagen zijn weer vrij.'); }
      return weg.length + await geldRonde();
    }
  });
};
