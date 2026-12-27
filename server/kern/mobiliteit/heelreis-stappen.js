/* DE HELE REIS (deelmodule): per soort onderdeel hoe het wordt vastgelegd, hoe
   het weer wordt losgelaten, en hoe je na een uitval vraagt of het er is. Elke
   stap is te HERHALEN zonder dat er iets dubbel ontstaat: de vlucht en het
   kaartje dragen hun eigen herhaalsleutel, de rit draagt een merk (`heelReis`)
   dat in dezelfde tik als de rit wordt gezet. */
'use strict';

const { maakSleutel } = require('../../db/economische-identiteit');

module.exports = (ctx) => {
  const { opdrachtMaak, opdrachtMet, opdrachtAnnuleer, kaartKoop, kaartBetaald, kaartMet, codenaamVan, lucht, opslag, pay, save, nu } = ctx;
  const idemVan = (r, d) => 'hr:' + r.id + ':' + d.id;
  const order = (session, r, d, meer) => lucht().orderMaak(session, codenaamVan(session.key),
    Object.assign({ id: r.vluchtId, aantal: r.aantal, prijs: d.perStuk, kenmerk: d.kenmerk, bron: d.bron, idem: idemVan(r, d) }, meer));
  /* Wat er vastligt: waar het staat, en wat het daar kost. Het bedrag uit het plan
     maakt plaats voor dat van de rit of het kaartje zelf. */
  const vast = (soort, ref, prijs) => ({ ok: true, vast: Object.assign({ ref, bron: soort + ':' + ref }, prijs == null ? {} : { prijs }) });
  /* Een rit die al los is, telt niet: wie terugkeert naar een eerdere vlucht
     krijgt een nieuwe rit en niet de geannuleerde. */
  const ritMetMerk = merk => opslag.bak('mobOpdrachten').find(o => o.heelReis === merk && o.status !== 'geannuleerd') || null;

  function ritMaak(session, r, d, punten, vertrekAt) {
    const merk = r.id + ':' + d.id + ':' + vertrekAt, al = ritMetMerk(merk);
    if (al) return vast('rit', al.ref, al.prijs);
    const uit = opdrachtMaak({ soort: 'lid', key: session.key, session, groep: session.tier }, {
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
      const uit = await kaartKoop(session, { vervoerder: d.vervoerder, lijnId: d.lijnId, van: d.halteVan, naar: d.halteNaar,
        product: 'enkel', idem: idemVan(r, d) }, { vanaf: d.vertrekAt, prijs: d.prijs });
      return uit.error ? uit : vast('kaartje', uit.kaartje.id, uit.kaartje.prijs);
    }
  };

  const LAAT_LOS = {
    async vlucht(session, r, d) {
      const w = { soort: 'annuleer', idem: 'terug:' + idemVan(r, d) };
      const v = await lucht().orderVoorstel(session, d.ref, w);
      /* Is de order er niet of al geannuleerd, dan is hij los. Kan annuleren hier niet
         meer (ingecheckt, of vertrokken), dan blijft de vlucht staan, met de reden. */
      if (v.error) return v.status === 404 || /^Deze order is geannuleerd/.test(v.error) ? { ok: true } : v.status === 409 ? { ok: true, blijft: v.error } : v;
      return lucht().orderWijzig(session, d.ref, Object.assign(w, { versie: v.voorstel.versie, verschil: v.voorstel.verschil, kenmerk: v.voorstel.kenmerk,
        bijkomend: v.voorstel.gevolgen.bijkomend }));
    },
    async taxi(session, r, d) {
      const o = opdrachtMet(d.ref);
      return !o || o.status === 'geannuleerd' ? { ok: true } : opdrachtAnnuleer(d.ref, 'systeem', 'de hele reis ging niet door');
    },
    /* Geld terug voor een kaartje uit een boeking die niet doorging. HET GELD
       LIGT EERDER VAST DAN HET KAARTJE (./heelreis, rondAf): na een uitval kan er
       betaald zijn zonder dat het kaartje er is. Daarom telt wat de REIS weet: wie
       betaalde, aan wie en hoeveel, min wat hij na een storing al terugkreeg. De
       sleutel hangt aan de aankoop, dus een herhaling boekt niets. */
    async kaartje(session, r, d) {
      const k = kaartMet(d.ref), al = (k && k.terugbetaald) || { centen: 0 };
      if (al.volledig) return { ok: true };
      const centen = d.prijs - al.centen;
      const b = await pay.boekAsync({ van: 'partner:' + d.vervoerder, naar: 'lid:' + r.codenaam, centen, soort: 'ovteruggave',
        oms: 'Teruggave · de hele reis ging niet door', ref: 'heelreis/' + d.ref,
        economischeSleutel: maakSleutel('pay-handeling', ['ovteruggave', 'heelreis', d.ref]) });
      if (b.error) return b;
      if (k) { k.terugbetaald = { at: nu(), centen: d.prijs, laatste: centen, storing: null, soort: 'heelreis', volledig: true }; save(); }
      return { ok: true };
    }
  };

  /* NA EEN UITVAL: IS HET ER? Vragen, en niets maken: opruimen mag geen order,
     geen rit en geen aankoop opleveren. `niets` betekent bewezen afwezig; elke
     andere fout betekent dat we het niet weten, en dan blijft het openstaan. */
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
      const b = await kaartBetaald({ codenaam: r.codenaam, vervoerder: d.vervoerder, centen: d.prijs, idem: idemVan(r, d) });
      return b.ok ? vast('kaartje', b.id, d.prijs) : b.onbekend ? NIETS : b;
    }
  };
  return { heelStap: { ritMaak, zoek: (s, r, d) => ZOEK[d.soort](s, r, d), legVast: (s, r, d, p) => LEG_VAST[d.soort](s, r, d, p), laatLos: (s, r, d) => LAAT_LOS[d.soort](s, r, d) } };
};
