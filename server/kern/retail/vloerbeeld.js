/* Het zaakgebonden beeld van de winkelvloer: voorraad, omzet en open werk.
   Verkoop en annulering blijven de enige eigenaren van voorraadmutaties. */
'use strict';
module.exports = ({ db, vandaag, rond, totaleVoorraad, klantProfiel, MATEN, SEIZOENEN }) => {
  /* ---- analytics: bestsellers, sell-through per collectie, dagomzet ---- */
  function retailStats(s) {
    const today = vandaag();
    const sales = (db.data.posSales[s.code] || []);
    const dag = sales.filter(x => String(x.at).slice(0, 10) === today);
    /* De OMZET telt de tegenboekingen gewoon mee: die zijn negatief, dus een
       teruggedraaide verkoop valt vanzelf weg. Het AANTAL BONNEN mag dat niet
       doen -- anders staat er bij een vergissing die meteen wordt hersteld
       "2 bonnen" terwijl er nul klanten zijn geweest. Zie ./annulering.js. */
    const omzetVandaag = rond(dag.reduce((n, x) => n + (x.total || 0), 0));
    const tegen = dag.filter(x => x.soort === 'annulering');
    // verkocht per artikel (naam) uit de posSales-historie
    const perArtikel = {};
    for (const x of sales) for (const it of (x.items || [])) {
      const naam = String(it.name || '').split(' (')[0];
      perArtikel[naam] = (perArtikel[naam] || 0) + (it.qty || 1);
    }
    const bestsellers = Object.entries(perArtikel).map(([naam, aantal]) => ({ naam, aantal })).sort((a, b) => b.aantal - a.aantal).slice(0, 8);
    // sell-through per collectie: verkocht / (verkocht + huidige voorraad)
    const perColl = {};
    for (const a of s.artikelen || []) {
      const cid = a.collectieId || 'los';
      const voorraad = totaleVoorraad(a);
      const verkocht = perArtikel[a.naam] || 0;
      const c = perColl[cid] = perColl[cid] || { voorraad: 0, verkocht: 0 };
      c.voorraad += voorraad; c.verkocht += verkocht;
    }
    const collnaam = cid => { const c = (s.collecties || []).find(x => x.id === cid); return c ? (c.seizoen + ' ' + c.jaar + ' · ' + c.naam) : 'Losse artikelen'; };
    const sellThrough = Object.entries(perColl).map(([cid, c]) => ({
      collectie: collnaam(cid), verkocht: c.verkocht, voorraad: c.voorraad,
      pct: (c.verkocht + c.voorraad) ? Math.round(c.verkocht / (c.verkocht + c.voorraad) * 100) : 0
    })).sort((a, b) => b.pct - a.pct);
    // lage voorraad en bijbestel-suggesties
    const laag = [];
    for (const a of s.artikelen || []) for (const v of a.varianten || [])
      if (v.voorraad <= ((s.settings && s.settings.retailDrempel) || 3)) laag.push({ artikel: a.naam, kleur: v.kleur, maat: v.maat, voorraad: v.voorraad, vsku: v.vsku });
    return {
      omzetVandaag,
      bonnenVandaag: dag.length - tegen.length * 2,
      teruggedraaidVandaag: tegen.length,
      artikelen: (s.artikelen || []).length,
      voorraadTotaal: (s.artikelen || []).reduce((n, a) => n + totaleVoorraad(a), 0),
      bestsellers, sellThrough, laag: laag.slice(0, 30),
      klanten: Object.keys(s.klanten || {}).length
    };
  }

  /* ---- de retail-toestand voor de leverancier-app (backoffice) ---- */
  function retailState(s) {
    return {
      collecties: (s.collecties || []),
      artikelen: (s.artikelen || []).map(a => ({
        id: a.id, sku: a.sku, naam: a.naam, collectieId: a.collectieId, categorie: a.categorie,
        materiaal: a.materiaal, omschrijving: a.omschrijving, foto: a.foto,
        publiekePrijs: a.publiekePrijs, price: a.price, drop: a.drop || null,
        varianten: a.varianten || [], voorraad: totaleVoorraad(a)
      })),
      apart: (db.data.retailApart || []).filter(r => r.supplierCode === s.code && r.status === 'apart').slice(0, 40),
      paskamer: (db.data.paskamerVerzoeken || []).filter(v => v.supplierCode === s.code && v.status === 'gevraagd').slice(0, 40),
      styling: (db.data.stylingVoorstellen || []).filter(v => v.supplierCode === s.code).slice(0, 20),
      klanten: Object.keys(s.klanten || {}).map(k => klantProfiel(s, k)).sort((a, b) => b.besteedTotaal - a.besteedTotaal).slice(0, 60),
      stats: retailStats(s),
      maten: MATEN, seizoenen: SEIZOENEN
    };
  }

  return { retailStats, retailState };
};
