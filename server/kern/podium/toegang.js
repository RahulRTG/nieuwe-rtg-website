/* RTG Podium, deelbestand "toegang": DE TWEE MANIEREN OM BINNEN TE KOMEN die
   niet aan de deur van de zone hangen maar aan het KANAAL zelf.

   Een KAARTJE (zone 'evenement') is een eenmalige betaling die deze kijker voor
   een periode binnenlaat, en verder niets: geen abonnement dat doorloopt, geen
   incasso. Het loopt langs precies dezelfde RTG Pay-route als een cadeau.

   Een UITNODIGING (zone 'besloten') is een handeling van de maker, op codenaam.
   Er gaat geen geld mee, en de lijst komt niet naar buiten: wie niet is
   uitgenodigd, ziet het kanaal niet eens bestaan (kern/podium/kanaal.js
   filtert de lijst op poort.magKanaal).

   Krijgt de gedeelde ctx van kern/podium/index.js. */
const { geldigTot } = require('./evenement');
const { van, voorKoop } = require('./zelfannuleren');
module.exports = (ctx) => {
  const { save, notify, kanaalMet, metIdem, codenaamVan, pay, zones, poort } = ctx;

  /* ---- het kaartje ----
     Een kaartje is een EENMALIGE betaling die deze kijker voor een periode
     binnenlaat, en verder niets: geen abonnement dat doorloopt, geen incasso.
     Het loopt langs precies dezelfde RTG Pay-route als een cadeau, met dezelfde
     idempotentie -- een dubbeltik koopt geen tweede kaartje. */
  async function kaartje(key, kid, idem, gezien) {
    const k = kanaalMet(kid); if (!k || k.status !== 'goedgekeurd') return { status: 404, error: 'Kanaal niet gevonden.' };
    if (k.key === key) return { status: 400, error: 'Dit is uw eigen kanaal.' };
    if (!poort.geldMag(k, 'kaartje')) return { status: 409, error: 'In deze zone worden geen kaartjes verkocht.' };
    const zone = zones.ZONES[zones.zoneVan(k)];
    const basis = poort.magZone(key, zones.zoneVan(k));
    if (!basis.ok) return { status: 403, error: basis.reden };
    if ((k.geblokkeerd || []).includes(key) || poort.blokkade(key, k.key)) return { status: 403, error: 'Dit kanaal is niet beschikbaar.' };
    const ev = ctx.evenement.lopend(k);
    if (ev && ev.uitgezonden && !k.live) return { status: 409, error: 'Dit evenement is al uitgezonden.' };
    if (!ev && k.evenement) return { status: 409, error: 'Er staat nu geen evenement gepland.' };
    /* De koper zag voor het kopen of hij zelf mag annuleren. Is dat intussen anders, dan
       ziet hij het eerst opnieuw. */
    if (ev && gezien !== undefined && (gezien == null ? null : Number(gezien)) !== van(ev)) return { status: 409, error: 'De maker heeft net gewijzigd of u zelf kunt annuleren. ' + voorKoop(ev) };
    const centen = Math.round(Number(k.kaartCenten) || 0);
    if (!(centen > 0)) return { status: 409, error: 'Voor dit evenement staat nog geen kaartprijs.' };
    /* De volgorde is gedrag: EERST de idempotentie, DAARNA de vraag of u al een
       kaartje heeft. Andersom krijgt een dubbeltik (dezelfde idem, want de
       verbinding haperde) een fout terug in plaats van hetzelfde antwoord --
       terwijl er niets tweede is gebeurd. Wie later met een NIEUWE idem
       nogmaals koopt terwijl zijn kaartje nog loopt, wordt hieronder wel
       geweigerd; dat is een tweede aankoop en geen herhaling. */
    return metIdem(k, idem ? 'k:' + key + ':' + idem : null, async () => {
      const naloop = ctx.evenement.naloop, sleutel = 'podiumkaart:' + (idem || ctx.id() + ctx.id());
      await naloop.vraagNa({ kanaalId: kid, koper: key });   // betaalde hij eerder en viel het antwoord weg?
      const klaar = ({ v, weg }, saldo) => (weg ? { status: 409, error: (v.laat || 'Dit evenement gaat niet door.') + ' Uw geld gaat terug; zie Mijn kaartjes.' }
        : { status: 200, ok: true, tot: v.tot, zone: zone.naam, saldo });
      const al = naloop.eerder(k, { sleutel, koper: key }); if (al) return klaar(al);
      if (ctx.evenement.heeftKaartje(k, key, ev)) return { status: 409, error: 'U heeft al een kaartje.' };
      /* Geldig tot anderhalve dag na de BEGINTIJD: een kaartje dat dagen vooraf is
         gekocht, liep anders af voordat het begon. Zonder datum telt het vanaf nu. */
      const poging = { sleutel, koper: key, van: codenaamVan(key), aan: codenaamVan(k.key), centen, bron: 'kaartprijs:' + kid, at: ctx.nu(), tot: geldigTot(k),
        ev: ev ? { id: ev.id, titel: ev.titel, start: ev.start, terugUur: van(ev) } : null };
      naloop.begin(kid, poging);
      let r;
      try {
        r = await pay.stuur({ van: poging.van, aanCodenaam: poging.aan, centen,
          oms: 'Podium · kaartje ' + k.naam, idem: sleutel, soort: 'podium' });
      } catch (e) { r = { status: 503 }; }
      const p = naloop.lopend(k, poging);
      if (!r.ok && !naloop.bewijs(p)) {
        if (!r.error || r.status >= 500) return { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; u betaalt nooit dubbel. Bij Mijn kaartjes ziet u de stand.' };
        naloop.einde(kid, poging);
        return { status: r.status || 400, error: r.error };
      }
      return klaar(await naloop.boek(k, p), r.saldo);
    });
  }

  /* ---- de uitnodiging (zone 'besloten') ----
     Alleen de maker nodigt uit, op codenaam. Er gaat geen geld mee en er komt
     geen lijst naar buiten: wie niet is uitgenodigd, ziet het kanaal niet
     bestaan (kern/podium/kanaal.js filtert de lijst). */
  async function nodig(key, kid, codenaam, aan) {
    const k = kanaalMet(kid); if (!k || k.key !== key) return { status: 403, error: 'Alleen de maker beheert het kanaal.' };
    if (zones.zoneVan(k) !== 'besloten') return { status: 409, error: 'Uitnodigen hoort bij een besloten kanaal.' };
    /* De gids is ASYNC en geeft een RIJ terug, geen sleutel -- wie dat vergeet,
       zet een Promise in de genodigdenlijst en nodigt daarmee niemand uit,
       zonder dat er iets klaagt. Dezelfde val als in kern/mediaos/hub.js. */
    const rij = ctx.keyVanCodenaam ? await ctx.keyVanCodenaam(String(codenaam || '')) : null;
    const doel = rij && rij.key ? rij.key : null;
    if (!doel || poort.blokkade(key, doel)) return { status: 404, error: 'Deze codenaam kent RTG niet.' };
    if (doel === key) return { status: 400, error: 'Uzelf uitnodigen hoeft niet.' };
    const was = (k.genodigd || []).includes(doel);
    if (aan !== false && !was && (k.geblokkeerd || []).includes(doel)) return { status: 409, error: 'Dit lid staat op uw blokkeerlijst.' };
    k.genodigd = (k.genodigd || []).filter(x => x !== doel);
    if (aan !== false) k.genodigd.push(doel);
    save();
    // een keer bericht, bij een nieuwe uitnodiging; intrekken is stil
    if (aan !== false && !was) notify(doel, { title: 'RTG Podium', scope: 'podium', link: '/apps/podium.html?zone=besloten',
      body: codenaamVan(key) + ' nodigt u uit voor het besloten kanaal "' + k.naam + '".' });
    return { status: 200, ok: true, genodigd: k.genodigd.length, kanaal: ctx.eigenBeeld(k) };
  }
  /* De genodigde slaat het af: zijn plek vervalt en het kanaal is voor hem weer weg. */
  function afslaan(key, kid) {
    const k = kanaalMet(kid);
    if (!k || !(k.genodigd || []).includes(key)) return { status: 404, error: 'U heeft hier geen uitnodiging.' };
    k.genodigd = k.genodigd.filter(x => x !== key);
    delete (k.kijkers || {})[key];
    save();
    notify(k.key, { title: 'RTG Podium', scope: 'podium', link: '/apps/podium.html?zone=besloten',
      body: codenaamVan(key) + ' komt niet naar uw besloten kanaal "' + k.naam + '".' });
    return { status: 200, ok: true };
  }

  return { kaartje, nodig, afslaan };
};
