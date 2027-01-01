/* Retail (deelmodule): de winkelvloer: verkoop en retour, voorraad zoeken, statistieken en de ledencatalogus.
   Krijgt de gedeelde context een keer bij het opstarten vanuit kern/retail.js. */
module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, notify, notifySupplier, sseToCustomer, sseToSupplier, sseToOffice,
    ledenPrijs, gidsHaal, meldWachtlijst, MATEN, SEIZOENEN,
    id, nu, vandaag, rond, schoon, isRetail, artikelVan, variantVan, totaleVoorraad, lidWeg,
    bewerkCollectie, bonnen, bonErbij, kassasMetBon, verkoopTerug } = ctx;
  const { klantRec, klantProfiel, wishlistToggle } = ctx;
  /* prijsVan komt uit ./assortiment.js, dat vóór deze laag in de context wordt
     gelegd (zie kern/retail.js). Zo staat de prijs op één plek en rekent de
     kassa hem niet zelf nog eens uit. */
  const { prijsVan } = ctx;
  const { bijCode, bijContant } = require('./albetaald')({ bonnen });
  const afrekening = require('./afrekenen')({ crypto, save, findSupplier, bewerkCollectie, bonnen, bonErbij, verkoopTerug, bijCode });
  const openBonnen = require('./openbonnen')({ findSupplier, kassasMetBon, bonnen, sluit: afrekening.sluit, terug: afrekening.terug });

  /* EERST REKENEN, DAN PAS MUTEREN. Dit liep vroeger door elkaar: de voorraad
     ging eraf terwijl de regels werden langsgelopen, en bij de eerste regel
     zonder voorraad keerde de functie terug met een 409 -- met de voorraad van
     de regels ervoor al afgeboekt, zonder bon. Die volgorde is nu onmogelijk:
     prijsVan (./assortiment.js) raakt niets aan, en er wordt hieronder geen
     voorraad aangeraakt zolang er een tekort is.
     `kas` is de betaalkant (./afrekenen.js); met haar erbij komt het antwoord
     als belofte. */
  function verkoop(s, body, actor, kas) {
    if (!kas) return schrijf(s, body, actor);
    // de zaak opnieuw opzoeken: terwijl er naar een betaling werd gekeken, kan een ander haar hebben bijgewerkt
    const reken = () => bonVooraf(s, body), boek = betaling => schrijf(findSupplier(s.code), body, actor, betaling);
    return (body.method === 'rtgpay' ? afrekening.metCode : bijContant)(s, body, kas, reken, boek);
  }
  function bonVooraf(s, body) {
    const berekend = prijsVan(s, body.regels);
    if (berekend.error || berekend.regels.length) return berekend;
    return { status: 400, error: 'Geen geldige artikelen.' };
  }
  function schrijf(s, body, actor, betaling) {
    const berekend = bonVooraf(s, body);
    if (berekend.error) return berekend;
    if (berekend.tekort.length) {
      const t = berekend.tekort[0];
      return { status: 409, error: 'Onvoldoende voorraad voor ' + t.naam + ': nog ' + t.vrij + '.', tekort: berekend.tekort };
    }

    const items = berekend.regels.map(r => ({ vsku: r.vsku, name: r.naam, qty: r.aantal, price: r.stuk }));
    for (const r of berekend.regels) variantVan(s, r.vsku).variant.voorraad -= r.aantal;
    const totaal = berekend.totaal;
    const method = ['contant', 'rtgpay'].includes(body.method) ? body.method : 'contant';
    // als posSale, zodat het Z-rapport, de fooien en de boekhouding meelopen
    const sale = { id: id(), method, total: totaal, items, actor: (actor && actor.name) || 'Team', at: nu(), room: null, retail: true };
    if (betaling) sale.betaling = betaling;
    bonErbij(s.code, sale);
    // een variant apart voor deze klant afronden (opgehaald) als die erbij hoort
    if (body.klantKey && !lidWeg(body.klantKey)) {
      const rec = klantRec(s, body.klantKey);
      /* Het regelbedrag komt uit dezelfde berekening als de bon en wordt hier
         niet voor de tweede keer uitgerekend -- anders staat er in de historie
         van een klant een som die uit een andere bron komt dan zijn kassabon.
         `bon` erbij: ketst de betaling af, dan was dit geen aankoop (./annulering.js). */
      for (const r of berekend.regels) rec.historie.push({ sku: r.vsku, naam: r.naam, aantal: r.aantal || r.qty || 1, bedrag: r.totaal, at: nu(), bon: sale.id });
      rec.historie = rec.historie.slice(-200);
      for (const it of items) { const ap = (db.data.retailApart || []).find(x => x.key === body.klantKey && x.vsku === it.vsku && x.status === 'apart' && !x.bezorgRef); if (ap) Object.assign(ap, { status: 'opgehaald', bon: sale.id }); }
    }
    save();
    sseToSupplier(s.code, 'sync', { scope: 'retail' });
    sseToOffice('sync', { scope: 'orders' });
    return { ok: true, sale };
  }

  /* Terugdraaien woont in ./annulering.js en niet meer hier. Hier stond een
     functie die de voorraad terughaalde en de BON UIT posSales gooide; dat is
     geen annulering maar een uitgeveegde regel, en de Z-lijst van gisteren
     klopte er niet meer mee. Nu is elke ongedaanmaking een tegenboeking met een
     grond -- zie de kop daar. De klanthistorie laten we staan; die is
     informatief en heeft geen geldwaarde. Alleen als de betaling afketste gaat
     de regel eruit: dan was er geen aankoop. */

  /* ---- voorraad opzoeken (winkelvloer): naam, sku, kleur of maat ---- */
  function voorraadZoek(s, q, drempel) {
    const ql = String(q || '').trim().toLowerCase();
    const laag = drempel != null ? drempel : ((s.settings && s.settings.retailDrempel) || 3);
    const uit = [];
    for (const a of s.artikelen || []) {
      for (const v of a.varianten || []) {
        const hooi = (a.naam + ' ' + a.sku + ' ' + a.categorie + ' ' + v.kleur + ' ' + v.maat + ' ' + v.vsku).toLowerCase();
        if (ql && !hooi.includes(ql)) continue;
        uit.push({ vsku: v.vsku, artikel: a.naam, sku: a.sku, kleur: v.kleur, maat: v.maat, voorraad: v.voorraad, laag: v.voorraad <= laag, price: a.price, foto: a.foto });
      }
    }
    return uit.sort((x, y) => (x.artikel + x.maat).localeCompare(y.artikel + y.maat)).slice(0, 60);
  }

  const { retailStats, retailState } = require("./vloerbeeld")({ vandaag, rond, totaleVoorraad, klantProfiel, MATEN, SEIZOENEN,
    verkopenVanZaak: code => db.data.posSales[code] || [],
    apartVanZaak: code => (db.data.retailApart || []).filter(r => r.supplierCode === code && r.status === 'apart' && !r.online).slice(0, 40),
    paskamerVanZaak: code => (db.data.paskamerVerzoeken || []).filter(v => v.supplierCode === code && v.status === 'gevraagd').slice(0, 40),
    stylingVanZaak: code => (db.data.stylingVoorstellen || []).filter(v => v.supplierCode === code).slice(0, 20) });

  /* ---- de publieke catalogus voor de leden-app ---- */
  const bezorgwijzen = require('../modebezorg/instellingen')().wijzen;
  function catalogus(s, key, lang) {
    if (!isRetail(s)) return null;
    const rec = (s.klanten && key && s.klanten[key]) || { wishlist: [] };
    const nuMs = Date.now();
    const artikelen = (s.artikelen || []).map(a => {
      const drop = a.drop && !a.drop.gereleased ? { datum: a.drop.datum, tijd: a.drop.tijd, releaseMs: new Date(a.drop.datum + 'T' + (a.drop.tijd || '10:00') + ':00').getTime() } : null;
      return {
        id: a.id, sku: a.sku, naam: a.naam, categorie: a.categorie, materiaal: a.materiaal,
        omschrijving: a.omschrijving, foto: a.foto, price: a.price, publiekePrijs: a.publiekePrijs,
        collectieId: a.collectieId,
        kleuren: [...new Set((a.varianten || []).map(v => v.kleur))],
        maten: [...new Set((a.varianten || []).map(v => v.maat))],
        // per maat/kleur of er voorraad is (voor de paskamer/apart-knop), niet de exacte aantallen
        beschikbaar: (a.varianten || []).filter(v => v.voorraad > 0).map(v => ({ vsku: v.vsku, kleur: v.kleur, maat: v.maat })),
        opWishlist: (rec.wishlist || []).includes(a.id),
        drop: drop && drop.releaseMs > nuMs ? drop : null
      };
    });
    return {
      supplier: { code: s.code, name: s.name, city: s.city },
      bezorgen: bezorgwijzen(s),   // kan een lid hier online kopen, en wat kost de bezorging
      collecties: (s.collecties || []).filter(c => c.actief !== false),
      artikelen,
      maten: key ? (rec.maten || {}) : {}
    };
  }

  return { verkoop, voorraadZoek, retailStats, retailState, catalogus, openBonnen };
};
