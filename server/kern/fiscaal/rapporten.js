/* Fiscaal (deelmodule): het dagrapport (Z-rapport) en de shift-samenvatting
   van een zaak. Krijgt de gedeelde context een keer bij het opstarten vanuit
   maakFiscaal in kern/fiscaal.js.

   TWEE DINGEN ZIJN HIER RECHTGEZET, en ze hangen samen.

   1. DE CATEGORIE KWAM UIT EEN EIGEN KOPIE. Dit bestand had zijn eigen
      `basisCat`: alles zonder kamers of ritten werd 'eten'. Dat is precies de
      regel die ./tarief.js kwam opheffen -- een kledingwinkel rekende daardoor
      het verlaagde tarief over een jas, en zijn Z-rapport zei iets anders dan
      zijn maandboekhouding en zijn factuur over dezelfde verkoop. Dat is
      LAT.md regel 4, en het was de DERDE kopie. Nu vraagt hij het aan dezelfde
      routine als de rest.

      GEVOLG: voor een zaak zonder kaart, kamers of ritten verandert het
      Z-rapport van het lage naar het standaardtarief. Dat cijfer hoort te
      veranderen -- het stond fout.

   2. HET TARIEF KWAM UIT DE LOPENDE TABEL. Een Z-rapport is de afsluiting van
      EEN DAG, en die dag ligt vaak in het verleden. Het tarief van vandaag
      erop loslaten laat een afgesloten dag zichzelf herschrijven zodra de
      Regelwacht iets bijwerkt. Nu vraagt hij de regels van DIE DAG
      (./regelbron.js) en stempelt erbij waar ze vandaan kwamen. */
const { FISCAAL_PEILJAAR, LANDEN, FIN_CAT, ZZP } = require('./landen');
const tarief = require('./tarief');
const { bonomzet } = require('../kassa/bonregels');
const { omzetdag, omzetdagVan } = require('../tijdzone');
/* De dag van een bon is de omzetdag van de zaak (HORECA.md, tot 05:00), dezelfde als op het
   dagoverzicht en de kasopmaak. Een oude rij met alleen een datum houdt die datum. */
const dagVanBon = (s, at) => (/^\d{4}-\d{2}-\d{2}$/.test(String(at || '')) ? String(at) : omzetdagVan(s, at));
module.exports = (ctx) => {
  const { db, centen, btwSplit, financeVoor } = ctx;
  const rondEuro = centen;
  /* De regelbron komt uit maakFiscaal; zonder jaargangen valt hij netjes terug
     op de lopende tabel en zegt dat ook in de stempel. */
  const regelbron = ctx.regelbron || require('./regelbron')(null);
  const ordersVoor = typeof ctx.ordersVanZaak === 'function'
    ? ctx.ordersVanZaak
    : code => (db.data.orders || []).filter(o => o.supplierCode === code);
  function dagrapport(s, datum) {
    const dag = /^\d{4}-\d{2}-\d{2}$/.test(String(datum || '')) ? String(datum) : omzetdag(s);
    const opDag = iso => dagVanBon(s, iso) === dag;
    /* DE DERDE KOPIE VAN DEZELFDE BESLISSING, en hij was de laatste die nog
       naar de niet-bestaande cap `rooms` keek. ./tarief.js is er juist gekomen
       omdat de boekhouding en de factuur uiteenliepen (zie de kop daar); dit
       Z-rapport stond er met de hand naast en liep dus mee de mist in. Twee
       sessies repareerden dit dezelfde dag: de een liet ook het LAND door
       tarief.js bepalen (landVan), de ander de categorie. Allebei gehouden --
       er staat hier geen eigen kopie van een fiscale beslissing meer. */
    const landCode = tarief.landVan(s);
    // de categorie uit DEZELFDE routine als de boekhouding en de factuur
    const basisCat = tarief.basisCat(s, db.capsVan(s));
    const catVan = (naam, regel) => tarief.catVanItem(s, naam, basisCat, regel);
    const potten = {};
    const betaalwijzen = {}, openstaandGezet = {};
    let bonnen = 0, fooien = 0, omzet = 0;
    // een retour is negatief en verlaagt dezelfde pot; nul en ongeldige invoer tellen niet
    const tel = (cat, bedrag) => { if (Number.isFinite(bedrag) && bedrag !== 0) potten[cat] = (potten[cat] || 0) + bedrag; };
    for (const o of db.data.orders) {
      if (o.supplierCode !== s.code || !o.paid) continue;
      // terugbetaald is een eigen gebeurtenis, op de dag van de terugbetaling (zie ./omzetposten.js)
      if (o.refunded && o.refundedAt && opDag(o.refundedAt)) {
        let af = 0;
        for (const it of o.items || []) { const b = (it.price || 0) * (it.qty || 1); af += b; tel(catVan(it.name, it), -b); }
        omzet -= af;
        const wijze = o.betaaldMet || 'app';
        betaalwijzen[wijze] = centen((betaalwijzen[wijze] || 0) - af);
      }
      if (!opDag(o.paidAt || o.at)) continue;
      bonnen++;
      fooien += o.fooi || 0;
      let t = 0;
      for (const it of o.items || []) { const b = (it.price || 0) * (it.qty || 1); t += b; tel(catVan(it.name, it), b); }
      omzet += t;
      // onder de betaalwijze waarmee er ECHT is afgerekend: een bestelling die
      // aan tafel contant is voldaan hoort niet onder 'app' (TAKEN.md 4.59).
      // Oudere bestellingen dragen dat veld niet en waren allemaal app-betalingen.
      const wijze = o.betaaldMet || 'app';
      betaalwijzen[wijze] = centen((betaalwijzen[wijze] || 0) + t);
    }
    /* WAT EEN KASSABON HIER IS. Omzet, bonnen en betaalwijzen lopen samen: een
       bon telt mee als hij OMZET draagt, en dan onder zijn eigen betaalwijze.
       Daarmee tellen de betaalwijzen altijd op tot de omzet, en kan de kasopmaak
       er rechtstreeks op steunen (TAKEN.md 4.59).

       Twee soorten vallen af omdat hun omzet hierboven al bij de bestellingen
       staat: `rtg` (de bon van pos/redeem) en `omzetElders` (de bundelbon van
       het tafelticket). En `kamer`/`tafel` zijn geen betaling maar UITSTEL: die
       komen bij de check-out alsnog langs, en staan tot die tijd apart als
       `openstaandGezet` -- zichtbaar, maar niet als omzet en niet als ontvangst.

       Hier zaten drie fouten tegelijk. `omzet` telde op VOOR de uitsluiting, dus
       telde alles mee (gemeten 218 bij 109 verkocht, in drie van de zeven wegen
       waarlangs geld binnenkomt); `bonnen` telde elk papiertje, ook de twee die
       bij dezelfde verkoop horen; en `betaalwijzen` telde het uitstel EN de
       afrekening, samen het dubbele van de lade. De btw-pot deed het al goed --
       dat was het bewijs dat de uitsluiting zelf klopte en alleen te laat kwam. */
    for (const v of db.data.posSales[s.code] || []) {
      if (!opDag(v.at)) continue;
      const m = v.method || 'contant';
      if (m === 'kamer' || m === 'tafel') {
        openstaandGezet[m] = centen((openstaandGezet[m] || 0) + (v.total || 0));
        continue;
      }
      if (v.omzetElders || m === 'rtg') continue;
      bonnen++;
      omzet += v.total || 0;
      betaalwijzen[m] = centen((betaalwijzen[m] || 0) + (v.total || 0));
      if (v.omzetElders || m === 'rtg' || m === 'kamer' || m === 'tafel') continue; // interne verrekening (of een bundelbon): de btw loopt via de hoofdboeking
      if (v.items && v.items.length) for (const r of bonomzet(v)) tel(catVan(r.item.name, r.item), r.bedrag);
      else tel(basisCat, v.total || 0);
    }
    // het tarief van DIE DAG, niet dat van vandaag
    const btw = Object.entries(potten).map(([cat, o2]) =>
      ({ cat, label: FIN_CAT[cat] || cat, ...btwSplit(o2, regelbron.tariefOp(landCode, cat, dag)) }))
      .sort((a, b) => b.omzet - a.omzet);
    return { ok: true, datum: dag, land: landCode, bonnen, omzet: centen(omzet), fooien: centen(fooien), betaalwijzen, openstaandGezet, btw,
      regelstand: regelbron.stempel(landCode, dag) };
  }

  /* De shift-samenvatting: het avondbriefing-moment in een kaart. De cijfers
     van het Z-rapport plus de gasten (reserveringen, walk-ins, no-shows), de
     toppers van de dag, de geboekte derving en wie er op de kassa stond. */
  const shiftSamenvatting = require('./shiftbeeld')({ dagrapport, dagVanBon, ordersVoor, rondEuro,
    posVerkopenVan: code => db.data.posSales[code] || [],
    reserveringen: () => db.data.reserveringen || [],
    verblijven: () => db.data.verblijven || [] });

  return { dagrapport, shiftSamenvatting };
};
