/* Kassa (deelmodule): de verkoop -- de losse kassaverkoop (contant, pin, RTG
   Pay of cadeaukaart, met keukenafboeking). Krijgt de gedeelde kern en de
   herhalingslaag van de hele kassa een keer bij het opstarten vanuit
   routes/supplier/kassa.js.

   Het INNEN op een RTG-ophaalcode stond hier ook en staat nu in ./innen.js:
   daar bestaat de bestelling al, hier ontstaat de bon op dat moment. Dit
   bestand kwam op 10,4 kB en daarmee over keuringsregel 13. */
module.exports = (kern, herhaling) => {
  const { POS_METHODS, app, crypto, db, facturatie, logActivity, pickupCode, save, sseToSupplier, supplierAuth } = kern;
  const { cadeaukaart } = kern.codebewijsZaak;
  // dezelfde factuurroutine als de app-kant; zie kern/lidacties/factuur.js
  const { maakFactuurVoorLid } = require('../../../kern/lidacties/factuur');
  const factuurVoorLid = maakFactuurVoorLid(facturatie);
/* BON EN BETALING STAAN BINNEN eenmalig(), niet alleen de betaling. De
   sleutel lag hier al jaren (kassa.html stuurt `idem` mee) maar ging alleen
   naar RTG Pay, en dan nog alleen bij method 'rtgpay'. Contant en pin kenden
   dus geen herhaling: twee keer versturen gaf twee bonnen, twee keer
   voorraadafboeking en twee facturen. Wie alleen het geld ontdubbelt houdt bij
   een herhaling nog steeds een tweede bon over zonder geld erachter. Bon en
   voorraad blijven daarom in dezelfde bundel; de factuurpoging volgt pas na
   bevestiging. Zie kern/kassa/herhaling.js: dezelfde sleutel, nooit hetzelfde bedrag. */
app.post('/api/supplier/pos/sale', supplierAuth, async (req, res) => {
 let factuurOpdracht = null;
 const antwoord = await herhaling.eenmaligVast('sale', req.supplier.code, req.body, async () => {
  if (kern.zaakAbonnement?.magDienst?.(req.supplier.code, { nieuweBetaaldeDienst: true }) === false)
    return require('../../../kern/aanmeldingen/abonnementsdiensten').fout();
  let total = Number(req.body.total);
  if (!(total > 0) || total > 100000) return { status: 400, error: 'Geen geldig bedrag.' };
  const method = POS_METHODS.includes(req.body.method) ? req.body.method : 'contant';
  // op de tafel zetten kan alleen op een echte tafel; afrekenen komt later
  if (method === 'tafel' && !(req.supplier.tables || []).some(t => t.name === String(req.body.room || '')))
    return { status: 400, error: 'Kies een tafel om de bon op te zetten.' };
  let items = Array.isArray(req.body.items)
    ? req.body.items.slice(0, 40).map(i => ({ name: String(i.name || '').slice(0, 80), qty: Math.max(1, parseInt(i.qty, 10) || 1), price: Math.max(0, Number(i.price) || 0) }))
    : null;
  /* Luchtzijde: de zaak staat op de luchthaven (achter security). De kassa
     rekent dan de luchthavenprijs (normale prijs + toeslag) en de bon draagt
     BEIDE prijzen: elke regel houdt zijn prijsNormaal naast de luchtprijs. */
  let luchtzijde = null;
  const stz = req.supplier.settings || {};
  if (stz.luchtzijde) {
    const pct = Number.isFinite(Number(stz.luchtToeslagPct)) ? Math.max(0, Math.min(100, Math.round(Number(stz.luchtToeslagPct)))) : 15;
    const f = 1 + pct / 100;
    luchtzijde = { pct, totaalNormaal: Math.round(total * 100) / 100 };
    total = Math.round(total * f * 100) / 100;
    if (items) items = items.map(i => ({ ...i, prijsNormaal: i.price, price: Math.round(i.price * f * 100) / 100 }));
  }
  // RTG Pay: de gast toont de betaalcode uit de app; die wordt eerst geind
  // in het grootboek. Lukt dat niet, dan is er ook geen bon.
  let betaler = null, betaaldienstKosten = 0;
  if (method === 'rtgpay') {
    /* TWEE DRAGERS, EEN INNING: de code van zes tekens (voorgelezen of getypt) of
       de ondertekende RTG-code die sinds RTG Link in de QR staat. Welke het is,
       hoeft deze kassa niet te weten -- kern/pay/kasinnen.js kent ze allebei en
       int ze allebei langs kern/pay/kassa.js. */
    const p = await kern.kasInnen({
      supplierCode: req.supplier.code, supplierNaam: req.supplier.name,
      code: req.body.payCode, centen: Math.round(total * 100), idem: req.body.idem
    });
    if (p.error) return { status: p.status || 400, error: p.error };
    betaler = p.van;
    // de kosten van de betaaldienst, per transactie DIRECT verrekend met de zaak
    betaaldienstKosten = p.kosten || 0;
  }
  /* CADEAUKAART: eerst het saldo eraf, dan pas een bon -- dezelfde volgorde als
     bij RTG Pay hierboven, en om dezelfde reden. Lukt de afboeking niet (kaart
     van een andere zaak, te weinig saldo), dan is er ook geen verkoop, want een
     bon zonder betaling is een gat in de kas. De bon draagt de omzet met zijn
     eigen regels; de verzilvering wordt gemerkt met `viaBon` zodat de
     maandboekhouding hem niet nog een keer telt (TAKEN.md 4.27). */
  let bonId = crypto.randomBytes(4).toString('hex');
  let kaartId = null, kaartRest = null;
  if (method === 'cadeaukaart') {
    /* De claim is atomair (kern/cadeaukaart.js) en onthoudt de sleutel van de
       kassa: een herhaling na een crash boekt niet opnieuw af maar krijgt de
       eerste verzilvering terug, met het bonnummer dat daarbij hoorde. */
    const k = await cadeaukaart.verzilver({ supplierCode: req.supplier.code,
      code: req.body.giftcardCode || req.body.gcCode || req.body.payCode,
      bedrag: total, actor: req.actor.name, viaBon: bonId, idem: req.body.idem });
    if (!k.ok) return { status: k.status, error: k.error };
    if (k.herhaald && k.verzilvering && k.verzilvering.viaBon) bonId = k.verzilvering.viaBon;
    const al = (db.data.posSales[req.supplier.code] || []).find(b => b && b.id === bonId);
    if (al) return { ok: true, sale: al, betaler: null };
    kaartId = k.kaart.id;
    kaartRest = k.kaart.saldo;
  }
  const sale = {
    id: bonId,
    bon: pickupCode(),
    actor: req.actor.name,
    // welke kassa van de zaak dit was (de schermnaam, bv. "Kassa bar")
    kassa: req.body.kassa ? String(req.body.kassa).slice(0, 40) : null,
    // korting op de bon (al in het totaal verrekend), met de reden erbij
    korting: req.body.korting && Number(req.body.korting.bedrag) > 0
      ? { bedrag: Math.round(Number(req.body.korting.bedrag) * 100) / 100, reden: String(req.body.korting.reden || '').slice(0, 80) } : null,
    desc: String(req.body.desc || '').slice(0, 140),
    room: req.body.room ? String(req.body.room).slice(0, 60) : null,
    /* de kaart bij haar id en nooit bij haar code: een bon wordt getoond, gedeeld
       en bewaard, en een code erop is de code op schijf */
    items, total, method, betaler, luchtzijde, kaartId, gcRest: kaartRest,
    betaaldienstKosten: betaaldienstKosten || null,
    /* EEN BON UIT DE OFFLINE-WACHTRIJ DRAAGT ZIJN EIGEN MOMENT, maar bepaalt er
       niets mee. `at` blijft de tijd van AANKOMST, want dat is de tijd die de
       server zelf heeft gezien; `offlineVanaf` is wat de kassa erover zegt.
       Andersom zou de client de datum van de omzet kunnen kiezen, en dat is
       precies de knop waarmee je een dagrapport verschuift. Alleen als sein,
       nooit als bron. */
    offlineVanaf: req.body.offlineVanaf ? String(req.body.offlineVanaf).slice(0, 30) : null,
    at: require('../../../lib/klok').datum().toISOString()
  };
  const list = db.data.posSales[req.supplier.code] = (db.data.posSales[req.supplier.code] || []);
  list.unshift(sale);
  db.data.posSales[req.supplier.code] = list.slice(0, 300);
  save();
  // het keukenbrein boekt de ingredienten van de bon af via de recepten
  try { kern.keuken.boekVerkoopAf(req.supplier, items || [], 'kassa (' + req.actor.name + ')'); } catch (e) {}
  logActivity(req.supplier.code, req.actor, 'rekende € ' + total + ' af (' + method + (sale.room ? ', ' + sale.room : '') + ')');
  sseToSupplier(req.supplier.code, 'sync', { scope: 'pos' });
  // automatische factuur voor beide partijen; de koper wordt gekoppeld als er een
  // RTG-codenaam bij de betaling zat, anders krijgt alleen de zaak de bon.
  const factuurRegels = items && items.length
    ? items.map(i => ({ omschrijving: i.name || 'Artikel', aantal: i.qty, stuk: i.price || (total / items.reduce((n, x) => n + x.qty, 0)) }))
    : [{ omschrijving: sale.desc || 'Verkoop', aantal: 1, stuk: total }];
  // Alleen een nieuwe verkoop levert een opdracht op. Nummering begint pas
  // buiten deze bundel, nadat bon, geld en idem samen zijn bevestigd.
  factuurOpdracht = { supplierCode: req.supplier.code, supplierNaam: req.supplier.name,
    codenaam: req.body.codenaam || betaler, koper: { naam: req.body.codenaam || betaler || sale.room || 'Kasklant' },
    regels: factuurRegels, methode: method, ref: sale.id };
  return { ok: true, sale, betaler };
 });
 if (antwoord && antwoord.error) return res.status(antwoord.status || 400).json({ error: antwoord.error });
 if (!antwoord?.ok) return res.json(antwoord);
 // Een replay bewijst de bon, niet haar latere factuur. Zonder bestaande
 // factuurontvangst starten we geen tweede poging of herstel op basis van ref.
 const factuur = factuurOpdracht ? await factuurVoorLid(factuurOpdracht) : {
   factuurOpen: true, factuur: null, waarschuwing: 'De verkoop is verwerkt. De factuurstatus is niet bevestigd.'
 };
 res.json({ ...antwoord, ...factuur });
});

};
