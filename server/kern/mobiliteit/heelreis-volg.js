/* DE HELE REIS (deelmodule): hoe het vervoer de vlucht volgt als die verandert,
   of als er iemand niet meegaat. Wat het lid ervan ziet, staat in ./heelreis-beeld.

   DE RIT VOLGT, HET KAARTJE NIET. Een taxirit die via deze reis is geboekt kan
   RTG zelf opnieuw inplannen, en dat gebeurt na het akkoord van het lid. Een
   vervoerbewijs is een afspraak met een vervoerder over een tijdvak: dat
   verzetten wij niet, en dan staat er dat het lid het zelf moet regelen.

   DE VERSCHUIVING IS HET VERSCHIL TUSSEN TWEE VLUCHTTIJDEN en geen nieuwe
   planning: de rit blijft dezelfde rit, met hetzelfde aantal minuten ervoor.

   WAT NIET MEER NODIG IS, hoort niet meer bij de reis: RTG annuleert de rit, en
   van een kaartje hoort het lid dat hij de vervoerder om geld terug kan vragen. */
'use strict';

const { PER_WAGEN } = require('./heelreis-plan');
const { besluit, VERZETBAAR, ONDERWEG, VOORBIJ } = require('./heelreis-besluit');
const TOEGEWEZEN = ['geaccepteerd', 'onderweg', 'aangekomen'];
const zin = (...delen) => delen.filter(Boolean).join(' ');

/* Waarom RTG een rit laat staan, en wat het lid dan zelf doet. */
const ritTekst = (o, b) => (ONDERWEG.includes(o.status) ? 'De chauffeur is al onderweg naar u. Past deze rit niet meer, annuleer hem dan zelf.'
  : ['ingestapt', 'rijdt'].includes(o.status) ? 'Deze rit is al begonnen. RTG verandert hem niet meer.'
    : !VERZETBAAR.includes(o.status) ? 'RTG kan deze rit nu niet verzetten. Kijk bij RTG Vervoer.'
      : zin(b.uitleg, 'Deze rit staat nog op de oude tijd. Annuleer hem als u hem niet meer nodig heeft.'));
const kaartTekst = b => (b.doe === 'schuif' ? 'Uw kaartje blijft op de oude tijd staan. Vraag de vervoerder of het mee kan.'
  : zin(b.uitleg, b.doe === 'weg' ? 'Dit kaartje heeft u niet meer nodig.' : '', 'Vraag de vervoerder of u geld terugkrijgt voor uw kaartje.'));

module.exports = (ctx) => {
  const { opdrachtMet, opdrachtAnnuleer, lucht, opslag, heelStap, heelMeeZet, klok } = ctx;
  const alle = () => opslag.lees('mobHeleReizen');
  /* Dezelfde regel als opdrachtAnnuleer, vooraf: wat kost het loslaten van deze rit? */
  function losKosten(o) {
    const v = o.annulering || { gratisTotMin: 5, kostenDeel: 0 };
    const min = (klok() - Date.parse(o.geaccepteerdAt || o.gemaakt)) / 60000;
    return TOEGEWEZEN.includes(o.status) && min > v.gratisTotMin ? Math.round(o.prijs * (v.kostenDeel || 0)) : 0;
  }
  const bijOrder = (key, orderId) => alle().find(r => r.key === key && r.status === 'geboekt' &&
    r.onderdelen.some(d => d.soort === 'vlucht' && d.ref === orderId)) || null;
  const mensen = order => ((order && order.reizigers) || []).filter(x => !x.weg).length;

  /* Per etappe de wagens en kaartjes die er nog zijn. Een rit die het lid zelf
     annuleerde telt niet mee, anders zegt RTG de laatste goede rit ook af. */
  function perEtappe(r) {
    const uit = {}, leeft = d => d.stand === 'klaar' && (d.soort === 'kaartje' || (d.soort === 'taxi' && !VOORBIJ.includes((opdrachtMet(d.ref) || { status: 'geannuleerd' }).status)));
    for (const d of r.onderdelen) if (leeft(d)) { const e = d.id.replace(/\d+$/, ''); (uit[e] = uit[e] || []).push(d); }
    return Object.values(uit);
  }
  /* Wat er met een onderdeel moet bij vlucht `v` en `n` reizigers. */
  function heelOordeel(r, v, n) {
    const veel = new Set(perEtappe(r).flatMap(x => x.slice(x[0].soort === 'taxi' ? Math.ceil(n / PER_WAGEN) : n)).map(d => d.id)), vlucht = {};
    const was = d => { const id = d.bijVlucht || r.vluchtId; if (!(id in vlucht)) vlucht[id] = lucht().vluchtTijden(id); return vlucht[id]; };
    return d => (v && veel.has(d.id) ? { doe: 'weg', uitleg: 'Er reizen minder mensen mee.' } : besluit(r, d, v, was(d), klok()));
  }

  /* Wat gebeurt er met het vervoer als de vlucht `v` wordt (null = vervalt), met
     `aantal` reizigers? Rekent alleen. `bijkomend` is wat het loslaten van ritten
     kost die RTG zelf annuleert. */
  function heelGevolg(key, orderId, v, aantal) {
    const r = bijOrder(key, orderId), regels = [];
    let bijkomend = 0;
    if (!r) return { regels, bijkomend };
    const oordeel = heelOordeel(r, v, aantal || r.aantal);
    for (const d of r.onderdelen) {
      if (!['taxi', 'kaartje', 'zelf'].includes(d.soort) || d.stand === 'los' || (d.soort === 'zelf' && !d.doe)) continue;
      const b = oordeel(d), o = d.soort === 'taxi' ? opdrachtMet(d.ref) : null;
      if (b.doe === 'blijft' || (d.soort === 'taxi' && (!o || VOORBIJ.includes(o.status))) || (d.soort === 'zelf' && b.doe === 'weg')) continue;
      const rij = { soort: d.soort === 'taxi' ? 'rit' : 'vervoerbewijs', titel: d.titel + ' · ' + d.van + ' → ' + d.naar, van: d.vertrekAt, link: '/apps/ov.html', uitkomst: 'zelf' };
      if (o) {
        const kosten = losKosten(o);
        if (VERZETBAAR.includes(o.status) && b.doe !== 'zelf') {
          bijkomend += kosten;
          Object.assign(rij, { uitkomst: 'gaat-mee', naarAt: b.at || null, kosten, uitleg: b.at ? 'RTG vraagt de rit opnieuw aan voor de nieuwe tijd.' : zin(b.uitleg, 'RTG annuleert deze rit.') });
        } else Object.assign(rij, { uitleg: ritTekst(o, b) }, ONDERWEG.includes(o.status) ? { kosten } : {});
      } else rij.uitleg = d.soort === 'kaartje' ? kaartTekst(b) : b.uitleg || 'Hier checkt u zelf in; reis op de nieuwe tijd.';
      regels.push(rij);
    }
    return { regels, bijkomend };
  }

  /* Na het akkoord: elke rit naar zijn nieuwe tijd. Eerst de nieuwe rit, dan pas
     de oude los, zodat een weigering het lid nooit zonder rit achterlaat. Een
     herhaling doet niets dubbel: een rit die al goed staat wordt overgeslagen.
     Kostte het loslaten geld, dan onthoudt het onderdeel die rit (`eerder`): anders
     verdwijnt dat bedrag uit "Alles samen" (./heelreis-beeld).
     De nieuwe rit, de oude en de reis liggen samen vast, met het antwoord; er
     staat hier dus geen `await`, en er komt niemand tussen. */
  async function heelVolg(session, orderId, v, aantal) {
    const r = bijOrder(session.key, orderId), mislukt = [];
    let verzet = 0;
    if (!r) return { verzet, mislukt };
    const n = aantal || r.aantal, oordeel = heelOordeel(r, v, n), etappes = perEtappe(r);
    const werk = r.onderdelen.filter(d => d.soort === 'zelf' ? d.stand !== 'los' : ['taxi', 'kaartje'].includes(d.soort) && d.stand === 'klaar').map(d => [d, oordeel(d)]);
    const zetDeel = (d, velden) => heelMeeZet(r.id, x => Object.assign(x.onderdelen.find(y => y.id === d.id), velden));
    for (const [d, b] of werk) {
      /* Past het al, dan hoort het voortaan bij deze vlucht. */
      if (b.doe === 'blijft') { if ((d.bijVlucht || r.vluchtId) !== v.id) zetDeel(d, b.zet); continue; }
      if (d.soort !== 'taxi') {
        /* Een wandeling of een lijn waar het lid zelf incheckt, gaat gewoon mee. */
        if (b.doe === 'weg') zetDeel(d, { stand: 'los' }); else if (b.zet && d.soort === 'zelf') zetDeel(d, b.zet);
        continue;
      }
      const o = opdrachtMet(d.ref);
      if (!o || VOORBIJ.includes(o.status)) continue;
      if (!VERZETBAAR.includes(o.status) || b.doe === 'zelf') { mislukt.push(d.titel + ': ' + ritTekst(o, b)); continue; }
      if (b.at) {
        const plek = etappes.find(x => x.includes(d)).indexOf(d), reizigers = Math.min(PER_WAGEN, n - plek * PER_WAGEN);
        const nieuw = heelStap.ritMaak(session, r, Object.assign({}, d, { reizigers }), { van: o.van, naar: o.naar }, b.at);
        if (nieuw.error) { mislukt.push(d.titel + ': ' + nieuw.error); continue; }
        zetDeel(d, Object.assign({ reizigers }, b.zet, nieuw.vast));
      }
      const weg = opdrachtAnnuleer(o.ref, 'lid', b.at ? 'de vlucht is verplaatst' : !v ? 'de vlucht is geannuleerd' : 'de rit is niet meer nodig');
      if (weg.error) { mislukt.push('De oude rit staat nog open: ' + o.ref); continue; }
      verzet++;
      if (b.at && weg.kosten) zetDeel(d, { eerder: [...(d.eerder || []), o.ref] });
      if (!b.at) zetDeel(d, { stand: 'los' });
    }
    if (!v) heelMeeZet(r.id, x => { x.status = 'geannuleerd'; });
    return { verzet, mislukt };
  }

  /* De knop "Vervoer bijwerken": de airline verschoof de vlucht, dus loopt het
     vervoer achter. Of het lid annuleerde zijn vlucht en zijn ritten staan er nog.
     Eerst zien, dan pas doen: `akkoord` draagt de kosten. Viel het antwoord weg en tikt
     hij nog eens, dan is het al gebeurd; dat leest hij, en niet dat zijn kosten veranderden. */
  const gedaan = () => ({ status: 409, error: 'Er valt niets meer bij te werken. Kijk bij Mijn reizen hoe uw vervoer nu staat.' });
  async function heelBijwerken(session, body = {}) {
    const r = alle().find(x => x.id === body.id && x.key === session.key && ['geboekt', 'geannuleerd'].includes(x.status));
    if (!r) return { status: 404, error: 'Reis niet gevonden.' };
    if (r.status === 'geannuleerd') return gedaan();
    const order = (await lucht().mijnOrders(session.key, true)).orders.find(o => o.id === r.onderdelen.find(d => d.soort === 'vlucht').ref);
    if (!order) return { status: 404, error: 'De order van deze reis is niet meer te vinden.' };
    if (!['actief', 'geannuleerd'].includes(order.status)) return { status: 409, error: 'Kies eerst bij uw order een andere vlucht.' };
    const v = order.status === 'actief' ? lucht().vluchtTijden(order.vlucht.id) : null, n = mensen(order), g = heelGevolg(session.key, order.id, v, n);
    if (body.akkoord === undefined) return { ok: true, gevolgen: g };
    if (Number(body.akkoord) !== g.bijkomend) return g.regels.some(x => x.uitkomst === 'gaat-mee') ? { status: 409, error: 'De kosten zijn intussen veranderd. Er is niets gewijzigd; bekijk het opnieuw.' } : gedaan();
    return Object.assign({ ok: true }, await heelVolg(session, order.id, v, n));
  }
  return { heelGevolg, heelVolg, heelBijwerken, heelOordeel, heelMensen: mensen };
};
