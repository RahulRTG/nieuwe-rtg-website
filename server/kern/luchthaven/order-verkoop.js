/* De verkoopkant van de vluchtorder, voor het luchthavenpersoneel: een vlucht
   met stoelen en een prijs in de verkoop zetten, een aansluiting tussen twee
   andere plaatsen toevoegen, en zien wat er verkocht is (op codenaam). Personeel
   wijzigt hier GEEN order van een lid: dat doet het lid zelf, op een voorstel
   dat hij gezien heeft (./orders).

   WAT EEN REIZIGER BIJ HET BOEKEN BELOOFD KREEG, verandert daarna niet meer: de
   airline, de afspraak over overstappen, de voorwaarden bij annuleren, waar de
   reis begint en eindigt en hoe lang hij duurt liggen vast zodra er een plaats is
   vergeven. */
'use strict';

const tz = require('../tijdzone');
const R = require('./order-regels');
const V = require('./verbinding');
const B = require('./verbinding-beeld');
const WIJZEN = ['vlucht', 'trein', 'bus', 'boot'];
const heel = (n, van, tot) => Number.isInteger(n) && n >= van && n <= tot;

module.exports = (ctx) => {
  const { boardingPass, vandaag, nu, schoon } = ctx;
  const { beeld, kort, GEEN_BETALING } = require('./order-beeld')(ctx);

  /* Een plek aan een kant van de reis, met wat we ervan moeten weten. */
  function plek(a, metDuur, metPlaats) {
    const minuten = Number(a.minuten), lat = Number(a.lat), lng = Number(a.lng), label = schoon(a.label, 60), plaats = schoon(a.plaats, 60), zone = a.zone ? String(a.zone) : null;
    if ((metDuur && !heel(minuten, 10, 1440)) || !label || (metPlaats && !plaats) || a.lat == null || a.lng == null || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null;
    if (zone && !tz.geldigeZone(zone)) return null;
    return Object.assign({ label, lat, lng, zone }, metDuur ? { minuten } : {}, metPlaats ? { plaats } : {});
  }
  /* De verkoop zoals hij op de vlucht komt te staan, of een weigering. Wat de
     verkoper weglaat, blijft zoals het was. */
  function verkoopVan(soort, oud, d, actor) {
    const fout = error => ({ status: 400, error }), was = oud || {}, stoelen = Number(d.stoelen), prijs = Number(d.prijs);
    const uit = { stoelen, prijs, aankomst: was.aankomst || null, vertrek: was.vertrek || null, airline: was.airline || null, samen: was.samen || null,
      minOverstap: was.minOverstap || 0, terugDeel: was.terugDeel == null ? null : was.terugDeel, valuta: was.valuta || null };
    if (!heel(stoelen, 1, 900)) return fout('Geef 1 tot 900 stoelen op.');
    if (!heel(prijs, 0, 10000000)) return fout('Geef de prijs per stoel in hele centen.');
    if (d.aankomst && soort !== 'aankomst') { uit.aankomst = plek(d.aankomst, true, false); if (!uit.aankomst) return fout('Geef bij de aankomst een naam, een plek en de vluchtduur in minuten.'); }
    if (d.vertrek && soort !== 'vertrek') { uit.vertrek = plek(d.vertrek, soort === 'aankomst', true); if (!uit.vertrek) return fout('Geef bij het vertrek een plaats, een naam en een plek op' + (soort === 'aankomst' ? ', met de vluchtduur in minuten.' : '.')); }
    if (soort !== 'vertrek' && !uit.vertrek) return fout('Geef op waar deze reis vertrekt.');
    if (soort === 'elders' && !uit.aankomst) return fout('Geef op waar en wanneer deze reis aankomt.');
    if (d.airline !== undefined) uit.airline = schoon(d.airline, 40) || null;
    if (d.samen !== undefined) uit.samen = schoon(d.samen, 40) || null;
    if (d.minOverstap !== undefined) { uit.minOverstap = Number(d.minOverstap); if (!heel(uit.minOverstap, 0, 600)) return fout('De kortste overstap is 0 tot 600 minuten.'); }
    if (d.terugDeel === null) uit.terugDeel = null; else if (d.terugDeel !== undefined) { uit.terugDeel = Number(d.terugDeel); if (!heel(uit.terugDeel, 0, 100)) return fout('Geef 0 tot 100 procent terug bij annuleren.'); }
    if (d.valuta === null) uit.valuta = null; else if (d.valuta) { const code = String(d.valuta.code || ''), bedrag = schoon(d.valuta.bedrag, 20); if (!/^[A-Z]{3}$/.test(code) || !/^\d+([.,]\d{1,3})?$/.test(bedrag)) return fout('Geef een munt van drie letters en een bedrag op.'); uit.valuta = { code, bedrag }; }
    return { verkoop: Object.assign(uit, { door: schoon(actor, 60), at: nu() }) };
  }
  const PLEK = ['label', 'plaats', 'lat', 'lng', 'zone', 'minuten'], plekAf = p => PLEK.map(x => (p && p[x] != null ? p[x] : '')).join('|');
  /* Wat er nog niet stond mag erbij; wat er stond en beloofd is, blijft. */
  const VAST = [k => k.airline, k => k.samen, k => k.terugDeel, k => k.minOverstap || 0], PLEKKEN = ['aankomst', 'vertrek'];
  const verschuift = (was, k) => VAST.some(f => (f(was) == null ? null : f(was)) !== f(k)) || PLEKKEN.some(p => was[p] && plekAf(was[p]) !== plekAf(k[p]));

  const verkoopZet = (actor, vluchtId, data) => boardingPass.metLuchthaven(l => {
    const v = l.vluchten.find(x => x.id === String(vluchtId || ''));
    if (!v) return { status: 404, error: 'Vlucht niet gevonden.' };
    if (!V.loopt(v)) return { status: 409, error: 'Deze vlucht is al ' + v.status + '.' };
    const r = verkoopVan(v.soort, v.verkoop, data || {}, actor); if (r.error) return r;
    const al = R.bezet(l, v.id), k = r.verkoop;
    if (k.stoelen < al) return { status: 409, error: 'Er zijn al ' + al + ' plaatsen vergeven; minder stoelen kan niet.' };
    if (al && v.verkoop && verschuift(v.verkoop, k)) return { status: 409, error: 'Er zijn al plaatsen vergeven. De airline, de overstapafspraak, de voorwaarden, de plekken en de reisduur liggen dan vast.' };
    v.verkoop = k;
    return { status: 200, ok: true, vluchtId: v.id, verkoop: { stoelen: k.stoelen, prijs: k.prijs, bezet: al, aankomst: k.aankomst } };
  });

  /* Een reis die ons veld niet raakt: een vlucht, trein, bus of boot tussen twee
     andere plaatsen. Hij staat niet op het bord en checkt hier niet in. */
  const eldersMaak = (actor, data) => boardingPass.metLuchthaven(l => {
    const d = data || {}, nummer = schoon(d.nummer, 8).toUpperCase(), wijze = String(d.wijze || 'vlucht'), bestemming = schoon(d.bestemming, 60);
    const datum = String(d.datum || ''), tijd = String(d.tijd || '');
    if (!WIJZEN.includes(wijze) || !nummer || !bestemming) return { status: 400, error: 'Geef een nummer, een bestemming en vlucht, trein, bus of boot op.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !R.isDag(datum) || datum < vandaag() || !/^([01]\d|2[0-3]):[0-5]\d$/.test(tijd)) return { status: 400, error: 'Geef een dag vanaf vandaag en een vertrektijd op.' };
    if (l.vluchten.some(v => v.nummer === nummer && v.datum === datum && v.status !== 'geannuleerd')) return { status: 409, error: nummer + ' staat die dag al in RTG.' };
    const r = verkoopVan('elders', null, d, actor); if (r.error) return r;
    if ([r.verkoop.vertrek.plaats, bestemming].some(p => V.norm(p) === V.norm(V.VELD))) return { status: 400, error: 'Een reis van of naar deze luchthaven maakt u op het bord.' };
    const v = { id: ctx.id('vl'), nummer, soort: 'elders', wijze, categorie: 'lijn', bestemming, datum, tijd, zone: r.verkoop.vertrek.zone, gate: null, toestel: '', status: 'gepland',
      draai: {}, klaring: null, vertraging: null, band: null, at: nu(), verkoop: r.verkoop };
    l.vluchten.unshift(v);
    R.snoei(l);
    return { status: 200, ok: true, vluchtId: v.id, nummer };
  });

  const orderLijst = () => boardingPass.metLuchthaven(l => ({ ok: true, betaling: GEEN_BETALING,
    verkoop: l.vluchten.filter(v => R.teKoop(v)).map(v => Object.assign(kort(v),
      { vertraging: v.vertraging ? v.vertraging.minuten : 0, soort: v.soort, wijze: v.wijze || 'vlucht', van: V.stuk(v).van, naar: V.stuk(v).naar, airline: v.verkoop.airline || null, prijs: v.verkoop.prijs, stoelen: v.verkoop.stoelen, bezet: R.bezet(l, v.id) })),
    orders: R.normaal(l).orders.slice(0, 100).map(o => { const b = beeld(l, o, true);
      return { id: b.id, codenaam: o.codenaam, status: b.status !== 'actief' ? b.status : b.terugStatus || b.status, totaal: b.totaal, bron: 'vluchtorder:' + o.id,
        vlucht: b.vlucht && [b.vlucht.nummer, b.terug && b.terug.nummer].filter(Boolean).join(' / '), datum: b.vlucht && b.vlucht.datum, reizigers: R.levend(o).length }; }) }));

  /* Voor het openbare bord: de prijs en of er plaats is, nooit hoeveel nog. */
  const koopBeeld = v => (v.soort === 'vertrek' && R.teKoop(v) ? { prijs: v.verkoop.prijs, plaats: R.vrij(ctx.L(), v) > 0 } : null);
  /* Een verbinding zoals een hele reis hem nodig heeft (kern/mobiliteit/heelreis). */
  function reisVlucht(id, aantal) {
    const vb = V.verbinding(ctx.L(), String(id || '')), n = Number(aantal);
    if (!heel(n, 1, R.MAX_REIZIGERS)) return { status: 400, error: 'Kies 1 tot ' + R.MAX_REIZIGERS + ' reizigers.' };
    if (!vb || vb.vluchten.some(v => !R.teKoop(v)) || !V.klopt(vb)) return { status: 404, error: 'Deze vlucht is niet te koop.' };
    if (V.norm(vb.stukken[0].van) !== V.norm(V.VELD)) return { status: 409, error: 'De hele reis plannen kan nu alleen vanaf ' + V.VELD + '.' };
    if (vb.vluchten.some(v => R.vrij(ctx.L(), v) < n)) return { status: 409, error: 'Op deze vlucht is geen plaats voor iedereen.' };
    return Object.assign(B.tijden(vb), { prijs: V.prijs(vb) });
  }
  return { verkoopZet, eldersMaak, orderLijst, koopBeeld, reisVlucht };
};
