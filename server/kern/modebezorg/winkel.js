/* Modebezorg (deelmodule): de winkelkant: instellingen en setup van de
   modewinkel, de verificatie-eis, de bezorgaanvraag van het lid, het
   winkeloverzicht en de winkel- en klantbeelden (ook door de koerierlaag
   gebruikt). Krijgt de gedeelde context een keer bij het opstarten vanuit
   kern/modebezorg.js. */
const { alsNietVast } = require('../../db/terugdraaien');

module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, accounts, notify, notifySupplier, sseToCustomer, sseToSupplier, sseToOffice, haversine, etaMinutes, leesUploadDataUrl,
    KETEN, KLAAR, id, nu, bezorgcode, houderVan, schoon, getal, lijst, apartLijst } = ctx;
  const { isRetail, instel, instelKijk, setup, magLeveren, wijzen } = require('./instellingen')(ctx);
  const { winkelBeeld, klantBeeld } = require('./beeld')({ etaMinutes, haversine });
  const { betaal, legVast, OPEN } = ctx.betaling;
  const { accountVerified, toetsAanvraag, nieuweBezorging, onlineAanvraag } = require('./bestellen')({ ...ctx, instelKijk, klantBeeld, afronden: b => afronden(b) });

  /* ---- de klant vraagt een bezorging aan ---- */
  /* Oude bezorgingen droegen hun vier cijfers kaal; die worden weggehaald en
     niet gehonoreerd. Het lid vraagt voor een lopende bezorging een nieuwe. */
  let legacyKlaar = false;
  function ruimOudeBezorgcodes() {
    if (legacyKlaar) return;
    let n = 0;
    for (const b of lijst()) if (b && Object.prototype.hasOwnProperty.call(b, 'bezorgcode')) { delete b.bezorgcode; n++; }
    if (n) { save(); alsNietVast(() => { legacyKlaar = false; }); }
    legacyKlaar = true;
  }
  async function aanvraag(key, codenaam, supplierCode, itemsIn, opts) {
    ruimOudeBezorgcodes();
    const s = findSupplier(supplierCode);
    if (!isRetail(s)) return { status: 404, error: 'Winkel niet gevonden.' };
    const wijze = opts && opts.wijze === 'post' ? 'post' : 'koerier';
    if (!magLeveren(s, wijze)) return { status: 409, error: s.name + (wijze === 'post' ? ' verstuurt niet per post.' : ' bezorgt op dit moment niet.') };
    const m = instel(s);
    /* WAT BEZORGD WORDT EN WAT HET KOST, WEET DE SERVER. Hier kwamen naam, maat
       en PRIJS uit het verzoek: een horloge van 4.000 euro ging er voor 1 euro
       in, en daarmee verviel ook de ID-controle aan de deur, die aan de waarde
       hangt. Een bezorging bestaat nu uitsluitend uit stukken die de winkel
       voor DIT lid apart heeft gelegd (kern/retail/klant.js, legApart): de
       voorraad is daar al afgeboekt en de prijs is die van het artikel. Het
       verzoek noemt alleen welke; al het andere wordt genegeerd. Een stuk kan
       maar in een lopende bezorging tegelijk zitten. */
    const online = (Array.isArray(itemsIn) ? itemsIn : []).some(it => it && it.vsku);
    if (online) return onlineAanvraag(s, key, codenaam, itemsIn, opts || {}, wijze);
    const gevraagd = [...new Set((Array.isArray(itemsIn) ? itemsIn : []).map(it => String((it && it.apartId) || '')).filter(Boolean))].slice(0, 25);
    if (!gevraagd.length) return { status: 400, error: 'Kies minstens een stuk dat voor u apart ligt.' };
    const apart = apartLijst();
    const stukken = gevraagd.map(aid => apart.find(r => r && r.id === aid && r.key === key && r.supplierCode === s.code && r.status === 'apart'));
    if (stukken.some(r => !r)) return { status: 409, error: 'Een van deze stukken ligt niet (meer) voor u apart bij ' + s.name + '.' };
    /* Een eerdere poging voor precies deze stukken waarvan de betaling niet rond kwam,
       gaat verder: dezelfde ref is dezelfde betaalsleutel, dus nooit twee keer afgeschreven. */
    const lopend = [...new Set(stukken.map(r => r.bezorgRef).filter(Boolean))].map(ref => lijst().find(b => b.ref === ref)).filter(b => b && !KLAAR[b.status]);
    const open = lopend.length === 1 && lopend[0].status === OPEN && lopend[0].key === key &&
      lopend[0].items.length === stukken.length && stukken.every(r => r.bezorgRef === lopend[0].ref) ? lopend[0] : null;
    if (lopend.length && !open)
      return { status: 409, error: 'Een van deze stukken zit al in een lopende bezorging.' };
    const items = stukken.map(r => ({ apartId: r.id, vsku: r.vsku, artikelId: r.artikelId || null, naam: schoon(r.artikelNaam, 80) || 'Artikel',
      maat: schoon(r.maat, 12), kleur: schoon(r.kleur, 24), prijs: getal(r.price, 0, 1e6, 0), aantal: 1 }));
    const waarde = Math.round(items.reduce((n, it) => n + it.prijs * it.aantal, 0) * 100) / 100;
    const t = toetsAanvraag(key, m, { waarde, wijze, kosten: open && open.kosten }, opts);
    if (t.error) return t;
    const { kosten, adres, idVereist } = t;
    if (open) { open.adres = adres; return afronden(open); }
    /* Geen punt is geen punt (NAVIGATIE.md N20, par. 12 gebrek 5). Hier stond
       zonder coordinaat de winkel plus (0,01; 0,008) als bestemming, en daar
       werd een route en een ETA naartoe gerekend: een verzonnen plek die als
       echte afstand op het scherm kwam. Zonder punt blijft `loc` null, en
       alles erna (route, ETA) zegt dan eerlijk dat het het niet weet. */
    const b = nieuweBezorging(s, key, codenaam, { items, waarde, kosten, adres, idVereist, wijze }, opts);
    for (const r of stukken) r.bezorgRef = b.ref;
    return afronden(await legVast(b.ref));
  }
  /* EERST BETALEN, DAN PAS EEN BEZORGING (besluit eigenaar, 29 december 2026). Tot
     RTG Pay heeft geboekt, ziet de winkel niets en gaat er geen koerier op pad. */
  async function afronden(b) {
    const r = await betaal(b);
    if (r.error) return r;
    if (r.herhaald) return { status: 200, ok: true, bezorging: klantBeeld(b) };
    notifySupplier(b.supplierCode, { icon: '\u{1F45C}', title: 'Nieuwe bezorging (betaald)', body: b.codenaam + ' · ' + b.items.reduce((n, i) => n + (i.aantal || 1), 0) + ' stuk(s) · € ' + b.waarde + (b.idVereist ? ' · ID vereist' : '') });
    sseToSupplier(b.supplierCode, 'sync', { scope: 'modebezorg' });
    sseToOffice('sync', { scope: 'modebezorg' });
    /* Geen code in dit antwoord: de aanvraag blijft zo een gewone, herhaalbare
       schrijfroute. Het lid haalt zijn code met /api/mode/bezorg/code. */
    return { status: 200, ok: true, bezorging: klantBeeld(b) };
  }
  const verloop = () => ctx.betaling.verloop(afronden, (b, body) => notify(b.key, { icon: '\u{1F45C}', title: b.supplierName, body, scope: 'orders' }));
  // Een nieuwe bezorgcode voor een eigen, lopende bezorging (de vorige vervalt).
  async function codeNieuw(key, ref) {
    ruimOudeBezorgcodes();
    const b = lijst().find(x => x.ref === String(ref || '') && x.key === key);
    if (!b) return { status: 404, error: 'Bezorging niet gevonden.' };
    if (KLAAR[b.status]) return { status: 409, error: 'Deze bezorging is al afgerond.' };
    if (b.status === OPEN) return { status: 409, error: 'Deze bezorging is nog niet betaald.' };
    if (b.wijze === 'post') return { status: 409, error: 'Een pakket per post heeft geen bezorgcode.' };
    const c = await bezorgcode.uitgeven({ ref: b.ref, supplierCode: b.supplierCode, houder: houderVan(key) });
    return c.error ? c : { status: 200, ok: true, ref: b.ref, bezorgcode: c.code, toegang: c.toegang };
  }

  /* ---- de winkel/koerier ---- */
  function winkelOverzicht(code) {
    const l = lijst().filter(b => b.supplierCode === code && b.status !== OPEN);
    return {
      instellingen: (() => { const s = findSupplier(code); return s ? instelKijk(s) : null; })(),
      open: l.filter(b => !KLAAR[b.status]).map(winkelBeeld),
      afgerond: l.filter(b => KLAAR[b.status]).slice(0, 40).map(winkelBeeld),
      omzet: Math.round(l.filter(b => b.status === 'afgeleverd').reduce((n, b) => n + b.waarde + b.kosten, 0) * 100) / 100
    };
  }
  function mijnBezorgingen(key) {
    ruimOudeBezorgcodes();
    return lijst().filter(b => b.key === key).slice(0, 30).map(klantBeeld);
  }
  return { isRetail, instel, setup, magLeveren, accountVerified, aanvraag, afronden, verloop, codeNieuw, winkelOverzicht, winkelBeeld, klantBeeld, mijnBezorgingen };
};
