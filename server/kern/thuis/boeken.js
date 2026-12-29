/* RTG Thuis, deel "boeken": zoeken met filters, de transparante prijsopbouw
   (0% servicekosten voor leden -- dat is het "beter dan Airbnb"), instant
   boeken of aanvragen, het annuleringsbeleid, check-in met keyless deurcode
   en check-uit met een geplande uitbetaling. Nooit de belofte dat een
   betaling al verwerkt is. Krijgt de gedeelde ctx. */
const herhaal = require('./herhaal');
const { eigenVeld } = require('../util');
const annuleren = require('./annuleren');
module.exports = (ctx) => {
  const { save, crypto, schoon, huizen, boekingen, TYPES, ANNULERING, geldigeDatum,
    nachten, vrij, nu, reiswijzer, ratingVan, gastScore, superhost, hostNaam } = ctx;

  const publiek = h => ({ id: h.id, titel: h.titel, plaats: h.plaats, land: h.land, type: h.type,
    typeLabel: TYPES[h.type] || h.type, beschrijving: h.beschrijving, prijs: h.prijs, schoonmaak: h.schoonmaak,
    borg: h.borg, maxGasten: h.maxGasten, slaapkamers: h.slaapkamers, bedden: h.bedden, badkamers: h.badkamers,
    voorzieningen: h.voorzieningen || [], instant: !!h.instant, keyless: !!h.keyless, minNachten: h.minNachten,
    kortingWeek: h.kortingWeek, kortingMaand: h.kortingMaand, annulering: h.annulering,
    annuleringTekst: ANNULERING[h.annulering], huisregels: h.huisregels, visual: h.visual,
    host: hostNaam(h.host), hostZaak: String(h.host).startsWith('zaak:'),
    // commercieel aanbod van een zaak: btw op de prijs, factuur mogelijk
    commercieel: !!(ctx.commercieel && ctx.commercieel(h)),
    doelgroep: (h.zakelijk && h.zakelijk.doelgroep) || null,
    superhost: superhost(h.host), rating: ratingVan(h.id) });

  /* De prijsopbouw, transparant: nachten x prijs, week-/maandkorting,
     schoonmaak, en 0% servicekosten (expliciet als regel, dat is het punt). */
  function prijsVoor(h, n) {
    const basis = Math.round(h.prijs * n * 100) / 100;
    const kortingPct = n >= 28 ? h.kortingMaand : n >= 7 ? h.kortingWeek : 0;
    const korting = Math.round(basis * kortingPct) / 100;
    const sp = ctx.servicePct ? ctx.servicePct() : 0;
    const sk = sp ? Math.round((basis - korting) * sp) / 100 : 0;
    const totaal = Math.round((basis - korting + h.schoonmaak + sk) * 100) / 100;
    const p = { nachten: n, perNacht: h.prijs, basis, kortingPct, korting, schoonmaak: h.schoonmaak,
      serviceKosten: sk, serviceTekst: sp ? sp + '% servicekosten' : '0% servicekosten voor leden -- bij RTG betaal je wat de host vraagt',
      borg: h.borg, totaal };
    /* Verhuurt een zaak beroepsmatig, dan legt de commerciele tak er het
       maandtarief en de logies-btw van het land overheen. Een prive-huis
       gaat hier ongewijzigd doorheen. */
    return ctx.zakelijkOpbouw ? ctx.zakelijkOpbouw(h, n, p) : p;
  }

  function zoek(codenaam, f) {
    f = f || {};
    const q = schoon(f.plaats, 60).toLowerCase();
    const van = geldigeDatum(f.van) ? f.van : null, tot = geldigeDatum(f.tot) ? f.tot : null;
    const gasten = Math.max(1, Math.round(Number(f.gasten) || 1));
    let lijst = Object.values(huizen()).filter(h => h.live && h.host !== codenaam);
    if (q) lijst = lijst.filter(h => h.plaats.toLowerCase().includes(q) || h.titel.toLowerCase().includes(q) || String(h.land || '').toLowerCase() === q);
    if (TYPES[f.type]) lijst = lijst.filter(h => h.type === f.type);
    if (f.instant === true) lijst = lijst.filter(h => h.instant);
    if (Number(f.maxPrijs) > 0) lijst = lijst.filter(h => h.prijs <= Number(f.maxPrijs));
    for (const v of (Array.isArray(f.voorzieningen) ? f.voorzieningen : [])) lijst = lijst.filter(h => (h.voorzieningen || []).includes(v));
    lijst = lijst.filter(h => h.maxGasten >= gasten);
    if (van && tot && van < tot) lijst = lijst.filter(h => vrij(h.id, van, tot));
    // superhosts en goed beoordeelde huizen eerst, dan op prijs
    const score = h => (superhost(h.host) ? 2 : 0) + (ratingVan(h.id).sterren || 0) / 5;
    lijst.sort((a, b) => score(b) - score(a) || a.prijs - b.prijs);
    return { ok: true, huizen: lijst.slice(0, 60).map(h => {
      const uit = publiek(h);
      if (van && tot && van < tot) uit.prijsopbouw = prijsVoor(h, nachten(van, tot));
      return uit;
    }) };
  }

  function detail(id, van, tot) {
    const h = eigenVeld(huizen(), id);
    if (!h || !h.live) return { status: 404, error: 'Dit huis bestaat niet (meer).' };
    const uit = publiek(h);
    if (geldigeDatum(van) && geldigeDatum(tot) && van < tot) {
      uit.beschikbaar = vrij(id, van, tot);
      uit.prijsopbouw = prijsVoor(h, nachten(van, tot));
    }
    if (h.land && reiswijzer) { const w = reiswijzer(h.land); if (!w.error) uit.reiswijzer = w; }
    return { ok: true, huis: uit };
  }

  function boek(codenaam, data) {
    data = data || {};
    // een herhaalsleutel per aanvraag (./herhaal.js)
    const idem = herhaal.sleutelVan(data), al = herhaal.eerdereAanvraag(boekingen(), codenaam, data, idem, gastZicht);
    if (al) return al;
    const h = eigenVeld(huizen(), String(data.id || ''));
    if (!h || !h.live) return { status: 404, error: 'Dit huis bestaat niet (meer).' };
    if (h.host === codenaam || (h.coHosts || []).includes(codenaam)) return { status: 400, error: 'Je eigen huis boeken hoeft niet -- je hebt de sleutel al.' };
    const van = data.van, tot = data.tot;
    if (!geldigeDatum(van) || !geldigeDatum(tot) || van >= tot) return { status: 400, error: 'Kies een geldige periode.' };
    if (van < require('../tijdzone').datumIn()) return { status: 400, error: 'De aankomstdatum ligt in het verleden.' };
    const n = nachten(van, tot);
    if (n < h.minNachten) return { status: 400, error: 'Dit huis vraagt minimaal ' + h.minNachten + ' nacht(en).' };
    const gasten = Math.round(Number(data.gasten) || 1);
    if (gasten < 1 || gasten > h.maxGasten) return { status: 400, error: 'Dit huis is voor maximaal ' + h.maxGasten + ' gasten.' };
    if (!vrij(h.id, van, tot)) return { status: 409, error: 'Deze periode is (deels) al bezet; kies andere datums.' };
    const opbouw = prijsVoor(h, n);
    const b = {
      ref: 'RTG-T-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      huisId: h.id, titel: h.titel, plaats: h.plaats, land: h.land, host: h.host, gast: codenaam,
      van, tot, gasten, prijsopbouw: opbouw,
      bericht: schoon(data.bericht, 300),
      status: h.instant ? 'bevestigd' : 'aangevraagd',
      deurcode: h.keyless ? String(crypto.randomInt(100000, 1000000)) : null,
      // zakelijk boeken: de kostenplaats reist mee, de factuur volgt van de zaak
      opFactuur: !!opbouw.opFactuur,
      kostenplaats: opbouw.opFactuur ? (schoon(data.kostenplaats, 40) || null) : null,
      betaling: opbouw.opFactuur
        ? 'De factuur volgt van de zaak; er is nog niets afgeschreven.'
        : 'De betaling loopt via RTG Pay bij bevestiging; er is nog niets afgeschreven.',
      berichten: [], at: nu(), ...(idem ? { idem } : {})
    };
    boekingen().unshift(b);
    if (boekingen().length > 20000) boekingen().length = 20000;
    h.laatsteBoeking = b.ref; // zo ziet wie dit huis op hetzelfde moment weghaalt (of zich laat wissen) deze boeking
    save();
    const uit = { ok: true, boeking: gastZicht(b) };
    if (h.land && reiswijzer) { const w = reiswijzer(h.land); if (!w.error) uit.reiswijzer = w; }
    return uit;
  }

  /* De deurcode is er alleen voor de gast, vanaf 3 dagen voor aankomst (of na
     check-in) -- niet eerder, en nooit voor iemand anders: hostZicht. */
  const hostZicht = (b) => Object.assign(gastZicht(b), { deurcode: null });
  function gastZicht(b) {
    const kopie = Object.assign({}, b);
    const dichtbij = new Date(b.van) - Date.now() <= 3 * 86400000;
    if (!(b.status === 'ingecheckt' || (b.status === 'bevestigd' && dichtbij))) kopie.deurcode = null;
    kopie.host = hostNaam(b.host); // een zaak-host toont zijn zaaknaam
    delete kopie.berichten;
    return kopie;
  }

  function beslis(hostCodenaam, ref, akkoord) {
    const b = boekingen().find(x => x.ref === String(ref || ''));
    const h = b && huizen()[b.huisId];
    if (!b || !h || !ctx.magBeheren(h, hostCodenaam)) return { status: 404, error: 'Deze aanvraag is er niet (meer).' };
    if (b.status !== 'aangevraagd') return { status: 409, error: 'Deze aanvraag is al behandeld.' };
    b.status = akkoord ? 'bevestigd' : 'afgewezen';
    save();
    return { ok: true, boeking: hostZicht(b) };
  }

  // annuleren volgens het beleid van het huis (./annuleren.js)
  function annuleer(codenaam, ref) {
    const b = boekingen().find(x => x.ref === String(ref || ''));
    if (!b || b.gast !== codenaam) return { status: 404, error: 'Deze boeking is er niet.' };
    if (!annuleren.nogOpen(b)) return { status: 409, error: 'Deze boeking is niet meer te annuleren.' };
    const beleid = annuleren.laatVervallen(b, huizen()[b.huisId]);
    save();
    return { ok: true, ref: b.ref, terugPct: b.terugPct, beleid: ANNULERING[beleid] };
  }

  function checkin(codenaam, ref) {
    const b = boekingen().find(x => x.ref === String(ref || ''));
    if (!b || b.gast !== codenaam) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.status !== 'bevestigd') return { status: 409, error: 'Deze boeking is niet klaar voor check-in.' };
    /* INCHECKEN KAN OP DE DAGEN VAN HET VERBLIJF, niet eerder en niet erna. Er
       stond geen datumcontrole: wie in januari voor augustus boekte kon meteen
       inchecken. Dan staat de deurcode maanden te vroeg op zijn scherm (zie
       gastZicht hieronder: na check-in is hij er altijd), is annuleren niet
       meer mogelijk, en zet een check-uit de uitbetaling aan de host klaar voor
       een verblijf dat niet heeft plaatsgevonden. */
    const vandaag = require('../tijdzone').datumIn();
    if (vandaag < b.van) return { status: 409, error: 'Inchecken kan vanaf de dag van aankomst (' + b.van + ').', vanaf: b.van };
    if (vandaag > b.tot) return { status: 409, error: 'Dit verblijf is voorbij; inchecken kan niet meer.' };
    b.status = 'ingecheckt';
    save();
    return { ok: true, boeking: gastZicht(b) };
  }
  function checkuit(codenaam, ref) {
    const b = boekingen().find(x => x.ref === String(ref || ''));
    // ook een co-host: die ziet hetzelfde bord
    if (!b || (b.gast !== codenaam && b.host !== codenaam && !ctx.magBeheren(huizen()[b.huisId], codenaam))) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.status !== 'ingecheckt') return { status: 409, error: 'Er is niemand ingecheckt.' };
    b.status = 'uitgecheckt';
    b.uitbetaling = { status: 'gepland', naar: 'de RTG Rekening van de host', bedrag: b.prijsopbouw.totaal };
    save();
    return { ok: true, boeking: gastZicht(b), review: 'Jullie kunnen elkaar nu allebei een review geven.' };
  }

  return { thuisZoek: zoek, thuisDetail: detail, thuisBoek: boek, thuisBeslis: beslis,
    thuisAnnuleer: annuleer, thuisCheckin: checkin, thuisCheckuit: checkuit, thuisGastZicht: gastZicht, thuisHostZicht: hostZicht, thuisPubliek: publiek };
};
