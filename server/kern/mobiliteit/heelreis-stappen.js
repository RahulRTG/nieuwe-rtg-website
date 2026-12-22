/* DE HELE REIS (deelmodule): per soort onderdeel hoe het wordt vastgelegd en
   hoe het weer wordt losgelaten. Elke stap is te HERHALEN zonder dat er iets
   dubbel ontstaat: de vlucht en het kaartje dragen hun eigen herhaalsleutel, de
   rit draagt een merk (`heelReis`) dat in dezelfde tik als de rit wordt gezet.
   Zo weet een onderbroken boeking na een herstart wat er al was. */
'use strict';

const { maakSleutel } = require('../../db/economische-identiteit');

module.exports = (ctx) => {
  const { opdrachtMaak, opdrachtMet, opdrachtAnnuleer, kaartKoop, kaartMet, codenaamVan, lucht, opslag, pay, save, nu } = ctx;
  const idemVan = (r, d) => 'hr:' + r.id + ':' + d.id;
  const ritMetMerk = merk => opslag.bak('mobOpdrachten').find(o => o.heelReis === merk) || null;

  function ritMaak(session, r, d, punten, vertrekAt) {
    const merk = r.id + ':' + d.id + ':' + vertrekAt, al = ritMetMerk(merk);
    if (al) return { ok: true, ref: al.ref, prijs: al.prijs };
    const uit = opdrachtMaak({ soort: 'lid', key: session.key, session, groep: session.tier }, {
      ritsoort: 'gepland', categorie: 'taxi', vertrek: vertrekAt, reizigers: d.reizigers,
      van: { lat: punten.van.lat, lng: punten.van.lng, label: punten.van.label || punten.van.naam },
      naar: { lat: punten.naar.lat, lng: punten.naar.lng, label: punten.naar.label || punten.naar.naam } });
    if (uit.error) return uit;
    opdrachtMet(uit.opdracht.ref).heelReis = merk;
    save();
    return { ok: true, ref: uit.opdracht.ref, prijs: uit.opdracht.prijs };
  }

  const LEG_VAST = {
    async vlucht(session, r, d) {
      const uit = await lucht().orderMaak(session, codenaamVan(session.key), { id: r.vluchtId, aantal: r.aantal, prijs: d.perStuk, bron: 'heelreis:' + r.id, idem: idemVan(r, d) });   // de order onthoudt bij welke hele reis hij hoort
      return uit.error ? uit : { ok: true, ref: uit.order.id };
    },
    async taxi(session, r, d, punten) { return ritMaak(session, r, d, punten, d.vertrekAt); },
    async kaartje(session, r, d) {
      const uit = await kaartKoop(session, { vervoerder: d.vervoerder, lijnId: d.lijnId, van: d.halteVan, naar: d.halteNaar,
        product: 'enkel', idem: idemVan(r, d) }, { vanaf: d.vertrekAt });
      return uit.error ? uit : { ok: true, ref: uit.kaartje.id };
    }
  };

  const LAAT_LOS = {
    async vlucht(session, r, d) {
      const w = { soort: 'annuleer', idem: 'terug:' + idemVan(r, d) };
      const v = await lucht().orderVoorstel(session, d.ref, w);
      if (v.error) return /geannuleerd/.test(v.error) ? { ok: true } : v;
      return lucht().orderWijzig(session, d.ref, Object.assign(w, { versie: v.voorstel.versie, verschil: v.voorstel.verschil,
        bijkomend: v.voorstel.gevolgen.bijkomend }));
    },
    async taxi(session, r, d) {
      const o = opdrachtMet(d.ref);
      return !o || o.status === 'geannuleerd' ? { ok: true } : opdrachtAnnuleer(d.ref, 'systeem', 'de hele reis ging niet door');
    },
    /* Geld terug voor een kaartje dat seconden eerder in DEZELFDE boeking werd
       gekocht. De sleutel hangt aan het kaartje: een herhaling boekt niets. */
    async kaartje(session, r, d) {
      const k = kaartMet(d.ref);
      if (!k || (k.terugbetaald && k.terugbetaald.volledig)) return { ok: true };
      const b = await pay.boekAsync({ van: 'partner:' + k.vervoerder, naar: 'lid:' + k.codenaam, centen: k.prijs, soort: 'ovteruggave',
        oms: 'Teruggave · de hele reis ging niet door', ref: 'heelreis/' + k.id,
        economischeSleutel: maakSleutel('pay-handeling', ['ovteruggave', 'heelreis', k.id]) });
      if (b.error) return b;
      k.terugbetaald = { at: nu(), centen: k.prijs, laatste: k.prijs, storing: null, soort: 'heelreis', volledig: true };
      save();
      return { ok: true };
    }
  };
  /* Na een uitval: bestaat de rit van dit onderdeel al? Zonder punten maken we
     er geen; bestaat hij niet, dan valt er ook niets los te laten. */
  function zoekRit(r, d) {
    const o = ritMetMerk(r.id + ':' + d.id + ':' + d.vertrekAt);
    return o ? { ok: true, ref: o.ref } : { error: 'geen rit' };
  }
  return { heelStap: { ritMaak, zoekRit, legVast: (s, r, d, p) => LEG_VAST[d.soort](s, r, d, p), laatLos: (s, r, d) => LAAT_LOS[d.soort](s, r, d) } };
};
