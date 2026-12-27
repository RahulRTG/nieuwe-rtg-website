/* DE HELE REIS (deelmodule): wat het lid ervan ziet, en hoe het vervoer de
   vlucht volgt als die verandert.

   DE RIT VOLGT, HET KAARTJE NIET. Een taxirit die via deze reis is geboekt kan
   RTG zelf opnieuw inplannen, en dat gebeurt na het akkoord van het lid. Een
   vervoerbewijs is een afspraak met een vervoerder over een tijdvak: dat
   verzetten wij niet, en dan staat er dat het lid het zelf moet regelen.

   DE VERSCHUIVING IS HET VERSCHIL TUSSEN TWEE VLUCHTTIJDEN en geen nieuwe
   planning: de rit blijft dezelfde rit, met hetzelfde aantal minuten ervoor. */
'use strict';

const VERZETBAAR = ['aangevraagd', 'geprijsd', 'aangeboden', 'geaccepteerd'];
const TOEGEWEZEN = ['geaccepteerd', 'onderweg', 'aangekomen'];

module.exports = (ctx) => {
  const { opdrachtMet, opdrachtAnnuleer, kaartMet, kaartStand, lucht, opslag, heelStap, heelZet, heelZetDeel, klok } = ctx;
  const alle = () => opslag.bak('mobHeleReizen');
  const anker = (kant, v) => (kant === 'voor' ? v.vertrekAt : v.aankomstAt) || null;

  /* Waar hoort dit onderdeel te staan bij vlucht `v`? null = weten we niet. */
  const wissel = (d, v) => ((v.wissels || [])[Number(d.kant.split('-')[1])] || {}).landt || null;
  function nieuweTijd(r, d, v) {
    if (d.kant.startsWith('over')) { const w = wissel(d, v); return w && d.anker ? new Date(Date.parse(d.vertrekAt) + Date.parse(w) - Date.parse(d.anker)).toISOString() : null; }
    const oud = anker(d.kant, { vertrekAt: d.bijVertrek || r.vertrekAt, aankomstAt: d.bijAankomst || r.aankomstAt }), nu = anker(d.kant, v);
    return oud && nu ? new Date(Date.parse(d.vertrekAt) + Date.parse(nu) - Date.parse(oud)).toISOString() : null;
  }
  /* Dezelfde regel als opdrachtAnnuleer, vooraf: wat kost het loslaten van deze rit? */
  function losKosten(o) {
    const v = o.annulering || { gratisTotMin: 5, kostenDeel: 0 };
    const min = (klok() - Date.parse(o.geaccepteerdAt || o.gemaakt)) / 60000;
    return TOEGEWEZEN.includes(o.status) && min > v.gratisTotMin ? Math.round(o.prijs * (v.kostenDeel || 0)) : 0;
  }
  const bijOrder = (key, orderId) => alle().find(r => r.key === key && r.status === 'geboekt' &&
    r.onderdelen.some(d => d.soort === 'vlucht' && d.ref === orderId)) || null;

  /* Wat gebeurt er met het vervoer als de vlucht `v` wordt (null = vervalt)?
     Rekent alleen. `bijkomend` zijn de kosten van het loslaten van ritten. */
  function heelGevolg(key, orderId, v) {
    const r = bijOrder(key, orderId), regels = [];
    let bijkomend = 0;
    for (const d of r ? r.onderdelen : []) {
      if (!['taxi', 'kaartje', 'zelf'].includes(d.soort) || (d.soort === 'zelf' && !d.doe)) continue;
      const at = v ? nieuweTijd(r, d, v) : null;
      if (v && at === d.vertrekAt) continue;
      const rij = { soort: d.soort === 'taxi' ? 'rit' : 'vervoerbewijs', titel: d.titel + ' · ' + d.van + ' → ' + d.naar, van: d.vertrekAt, link: '/apps/ov.html' };
      if (d.soort === 'taxi') {
        const o = opdrachtMet(d.ref);
        if (!o || o.status === 'geannuleerd') continue;
        const kosten = losKosten(o);
        if (!VERZETBAAR.includes(o.status)) Object.assign(rij, { uitkomst: 'zelf', uitleg: 'Deze rit is al begonnen. RTG verandert hem niet meer.' });
        else if (v && !at) Object.assign(rij, { uitkomst: 'zelf', uitleg: 'Van de nieuwe vlucht kennen we de aankomsttijd niet. Plan deze rit zelf opnieuw.' });
        else { bijkomend += kosten; Object.assign(rij, { uitkomst: 'gaat-mee', naarAt: at, kosten,
          uitleg: at ? 'RTG vraagt de rit opnieuw aan voor de nieuwe tijd.' : 'RTG annuleert deze rit.' }); }
      } else if (d.soort === 'kaartje') Object.assign(rij, { uitkomst: 'zelf', uitleg: 'Uw kaartje blijft op de oude tijd staan. Vraag de vervoerder of het mee kan.' });
      else Object.assign(rij, { uitkomst: 'zelf', uitleg: 'Hier checkt u zelf in; reis op de nieuwe tijd.' });
      regels.push(rij);
    }
    return { regels, bijkomend };
  }

  /* Na het akkoord: elke rit naar zijn nieuwe tijd. Eerst de nieuwe rit, dan pas
     de oude los, zodat een weigering het lid nooit zonder rit achterlaat. Een
     herhaling doet niets dubbel: een rit die al goed staat wordt overgeslagen. */
  async function heelVolg(session, orderId, v) {
    const r = bijOrder(session.key, orderId), mislukt = [];
    let verzet = 0;
    for (const d of r ? r.onderdelen.filter(x => x.soort === 'taxi' && x.stand === 'klaar') : []) {
      const o = opdrachtMet(d.ref), at = v ? nieuweTijd(r, d, v) : null;
      if (!o || (v && at === d.vertrekAt)) continue;
      if (!VERZETBAAR.includes(o.status) || (v && !at)) { if (o.status !== 'geannuleerd') mislukt.push(d.titel); continue; }
      let nieuw = null;
      if (at) {
        nieuw = heelStap.ritMaak(session, r, d, { van: o.van, naar: o.naar }, at);
        if (nieuw.error) { mislukt.push(d.titel + ': ' + nieuw.error); continue; }
        await heelZetDeel(r.id, d.id, { ref: nieuw.ref, vertrekAt: at, bijVertrek: v.vertrekAt, bijAankomst: v.aankomstAt || null, anker: d.anker ? wissel(d, v) : null });
      } else await heelZetDeel(r.id, d.id, { stand: 'los' });
      const weg = opdrachtAnnuleer(o.ref, 'lid', at ? 'de vlucht is verplaatst' : 'de vlucht is geannuleerd');
      if (weg.error) mislukt.push('De oude rit staat nog open: ' + o.ref); else verzet++;
    }
    if (r && !v) await heelZet(r.id, x => { x.status = 'geannuleerd'; });
    return { verzet, mislukt };
  }

  /* ---- wat het lid ziet ---- */
  function deelBeeld(r, d, v, order) {
    const uit = { id: d.id, soort: d.soort, kant: d.kant || null, titel: d.titel, van: d.van || null, naar: d.naar || null, vertrekAt: d.vertrekAt || null, prijs: d.prijs ?? null };
    // De onderdeel-id is een plek in de reis, niet de boeking bij de eigenaar.
    const bron = (soort, bestaat) => d.ref ? { soort, id: d.ref, beschikbaar: !!bestaat } : null;
    if (d.soort === 'taxi') {
      const o = opdrachtMet(d.ref);
      uit.bron = bron('vervoersopdracht', o); uit.code = (o && o.vervoerder) || null;
      uit.stand = !o ? 'onbekend' : o.status === 'geannuleerd' ? 'geannuleerd' : ['aangevraagd', 'geprijsd', 'aangeboden'].includes(o.status) ? 'wacht op een chauffeur' : 'chauffeur bevestigd';
      uit.vast = uit.stand === 'chauffeur bevestigd';
      uit.wie = (o && o.vervoerder) || 'De chauffeur die de rit aanneemt';
      uit.betaling = 'U betaalt na de rit.';
      const a = (o && o.annulering) || { gratisTotMin: 5, kostenDeel: 0 };
      uit.terug = 'Annuleren is kosteloos tot ' + a.gratisTotMin + ' minuten nadat een chauffeur aanneemt' + (a.kostenDeel ? ', daarna ' + Math.round(a.kostenDeel * 100) + '% van de prijs.' : '.');
    } else if (d.soort === 'kaartje') {
      const k = kaartMet(d.ref); uit.stand = k ? 'kaartje ' + kaartStand(k).stand.replace(/-/g, ' ') : 'onbekend'; uit.vast = !!k;
      Object.assign(uit, { bron: bron('vervoerbewijs', k), code: (k && k.vervoerder) || null, betaald: k ? k.prijs : null,
        wie: (k && k.vervoerderNaam) || d.vervoerder, betaling: k ? 'Betaald uit uw RTG-wallet.' : 'Betaling onbekend: het kaartje is niet beschikbaar.', terug: 'De vervoerder beslist of u geld terugkrijgt.' });
    } else if (d.soort === 'zelf') { uit.stand = d.doe || 'zelf'; uit.vast = true; if (d.doe) uit.betaling = 'U betaalt onderweg.'; }
    else if (d.soort === 'vlucht') { uit.bron = bron('vluchtorder', order); uit.stand = !order ? 'onbekend' : order.status === 'actief' ? 'staat in RTG' : order.status; uit.vast = !!order && order.status === 'actief'; }
    else { uit.stand = 'staat in RTG'; uit.vast = true; }
    const at = v && d.kant ? nieuweTijd(r, d, v) : null;
    uit.past = !at || at === d.vertrekAt;
    return uit;
  }
  function heelBeeld(r, orders) {
    const d = r.onderdelen.find(x => x.soort === 'vlucht'), o = orders.find(x => x.id === d.ref);
    const v = o && o.vlucht && o.status === 'actief' ? lucht().vluchtTijden(o.vlucht.id) : null;
    const delen = r.onderdelen.map(x => deelBeeld(r, x, v, o)), actief = r.status === 'geboekt';
    return { id: r.id, status: r.status, orderId: d.ref || null, vlucht: o && o.vlucht ? { nummer: o.vlucht.nummer, bestemming: o.vlucht.bestemming } : null,
      titel: d.titel, aantal: r.aantal, totaal: r.totaal, onderdelen: delen,
      rond: actief && delen.every(x => x.vast), pastNiet: actief && delen.some(x => !x.past),
      uitleg: r.status === 'herstel' || r.status === 'bezig' ? 'Deze boeking is niet afgerond. Rond hem af, dan laten we los wat er al lag.'
        : delen.some(x => !x.vast) ? 'Nog niet alles is bevestigd. Een rit is pas zeker als een chauffeur hem aanneemt.' : '' };
  }
  async function heelMijn(session) {
    const orders = (await lucht().mijnOrders(session.key)).orders;
    return { ok: true, reizen: alle().filter(r => r.key === session.key && !['mislukt', 'geannuleerd'].includes(r.status)).slice(0, 10).map(r => heelBeeld(r, orders)) };
  }
  /* De knop "Vervoer bijwerken": de airline verschoof de vlucht, dus loopt het
     vervoer achter. Eerst zien, dan pas doen: `akkoord` draagt de kosten. */
  async function heelBijwerken(session, body = {}) {
    const r = alle().find(x => x.id === body.id && x.key === session.key && x.status === 'geboekt');
    if (!r) return { status: 404, error: 'Reis niet gevonden.' };
    const order = (await lucht().mijnOrders(session.key)).orders.find(o => o.id === r.onderdelen.find(d => d.soort === 'vlucht').ref);
    if (!order || order.status !== 'actief') return { status: 409, error: 'Kies eerst bij uw order een andere vlucht.' };
    const v = lucht().vluchtTijden(order.vlucht.id), g = heelGevolg(session.key, order.id, v);
    if (body.akkoord === undefined) return { ok: true, gevolgen: g };
    if (Number(body.akkoord) !== g.bijkomend) return { status: 409, error: 'De kosten zijn intussen veranderd. Er is niets gewijzigd; bekijk het opnieuw.' };
    return Object.assign({ ok: true }, await heelVolg(session, order.id, v));
  }
  return { heelGevolg, heelVolg, heelMijn, heelBijwerken };
};
