/* De verkoopkant van de vluchtorder, voor het luchthavenpersoneel: een vlucht
   met een aantal stoelen en een prijs in de verkoop zetten, en zien wat er
   verkocht is (op codenaam). Personeel wijzigt hier GEEN order van een lid:
   dat doet het lid zelf, op een voorstel dat hij gezien heeft (./orders). */
'use strict';

const R = require('./order-regels');
const { tijden } = require('./gevolgen');

module.exports = (ctx) => {
  const { boardingPass, vandaag, nu, schoon } = ctx;
  const { beeld, kort, GEEN_BETALING } = require('./order-beeld')(ctx);
  const verkoopZet = (actor, vluchtId, data) => boardingPass.metLuchthaven(l => {
    const v = l.vluchten.find(x => x.id === String(vluchtId || ''));
    if (!v || v.soort !== 'vertrek') return { status: 404, error: 'Vlucht niet gevonden.' };
    if (!R.TE_BOEKEN.includes(v.status)) return { status: 409, error: 'Deze vlucht is al ' + v.status + '.' };
    const stoelen = Number(data && data.stoelen), prijs = Number(data && data.prijs);
    if (!Number.isInteger(stoelen) || stoelen < 1 || stoelen > 900) return { status: 400, error: 'Geef 1 tot 900 stoelen op.' };
    if (!Number.isInteger(prijs) || prijs < 0 || prijs > 10000000) return { status: 400, error: 'Geef de prijs per stoel in hele centen.' };
    const al = R.bezet(l, v.id);
    if (stoelen < al) return { status: 409, error: 'Er zijn al ' + al + ' plaatsen vergeven; minder stoelen kan niet.' };
    /* Waar en wanneer de vlucht landt, als de verkoper dat weet. Zonder dit kan
       niemand vervoer na de landing plannen, en dan zegt RTG dat ook. */
    let aankomst = (v.verkoop && v.verkoop.aankomst) || null;
    if (data && data.aankomst) {
      const a = data.aankomst, minuten = Number(a.minuten), lat = Number(a.lat), lng = Number(a.lng), label = schoon(a.label, 60);
      if (!Number.isInteger(minuten) || minuten < 10 || minuten > 1440 || !label || a.lat == null || a.lng == null ||
        !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return { status: 400, error: 'Geef bij de aankomst een naam, een plek en de vluchtduur in minuten.' };
      aankomst = { label, lat, lng, minuten };
    }
    v.verkoop = { stoelen, prijs, aankomst, door: schoon(actor, 60), at: nu() };
    return { status: 200, ok: true, vluchtId: v.id, verkoop: { stoelen, prijs, bezet: al, aankomst } };
  });
  const orderLijst = () => boardingPass.metLuchthaven(l => ({ ok: true, betaling: GEEN_BETALING,
    verkoop: l.vluchten.filter(v => R.teKoop(v, vandaag())).map(v => Object.assign(kort(v),
      { prijs: v.verkoop.prijs, stoelen: v.verkoop.stoelen, bezet: R.bezet(l, v.id) })),
    orders: l.orders.slice(0, 100).map(o => { const b = beeld(l, o);
      return { id: b.id, codenaam: o.codenaam, status: b.status, totaal: b.totaal,
        vlucht: b.vlucht && b.vlucht.nummer, datum: b.vlucht && b.vlucht.datum, reizigers: R.levend(o).length }; }) }));

  /* Voor het openbare bord: de prijs en of er plaats is, nooit hoeveel nog. */
  const koopBeeld = v => (R.teKoop(v, vandaag()) ? { prijs: v.verkoop.prijs, plaats: R.vrij(ctx.L(), v) > 0 } : null);
  /* Een vlucht zoals een hele reis hem nodig heeft (kern/mobiliteit/heelreis). */
  function reisVlucht(id, aantal) {
    const v = ctx.vind(String(id || '')), n = Number(aantal);
    if (!Number.isInteger(n) || n < 1 || n > R.MAX_REIZIGERS) return { status: 400, error: 'Kies 1 tot ' + R.MAX_REIZIGERS + ' reizigers.' };
    if (!R.teKoop(v, vandaag())) return { status: 404, error: 'Deze vlucht is niet te koop.' };
    if (R.vrij(ctx.L(), v) < n) return { status: 409, error: 'Op deze vlucht is geen plaats voor iedereen.' };
    return Object.assign(tijden(v), { prijs: v.verkoop.prijs });
  }
  return { verkoopZet, orderLijst, koopBeeld, reisVlucht };
};
