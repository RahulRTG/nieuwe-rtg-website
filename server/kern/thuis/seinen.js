'use strict';
/* RTG Thuis, deel "seinen": WIE HOORT WAT. Thuis kent gast en verhuurder alleen als
   codenaam (of `zaak:CODE`), en niemand hoorde iets: wie zijn scherm niet opende, wist
   niet dat er een aanvraag lag of dat zijn verblijf doorging.

   Eerst zoeken wie de ontvangers zijn, dan pas de handeling, dan de melding: zo staan
   handeling en melding in dezelfde vastlegging. Een melding draagt plaats, data en
   codenaam, nooit wat iemand schreef; de reden van een afzegging is voor de ander
   bedoeld en gaat wel mee. */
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
  const alle = (hosts, body) => hosts.forEach(a => stuur(a, body));

  /* Een handeling op een bestaande boeking: `vertel` krijgt haar na afloop. */
  const met = (naam, vertel) => async (codenaam, ref, ...rest) => {
    const k = await kanten(vind(ref) || null), uit = api[naam](codenaam, ref, ...rest);
    if (uit && !uit.error && !uit.herhaald) vertel(k, vind(ref), uit, codenaam);
    return uit;
  };
  const isGast = (b, codenaam) => b.gast === codenaam;

  return Object.assign({}, api, {
    async thuisBoek(codenaam, data) {
      const k = await kanten(null, String((data || {}).id || '')), uit = api.thuisBoek(codenaam, data);
      if (!uit.error && !uit.herhaald) alle(k.hosts, uit.boeking.status === 'aangevraagd'
        ? codenaam + ' vraagt je huis aan (' + wanneer(uit.boeking) + '). Accepteer of wijs af binnen een week; daarna vervalt de aanvraag.'
        : codenaam + ' heeft je huis geboekt (' + wanneer(uit.boeking) + ').');
      return uit;
    },
    thuisBeslis: met('thuisBeslis', (k, b) => stuur(k.gast, b.status === 'bevestigd'
      ? 'Je verblijf gaat door (' + wanneer(b) + '). Spreek de betaling af met de verhuurder.' : 'De verhuurder kan je verblijf niet plaatsen (' + wanneer(b) + ').')),
    thuisAnnuleer: met('thuisAnnuleer', (k, b) => alle(k.hosts, b.gast + ' heeft geannuleerd (' + wanneer(b) + '). De dagen zijn weer vrij.')),
    thuisHostAnnuleer: met('thuisHostAnnuleer', (k, b) => stuur(k.gast, 'De verhuurder heeft je verblijf geannuleerd (' + wanneer(b) + '): ' + b.reden + ' Betaalde je al iets, vraag dat dan terug bij de verhuurder.')),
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
      return weg.length;
    }
  });
};
