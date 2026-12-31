/* Modebezorg (deelmodule): de winkelkant: instellingen en setup van de
   modewinkel, de verificatie-eis, de bezorgaanvraag van het lid, het
   winkeloverzicht en de winkel- en klantbeelden (ook door de koerierlaag
   gebruikt). Krijgt de gedeelde context een keer bij het opstarten vanuit
   kern/modebezorg.js. */
const { idVanKey } = require('../../lib/lidsleutel');
const { alsNietVast } = require('../../db/terugdraaien');

module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, accounts, notify, notifySupplier, sseToCustomer, sseToSupplier, sseToOffice, haversine, etaMinutes, leesUploadDataUrl,
    KETEN, KLAAR, id, nu, bezorgcode, houderVan, schoon, getal, lijst, apartLijst } = ctx;
  const { isRetail, instel, instelKijk, setup, magLeveren } = require('./instellingen')(ctx);
  const { betaal, legVast, teller, OPEN } = ctx.betaling;

  function accountVerified(key) {
    const id = idVanKey(key);
    if (id == null) return false;
    try { const u = accounts.getUserById(id); return !!(u && u.verified === 'verified'); } catch (e) { return false; }
  }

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
    if (!magLeveren(s)) return { status: 409, error: s.name + ' bezorgt op dit moment niet.' };
    const m = instel(s);
    /* WAT BEZORGD WORDT EN WAT HET KOST, WEET DE SERVER. Hier kwamen naam, maat
       en PRIJS uit het verzoek: een horloge van 4.000 euro ging er voor 1 euro
       in, en daarmee verviel ook de ID-controle aan de deur, die aan de waarde
       hangt. Een bezorging bestaat nu uitsluitend uit stukken die de winkel
       voor DIT lid apart heeft gelegd (kern/retail/klant.js, legApart): de
       voorraad is daar al afgeboekt en de prijs is die van het artikel. Het
       verzoek noemt alleen welke; al het andere wordt genegeerd. Een stuk kan
       maar in een lopende bezorging tegelijk zitten. */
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
    const kosten = open ? open.kosten : waarde >= m.gratisVanaf ? 0 : m.kosten;
    const adres = schoon((opts && opts.adres) || '', 160);
    if (!adres) return { status: 400, error: 'Vul een bezorgadres in.' };
    const idVereist = waarde >= m.waardegrensId;
    if (idVereist && !accountVerified(key)) return { status: 403, error: 'Voor een bezorging boven € ' + m.waardegrensId + ' is een RTG-geverifieerd account nodig (ID aan de deur).' };
    // Het lid betaalt alleen een bedrag dat hij heeft gezien en bevestigd.
    const nietBevestigd = teller.toets(waarde + kosten, opts && opts.totaal);
    if (nietBevestigd) return nietBevestigd;
    if (open) { open.adres = adres; return afronden(open); }
    /* Geen punt is geen punt (NAVIGATIE.md N20, par. 12 gebrek 5). Hier stond
       zonder coordinaat de winkel plus (0,01; 0,008) als bestemming, en daar
       werd een route en een ETA naartoe gerekend: een verzonnen plek die als
       echte afstand op het scherm kwam. Zonder punt blijft `loc` null, en
       alles erna (route, ETA) zegt dan eerlijk dat het het niet weet. */
    const lat = opts && opts.lat != null && opts.lat !== '' ? Number(opts.lat) : NaN;
    const lng = opts && opts.lng != null && opts.lng !== '' ? Number(opts.lng) : NaN;
    const b = {
      ref: id('MODE'), supplierCode: s.code, supplierName: s.name, key, codenaam: codenaam || 'Lid',
      items, waarde, kosten, adres, idVereist,
      loc: (Number.isFinite(lat) && Number.isFinite(lng)) ? { lat, lng } : null,
      status: OPEN, koerier: null, foto: null, idOk: false,
      at: nu(), stappen: [], gps: null
    };
    for (const r of stukken) r.bezorgRef = b.ref;
    lijst().unshift(b);
    db.data.modeBezorg = lijst().slice(0, 20000);
    save();
    return afronden(await legVast(b.ref));
  }
  /* EERST BETALEN, DAN PAS EEN BEZORGING (besluit eigenaar, 29 december 2026). Tot
     RTG Pay heeft geboekt, ziet de winkel niets en gaat er geen koerier op pad. */
  async function afronden(b) {
    const r = await betaal(b);
    if (r.error) return r;
    if (r.herhaald) return { status: 200, ok: true, bezorging: klantBeeld(b) };
    notifySupplier(b.supplierCode, { icon: '\u{1F45C}', title: 'Nieuwe bezorging (betaald)', body: b.codenaam + ' · ' + b.items.length + ' stuk(s) · € ' + b.waarde + (b.idVereist ? ' · ID vereist' : '') });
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
  function winkelBeeld(b) {
    return {
      ref: b.ref, codenaam: b.codenaam, items: b.items, waarde: b.waarde, kosten: b.kosten,
      adres: b.adres, idVereist: b.idVereist, idOk: b.idOk, status: b.status,
      betaald: !!b.betaling, koerier: b.koerier ? b.koerier.naam : null, foto: b.foto ? true : false, at: b.at, stappen: b.stappen,
      retourReden: b.retourReden || null
    };
  }
  function klantBeeld(b) {
    const eta = (b.gps && b.loc) ? etaMinutes(haversine(b.gps, b.loc), 'driving') : null;
    return {
      ref: b.ref, supplierCode: b.supplierCode, supplierName: b.supplierName, items: b.items, waarde: b.waarde, kosten: b.kosten,
      status: b.status, idVereist: b.idVereist, betaald: !!b.betaling, terugbetaald: b.terugbetaald || null,
      koerier: b.koerier ? b.koerier.naam : null, gps: b.gps || null, etaMin: eta, at: b.at
    };
  }
  function mijnBezorgingen(key) {
    ruimOudeBezorgcodes();
    return lijst().filter(b => b.key === key).slice(0, 30).map(klantBeeld);
  }
  return { isRetail, instel, setup, magLeveren, accountVerified, aanvraag, verloop, codeNieuw, winkelOverzicht, winkelBeeld, klantBeeld, mijnBezorgingen };
};
