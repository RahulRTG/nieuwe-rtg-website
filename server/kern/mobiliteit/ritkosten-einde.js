/* Mobility OS (deelmodule): HET EINDE VAN DE KOSTEN VAN EEN RIT, en de instelling van de
   vervoerder. Hij laat ze vallen of geeft ze terug; betaalt niemand, dan herinnert RTG een
   keer en houdt na dertig dagen op met vragen. Zie ./ritkosten.js. */
'use strict';
const A = require('./ritafspraak');
const DAG = 86400000, HERINNER = 7 * DAG, STOP = 30 * DAG, POGING_MS = 120000;
const WAAROM = { annuleren: 'te laat annuleren', noshow: 'niet komen opdagen' };

module.exports = (ctx, { ontving, legRitBetaald, klok }) => {
  const { opslag, nu, save, schoon, findSupplier, opdrachtMet, logActivity } = ctx;
  const rijen = () => opslag.lees('mobOpdrachten');

  /* De vervoerder ziet ervan af, of geeft terug wat al betaald is. */
  // viel het verzoek na de betaling weg, dan ook de poging; het grootboek kent haar dan nog
  const pogingVan = o => o.ritKosten.poging || { codenaam: o.reizigerCodenaam };
  async function ritKostenVervalt(vervoerder, actor, body = {}) {
    let o = opdrachtMet(schoon(body.ref, 30));
    if (!o || !o.ritKosten || o.vervoerder !== vervoerder) return { status: 404, error: 'Er staan geen kosten bij deze rit.' };
    const k = o.ritKosten, reden = schoon(body.reden, 200);
    if (['vervallen', 'terug'].includes(k.stand)) return { ok: true, herhaald: true, centen: k.stand === 'terug' ? k.centen : 0 };
    if (!reden) return { status: 400, error: 'Schrijf op waarom. De reiziger leest dit.' };
    if (k.stand === 'rekening' && o.factuur) return { status: 409, error: 'Deze kosten staan op factuur ' + o.factuur.nummer + '. Maak bij die factuur een creditnota.' };
    if (k.stand === 'open') {
      const p = pogingVan(o);
      if (ontving(o, p)) legRitBetaald(o, p.codenaam);
      else if (k.poging && klok() - Date.parse(k.poging.at) < POGING_MS) return { status: 409, error: 'De reiziger betaalt op dit moment. Probeer het over twee minuten opnieuw.' };
    }
    if (k.stand === 'betaald') {
      if (!o.reiziger || !k.codenaam) return { status: 409, error: 'Dit lid is niet meer bij RTG. Hier kan geen geld naartoe worden geboekt.' };
      if (!ctx.pay || typeof ctx.pay.terugZaak !== 'function') return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
      let r;
      try { r = await ctx.pay.terugZaak({ codenaam: k.codenaam, supplierCode: vervoerder, centen: k.centen, bijlageCenten: 0, oms: 'Kosten van een rit terug', ref: o.ref, idem: 'mobritkosten-terug:' + o.ref }); }
      catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
      if (r.error) return { status: r.status || 409, error: r.error, code: r.code };
      o = opdrachtMet(o.ref);
      if (o.ritKosten.stand === 'terug') return { ok: true, herhaald: true, centen: o.ritKosten.centen };
    }
    const terug = k.stand === 'betaald';
    Object.assign(o.ritKosten, { stand: terug ? 'terug' : 'vervallen', klaarAt: nu(), reden });
    save();
    logActivity(vervoerder, actor, (terug ? 'gaf de kosten van rit ' : 'liet de kosten vervallen van rit ') + o.ref + (terug ? ' terug' : ''));
    ctx.reizigerHoort(o, 'afgerekend', (terug ? A.euro(k.centen) + ' voor uw rit staat terug op uw RTG-saldo. Reden: ' : 'U hoeft de ' + A.euro(k.centen) + ' voor uw rit niet te betalen. Reden: ') + reden);
    return { ok: true, centen: terug ? k.centen : 0 };
  }

  const aanZet = o => { const k = o && o.ritKosten; if (!k || k.stand !== 'open') return null;
    const oud = klok() - Date.parse(k.at); return oud > STOP ? 'stop' : oud > HERINNER && !k.herinnerdAt ? 'herinner' : null; };
  function ritKostenRonde() {
    let n = 0;
    for (const o of rijen()) {
      const wat = aanZet(o); if (!wat) continue;
      const k = o.ritKosten; n++;
      if (ontving(o, pogingVan(o))) { legRitBetaald(o, pogingVan(o).codenaam); continue; }
      if (wat === 'herinner') { k.herinnerdAt = nu(); ctx.reizigerHoort(o, 'no-show', 'Bij uw rit van ' + ctx.ritRoute(o) + ' staat nog ' + A.euro(k.centen) + ' open voor ' + WAAROM[k.soort] + '. Klopt het niet, dien dan een klacht in bij de rit.'); }
      else { k.stand = 'verlopen'; k.klaarAt = nu(); ctx.vervoerderHoort(o.vervoerder, 'Kosten niet betaald', o.ref + ': de reiziger betaalde ' + A.euro(k.centen) + ' niet binnen dertig dagen. RTG vraagt er niet meer om.'); }
      save();
    }
    return n;
  }

  /* De instelling van de vervoerder. Geldt voor ritten die hierna worden geboekt. */
  function ritKostenInstelling(vervoerder, actor, body = {}) {
    const zaak = findSupplier(vervoerder);
    if (!zaak) return { status: 404, error: 'Zaak niet gevonden.' };
    if (body.zet === true) {
      const k = A.keurRitKosten(body); if (k.error) return k;
      zaak.settings = Object.assign({}, zaak.settings, { ritKosten: k.annuleerCenten || k.noshowCenten ? k : null });
      logActivity(vervoerder, actor, 'stelde de kosten voor annuleren en niet gekomen in');
      ctx.saveZaak();
    }
    const k = (zaak.settings && zaak.settings.ritKosten) || null;
    return { ok: true, instelling: k || { annuleerCenten: 0, noshowCenten: 0, termijnMin: 0 }, aan: !!k,
      leest: A.ritvoorwaarden(k, true), let: 'Geldt voor ritten die hierna worden geboekt, en nooit meer dan de prijs van de rit. Bij zorgritten en schoolritten rekent RTG niets. Ritten uit de ledenapp: alleen als de reiziger vooraf betaalt.' };
  }
  return { ritKostenVervalt, ritKostenRonde, ritKostenNodig: () => rijen().some(aanZet), ritKostenInstelling };
};
