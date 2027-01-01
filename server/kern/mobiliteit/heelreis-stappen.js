/* DE HELE REIS (deelmodule): per soort onderdeel hoe het wordt vastgelegd, hoe
   het weer wordt losgelaten, en hoe je na een uitval vraagt of het er is. Elke
   stap is te HERHALEN zonder dat er iets dubbel ontstaat: de vlucht en het
   kaartje dragen hun eigen herhaalsleutel, de rit draagt een merk (`heelReis`)
   dat in dezelfde tik als de rit wordt gezet. */
'use strict';

const { maakSleutel } = require('../../db/economische-identiteit');
const { bevestigdeBoeking } = require('./betaalbewijs');
const geduldig = require('./geduld');

module.exports = (ctx) => {
  const { opdrachtMaak, opdrachtMet, opdrachtAnnuleer, kaartKoop, kaartStaak, kaartGestaakt, kaartTerug, kaartTerugClaim, kaartMet, codenaamVan, lucht, opslag, pay, save } = ctx;
  const idemVan = (r, d) => 'hr:' + r.id + ':' + d.id;
  const order = geduldig((session, r, d, meer) => lucht().orderMaak(session, codenaamVan(session.key),
    Object.assign({ id: r.vluchtId, aantal: r.aantal, prijs: d.perStuk, kenmerk: d.kenmerk, bron: d.bron, idem: idemVan(r, d) }, meer)));
  /* Wat er vastligt: waar het staat, en wat het daar kost. Het bedrag uit het plan
     maakt plaats voor dat van de rit of het kaartje zelf. */
  const vast = (soort, ref, prijs) => ({ ok: true, vast: Object.assign({ ref, bron: soort + ':' + ref }, prijs == null ? {} : { prijs }) });
  /* Een rit die al los is, telt niet: wie terugkeert naar een eerdere vlucht
     krijgt een nieuwe rit en niet de geannuleerde. */
  const ritMetMerk = merk => opslag.lees('mobOpdrachten').find(o => o.heelReis === merk && o.status !== 'geannuleerd') || null;

  function ritMaak(session, r, d, punten, vertrekAt) {
    const merk = r.id + ':' + d.id + ':' + vertrekAt, al = ritMetMerk(merk);
    if (al) return vast('rit', al.ref, al.prijs);
    const uit = opdrachtMaak({ soort: 'lid', key: session.key, session, groep: session.tier, ritGevraagd: true }, {
      ritsoort: 'gepland', categorie: 'taxi', vertrek: vertrekAt, reizigers: d.reizigers,
      van: { lat: punten.van.lat, lng: punten.van.lng, label: punten.van.label || punten.van.naam },
      naar: { lat: punten.naar.lat, lng: punten.naar.lng, label: punten.naar.label || punten.naar.naam } });
    if (uit.error) return uit;
    opdrachtMet(uit.opdracht.ref).heelReis = merk;
    save();
    return vast('rit', uit.opdracht.ref, uit.opdracht.prijs);
  }

  const LEG_VAST = {
    async vlucht(session, r, d) {
      const uit = await order(session, r, d);
      return uit.error ? uit : vast('vluchtorder', uit.order.id);
    },
    async taxi(session, r, d, punten) { return ritMaak(session, r, d, punten, d.vertrekAt); },
    async kaartje(session, r, d) {
      const koop = () => kaartKoop(session, { vervoerder: d.vervoerder, lijnId: d.lijnId, van: d.halteVan, naar: d.halteNaar,
        product: 'enkel', idem: idemVan(r, d) }, { vanaf: d.vertrekAt, prijs: d.prijs, stil: true });
      let uit = await koop();
      /* "Nog niet bevestigd" is geen nee. Ging de opslag dicht tijdens het betalen (./geduld),
         dan maakt dezelfde aankoop het af: die kijkt eerst wat er al betaald is. */
      for (let nog = 2; nog && uit.status === 503; nog--) uit = await koop();
      return uit.error ? uit : vast('kaartje', uit.kaartje.id, uit.kaartje.prijs);
    }
  };

  const onbevestigd = () => ({ status: 503, error: 'De terugbetaling is niet bevestigd; rond dezelfde reis opnieuw af.' });
  const LAAT_LOS = {
    vlucht: geduldig(async (session, r, d) => {
      const w = { soort: 'annuleer', idem: 'terug:' + idemVan(r, d) };
      const v = await lucht().orderVoorstel(session, d.ref, w);
      /* Is de order er niet of al geannuleerd, dan is hij los. Kan annuleren hier niet
         meer (ingecheckt, of vertrokken), dan blijft de vlucht staan, met de reden. */
      if (v.error) return v.status === 404 || /^Deze order is geannuleerd/.test(v.error) ? { ok: true } : v.status === 409 ? { ok: true, blijft: v.error } : v;
      return lucht().orderWijzig(session, d.ref, Object.assign(w, { versie: v.voorstel.versie, verschil: v.voorstel.verschil, kenmerk: v.voorstel.kenmerk,
        bijkomend: v.voorstel.gevolgen.bijkomend }));
    }),
    /* EEN RIT DIE ER NIET IS, IS ER NOOIT GEKOMEN. Op PostgreSQL ligt een rit pas vast
       samen met `geboekt` (./heelreis, rondAf). Viel de server ervoor om, dan bestaat hij
       nergens: er komt geen chauffeur en er is niets betaald. */
    async taxi(session, r, d) {
      const o = opdrachtMet(d.ref);
      return !o || o.status === 'geannuleerd' ? { ok: true } : opdrachtAnnuleer(d.ref, 'systeem', 'de hele reis ging niet door');
    },
    /* Geld terug voor een kaartje uit een boeking die niet doorging. Na een uitval kan er
       betaald zijn zonder dat het kaartje er is; dan is de aankoop gestaakt (ZOEK, hieronder)
       en telt wat de REIS weet: wie betaalde, aan wie en hoeveel. Wat hij na een storing al
       terugkreeg gaat eraf. De sleutel hangt aan de aankoop, dus een herhaling boekt niets,
       en alleen de boeking zelf is bewijs dat het geld terug is.
       Is er geen kaartje en geen gestaakte aankoop, dan klopt er iets niet: dan blijft het
       openstaan. Spreken het kaartje en de reis elkaar tegen, dan ook. */
    async kaartje(session, r, d) {
      const dicht = kaartGestaakt(d.ref), k = dicht ? null : kaartMet(d.ref), al = (k && k.terugbetaald) || {};
      if (!k && !dicht) return { status: 503, error: 'Het geboekte reisonderdeel is niet teruggevonden. Probeer het herstel later opnieuw.' };
      if (al.volledig) return { ok: true };
      const klopt = x => x.vervoerder === d.vervoerder && x.codenaam === r.codenaam && x.prijs === d.prijs;
      if (k && !klopt(k)) return { status: 409, error: 'Het kaartje hoort niet meer bij deze reis.' };
      let centen = d.prijs;
      if (k) {
        let claim; try { claim = await kaartTerugClaim(d.ref, klopt, d.prijs); } catch (_) { return onbevestigd(); }
        if (!claim) return onbevestigd();
        centen = claim.centen;
      }
      const beweging = { van: 'partner:' + d.vervoerder, naar: 'lid:' + r.codenaam, centen, soort: 'ovteruggave',
        oms: 'Teruggave · de hele reis ging niet door', ref: 'heelreis/' + d.ref,
        economischeSleutel: maakSleutel('pay-handeling', ['ovteruggave', 'heelreis', d.ref]) };
      let b;
      try { b = await pay.boekAsync(beweging); } catch (_) { return onbevestigd(); }
      if (b?.error && b.ok !== true && !b.boeking) return b;
      const bewijs = bevestigdeBoeking(b, beweging);
      if (!bewijs) return onbevestigd();
      const terug = { at: bewijs.at, centen: d.prijs, laatste: beweging.centen, storing: null, soort: 'heelreis', volledig: true, boekingRef: bewijs.id };
      return !k || await kaartTerug(d.ref, klopt, terug) ? { ok: true } : onbevestigd();
    }
  };

  /* NA EEN UITVAL: IS HET ER? Vragen, en niets maken: opruimen mag geen order,
     geen rit en geen aankoop opleveren. `niets` betekent bewezen afwezig; elke
     andere uitkomst betekent dat we het niet weten, en dan blijft het openstaan.
     Een kaartaankoop gaat eerst dicht: anders kan er na "niet betaald" nog een
     kaartje uit komen (./kaartherstel). */
  const NIETS = { niets: true };
  const ZOEK = {
    async vlucht(session, r, d) {
      const uit = await order(session, r, d, { zoek: true });
      return uit.ok ? vast('vluchtorder', uit.order.id) : uit.status === 404 ? NIETS : uit;
    },
    async taxi(session, r, d) {
      const o = ritMetMerk(r.id + ':' + d.id + ':' + d.vertrekAt);
      return o ? vast('rit', o.ref, o.prijs) : NIETS;
    },
    async kaartje(session, r, d) {
      const b = await kaartStaak({ codenaam: r.codenaam, vervoerder: d.vervoerder, centen: d.prijs, idem: idemVan(r, d) });
      return b.ok ? vast('kaartje', b.id, b.prijs) : b.onbekend ? NIETS : b;
    }
  };
  return { heelStap: { ritMaak, zoek: (s, r, d) => ZOEK[d.soort](s, r, d), legVast: (s, r, d, p) => LEG_VAST[d.soort](s, r, d, p), laatLos: (s, r, d) => LAAT_LOS[d.soort](s, r, d) } };
};
