/* DE HELE REIS (deelmodule): per soort onderdeel hoe het wordt vastgelegd en
   hoe het weer wordt losgelaten. Elke stap is te HERHALEN zonder dat er iets
   dubbel ontstaat: de vlucht en het kaartje dragen hun eigen herhaalsleutel, de
   rit draagt een merk (`heelReis`) dat in dezelfde tik als de rit wordt gezet.
   Zo weet een onderbroken boeking na een herstart wat er al was. */
'use strict';

const { maakSleutel } = require('../../db/economische-identiteit');
// Pay gebruikt epochmilliseconden; een ontvangen ISO-tijd blijft ook exact behouden.
const boekingstijdGeldig = at => typeof at === 'number'
  ? Number.isSafeInteger(at) && at >= 0 && Number.isFinite(new Date(at).getTime())
  : typeof at === 'string' && Number.isFinite(Date.parse(at)) && new Date(at).toISOString() === at;

module.exports = (ctx) => {
  const { opdrachtMaak, opdrachtMet, opdrachtAnnuleer, kaartKoop, kaartMet, codenaamVan, lucht, opslag, pay, save } = ctx;
  const idemVan = (r, d) => 'hr:' + r.id + ':' + d.id;
  const ritMetMerk = merk => opslag.bak('mobOpdrachten').find(o => o.heelReis === merk) || null;
  const bronOntbreekt = () => ({ status: 503, error: 'Het geboekte reisonderdeel is niet teruggevonden. Probeer het herstel later opnieuw.' });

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
      const uit = await lucht().orderMaak(session, codenaamVan(session.key), { id: r.vluchtId, aantal: r.aantal, prijs: d.perStuk, idem: idemVan(r, d) });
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
      if (!o) return bronOntbreekt();
      return o.status === 'geannuleerd' ? { ok: true } : opdrachtAnnuleer(d.ref, 'systeem', 'de hele reis ging niet door');
    },
    /* Geld terug voor een kaartje dat seconden eerder in DEZELFDE boeking werd
       gekocht. De sleutel hangt aan het kaartje: een herhaling boekt niets. */
    async kaartje(session, r, d) {
      const k = kaartMet(d.ref);
      if (!k) return bronOntbreekt();
      if (k.terugbetaald && k.terugbetaald.volledig) return { ok: true };
      const beweging = { van: 'partner:' + k.vervoerder, naar: 'lid:' + k.codenaam, centen: k.prijs, soort: 'ovteruggave',
        oms: 'Teruggave · de hele reis ging niet door', ref: 'heelreis/' + k.id,
        economischeSleutel: maakSleutel('pay-handeling', ['ovteruggave', 'heelreis', k.id]) };
      const onbevestigd = () => ({ status: 503, error: 'De terugbetaling is niet bevestigd; rond dezelfde reis opnieuw af.' });
      let b;
      try { b = await pay.boekAsync(beweging); } catch (_) { return onbevestigd(); }
      if (b?.error && b.ok !== true && !b.boeking) return b;
      const bewijs = b?.boeking;
      if (!b || b.ok !== true || b.error || !bewijs || typeof bewijs.id !== 'string' || !bewijs.id.trim() ||
          !boekingstijdGeldig(bewijs.at) ||
          !['van', 'naar', 'centen', 'soort', 'ref'].every(veld => bewijs[veld] === beweging[veld])) return onbevestigd();
      // Na een verloren ontvangst geeft dezelfde economische sleutel dezelfde
      // boeking terug. Alleen dat bewijs mag de reis als terugbetaald afsluiten.
      if (kaartMet(d.ref) !== k || beweging.ref !== 'heelreis/' + k.id || beweging.centen !== k.prijs ||
          beweging.van !== 'partner:' + k.vervoerder || beweging.naar !== 'lid:' + k.codenaam) return onbevestigd();
      k.terugbetaald = { at: bewijs.at, centen: beweging.centen, laatste: beweging.centen,
        storing: null, soort: 'heelreis', volledig: true, boekingRef: bewijs.id };
      save();
      return { ok: true };
    }
  };
  /* Na een uitval: bestaat de rit van dit onderdeel al? Zonder punten maken we
     er geen; bestaat hij niet, dan valt er ook niets los te laten. */
  function zoekRit(r, d) {
    const o = ritMetMerk(r.id + ':' + d.id + ':' + d.vertrekAt);
    return o ? { ok: true, ref: o.ref } : d.ref ? bronOntbreekt() : { ok: true, afwezig: true };
  }
  return { heelStap: { ritMaak, zoekRit, legVast: (s, r, d, p) => LEG_VAST[d.soort](s, r, d, p), laatLos: (s, r, d) => LAAT_LOS[d.soort](s, r, d) } };
};
