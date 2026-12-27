/* De verkoopkant van de vluchtorder, voor het luchthavenpersoneel: een vlucht
   met stoelen en een prijs in de verkoop zetten, een aansluiting tussen twee
   andere plaatsen toevoegen, en zien wat er verkocht is (op codenaam). Personeel
   wijzigt hier GEEN order van een lid: dat doet het lid zelf, op een voorstel
   dat hij gezien heeft (./orders).

   WAT EEN REIZIGER BIJ HET BOEKEN BELOOFD KREEG, verandert daarna niet meer: de
   airline, de afspraak over overstappen, de voorwaarden bij annuleren, waar de
   reis begint en eindigt en hoe lang hij duurt liggen vast zodra er een plaats is
   vergeven (./verkoop-opgave).

   WIE MAG VERKOPEN? Ieder die in het werkscherm van de luchthaven mag werken, net
   als bij een gate of een vertraging. Een apart verkoopgezag bestaat nog niet. */
'use strict';

const klok = require('../../lib/klok');
const R = require('./order-regels');
const V = require('./verbinding');
const { DAG } = require('./order-stand');
const B = require('./verbinding-beeld');
const WIJZEN = ['vlucht', 'trein', 'bus', 'boot'];

module.exports = (ctx) => {
  const { boardingPass, nu, schoon } = ctx;
  const { beeld, kort, GEEN_BETALING } = require('./order-beeld')(ctx);

  const { opzet, verkoopVan, verschuift } = require('./verkoop-opgave')({ schoon, nu });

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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !R.isDag(datum) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(tijd)) return { status: 400, error: 'Geef een dag vanaf vandaag en een vertrektijd op.' };
    if (l.vluchten.some(v => v.nummer === nummer && v.datum === datum && v.status !== 'geannuleerd')) return { status: 409, error: nummer + ' staat die dag al in RTG.' };
    const r = verkoopVan('elders', null, d, actor); if (r.error) return r;
    if (V.norm(bestemming) === V.norm(V.VELD)) return { status: 400, error: 'Een reis van of naar deze luchthaven maakt u op het bord.' };
    if (V.norm(bestemming) === V.norm(r.verkoop.vertrek.plaats)) return { status: 400, error: 'Vertrek en bestemming zijn dezelfde plaats.' };
    const v = { id: ctx.id('vl'), nummer, soort: 'elders', wijze, categorie: 'lijn', bestemming, datum, tijd, zone: r.verkoop.vertrek.zone, gate: null, toestel: '', status: 'gepland',
      draai: {}, klaring: null, vertraging: null, band: null, at: nu(), verkoop: r.verkoop };
    /* Het moment telt, op de klok ter plaatse: ten westen van ons is het nog gisteren. */
    if (V.stuk(v).op <= klok.nu()) return { status: 400, error: 'Deze reis is al vertrokken. Geef een vertrek op dat nog komt.' };
    l.vluchten.unshift(v);
    R.snoei(l);
    return { status: 200, ok: true, vluchtId: v.id, nummer };
  });

  /* Wat in de verkoop staat blijft nog een etmaal na het geplande vertrek in beeld,
     zolang niemand meldt dat het weg is: juist wat aan de gate misgaat moet iemand
     hier kunnen melden, en het formulier begint met wat er al stond. */
  const inBeeld = v => !!v.verkoop && V.loopt(v) && V.stuk(v).op > klok.nu() - DAG;
  const orderLijst = () => boardingPass.metLuchthaven(l => ({ ok: true, betaling: GEEN_BETALING,
    verkoop: l.vluchten.filter(inBeeld).map(v => Object.assign(kort(v),
      { vertraging: v.vertraging ? v.vertraging.minuten : 0, soort: v.soort, wijze: v.wijze || 'vlucht', van: V.stuk(v).van, naar: V.stuk(v).naar, airline: v.verkoop.airline || null, prijs: v.verkoop.prijs, stoelen: v.verkoop.stoelen, bezet: R.bezet(l, v.id), opzet: opzet(v.verkoop) })),
    orders: R.normaal(l).orders.slice(0, 100).map(o => { const b = beeld(l, o, true);
      return { id: b.id, codenaam: o.codenaam, status: b.status !== 'actief' ? b.status : b.terugStatus || b.status, totaal: b.totaal, bron: 'vluchtorder:' + o.id,
        vlucht: b.vlucht && [b.vlucht.nummer, b.terug && b.terug.nummer].filter(Boolean).join(' / '), datum: b.vlucht && b.vlucht.datum, reizigers: R.levend(o).length }; }) }));

  /* Voor het openbare bord: de prijs en of er plaats is, nooit hoeveel nog. Het
     kenmerk gaat bij het boeken mee terug (./orders). Stond hij in de verkoop en kan
     het niet meer, dan zegt `dicht` dat; dat is iets anders dan vol. */
  function koopBeeld(v) {
    if (v.soort !== 'vertrek' || !v.verkoop) return null;
    if (!R.teKoop(v)) return { dicht: true };
    const vb = { stukken: [V.stuk(v)] };
    return { prijs: v.verkoop.prijs, plaats: R.vrij(ctx.L(), v) > 0, annuleren: B.annuleren(vb), kenmerk: V.kenmerk(vb) };
  }
  /* Een verbinding zoals een hele reis hem nodig heeft (kern/mobiliteit/heelreis),
     met het kenmerk dat zij bij het vastleggen weer meegeeft. */
  function reisVlucht(id, aantal) {
    const vb = V.verbinding(ctx.L(), String(id || '')), n = Number(aantal);
    if (!Number.isInteger(n) || n < 1 || n > R.MAX_REIZIGERS) return { status: 400, error: 'Kies 1 tot ' + R.MAX_REIZIGERS + ' reizigers.' };
    if (!vb || vb.vluchten.some(v => !R.teKoop(v)) || !V.klopt(vb)) return { status: 404, error: 'Deze vlucht is niet te koop.' };
    if (V.norm(vb.stukken[0].van) !== V.norm(V.VELD)) return { status: 409, error: 'De hele reis plannen kan nu alleen vanaf ' + V.VELD + '.' };
    if (vb.vluchten.some(v => R.vrij(ctx.L(), v) < n)) return { status: 409, error: 'Op deze vlucht is geen plaats voor iedereen.' };
    return Object.assign(B.tijden(vb), { prijs: V.prijs(vb), bron: V.bron(vb), annuleren: B.annuleren(vb), kenmerk: V.kenmerk(vb) });
  }
  return { verkoopZet, eldersMaak, orderLijst, koopBeeld, reisVlucht };
};
