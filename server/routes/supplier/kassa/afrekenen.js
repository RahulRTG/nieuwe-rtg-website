/* Kassa (deelmodule): het afrekenen -- uitchecken per kamer of tafel, met
   splitsen. Krijgt de gedeelde kern een keer bij het opstarten vanuit
   routes/supplier/kassa.js.

   DE CADEAUKAARTEN STONDEN HIER OOK, en zijn eruit gehaald: dit bestand zat
   met 9642 bytes vlak onder de tienkilobyte-grens (npm run keuring, meter
   keuringOmvang) en het deed twee dingen. Verkopen en innen van kaarten woont
   nu in ./cadeaukaart.js, naast de regel die ze delen (./kaart.js). */
/* `herhaling` komt sinds main's idempotentieronde als tweede argument mee:
   het uitchecken staat binnen eenmalig() (zie kern/kassa/herhaling.js). */
module.exports = (kern, herhaling) => {
  const { app, db, facturatie, pickupCode, supplierAuth, pay } = kern;
  const kassabon = require('../../../kern/kassa/betaalbon')(kern);
  // dezelfde factuurroutine als de app-kant; zie kern/lidacties/factuur.js
  const { maakFactuurVoorLid, regelsVanItems } = require('../../../kern/lidacties/factuur');
  const { isDubbel } = require('../../../kern/kassa/bonzinnen');
  const { nuVast } = require('../../../db/blijvend'), { bewerkCollectie } = require('../../../db');
  const factuurVoorLid = maakFactuurVoorLid(facturatie);
/* Dezelfde herhalingslaag als de verkoop hiernaast: uitchecken sluit lasten
   EN maakt een bon, dus een tweede aankomst van hetzelfde verzoek zou een
   tweede bon geven op lasten die al gesloten zijn. Zie kern/kassa/herhaling.js. */
app.post('/api/supplier/pos/checkout', supplierAuth, async (req, res) => {
 const room = String(req.body.room || '').slice(0, 60);
 const method = ['rtgpay', 'contant'].includes(req.body.method) ? req.body.method : 'contant';
 const id = kassabon.nummer('checkout', req.supplier.code, method === 'rtgpay' ? herhaling.sleutelVan(req.body) : null);
 const antwoord = await kassabon.metBon(req.supplier, { contant: method === 'contant' }, () => herhaling.eenmaligVast('checkout', req.supplier.code, req.body, async () => {
  // deze betaling kreeg haar bon intussen van een collega die dezelfde rekening opende
  const al = kassabon.metNummer(req.supplier.code, id);
  if (al) return { ok: true, sale: al, betaler: al.betaler, herhaald: true };
  const open = kassabon.open(req.supplier.code, room);
  /* Sloot een collega de rekening terwijl deze betaling liep, dan is zij er wel: zij krijgt haar bon, en die zegt dat er
     dubbel betaald is. */
  if (!open.length) return kassabon.eigenBetaling(req.supplier.code, id) || { status: 404, error: 'Geen open rekening voor deze kamer of tafel.' };
  const posten = open.map(s => s.id), betaald = kassabon.alBetaald(req.supplier.code, posten, id);
  if (betaald) return betaald;
  let total = 0;
  for (const s of open) total += s.total;
  // wat de gast vooraf voor deze tafel betaalde gaat eraf, en ligt vast voor er geld beweegt (kern/ervaring/tafel-verrekenen.js)
  const vooraf = kern.reserveringUitzondering?.geld.pakTegoed(req.supplier.code, open[0].method === 'tafel' ? room : null, Math.round(total * 100), id) || { centen: 0, los() {} };
  if (vooraf.weigering) return vooraf.weigering;
  const restCenten = Math.round(total * 100) - vooraf.centen, innen = method === 'rtgpay' && restCenten > 0;
  if (vooraf.centen && innen) await nuVast(bewerkCollectie, { reserveringen: 'lijst' }, null, 'vooraf:' + id);
  const sale = {
    id,
    bon: pickupCode(),
    actor: req.actor.name,
    desc: (open[0].method === 'tafel' ? 'Rekening ' : 'Check-out ') + room + ' (' + open.length + ' post(en))',
    room, items: null, total, method, betaler: null, betaaldienstKosten: null,
    at: require('../../../lib/klok').datum().toISOString()
  };
  if (vooraf.centen && restCenten > 0) Object.assign(sale, { total: restCenten / 100, voorafDeel: { centen: vooraf.centen, id: kassabon.nummer('vooraf', req.supplier.code, id), bon: pickupCode() } });
  else if (vooraf.centen) Object.assign(sale, { method: 'rtgpay', vooraf: true, desc: 'Aanbetaling tafel ' + room });
  // eerst het geld (bij RTG Pay via de betaalcode), dan pas de lasten sluiten
  if (innen) {
    const p = await kassabon.innen(req.supplier, { sale, posten }, { code: req.body.payCode, idem: req.body.idem,
      oms: 'Check-out ' + room + ', ' + req.supplier.name, bonStaat: tekst => { req.bijOpslagfout = tekst; } });
    // alleen een echte weigering laat het los; bestaat er al een betaling voor deze bon, dan hoort het daarbij
    if (p && p.error) vooraf.los();
    if (p) return p;
  }
  const dubbel = kassabon.zet(req.supplier, sale, posten, req.actor);
  await kassabon.verreken(req.supplier, sale, dubbel);
  return { ok: true, sale, betaler: sale.betaler, ...dubbel, ...(vooraf.centen ? { voorafCenten: vooraf.centen, restCenten } : {}), ...await splits(req, sale) };
 }));
 if (antwoord && antwoord.error) return res.status(antwoord.status || 400).json({ error: antwoord.error });
 // de bon van een EERDERE betaling (een andere klant, een andere sleutel) splitst dit verzoek niet
 res.json('splitsFout' in antwoord ? antwoord : { ...antwoord, ...await splits(req, antwoord.sale, antwoord.sale.id === id) });
});

/* Splitsen vanaf de rekening: de betaler rekent het geheel af met RTG Pay
   en de tafelgenoten krijgen meteen een Klompje voor hun deel, uit naam
   van de betaler. Ketst het splitsen af (onbekende codenaam), dan blijft
   de betaling gewoon staan en komt de reden mee terug. Een rekening wordt
   een keer gesplitst: de sleutel is het nummer van haar bon. */
async function splits(req, sale, eigen = true) {
  const met = Array.isArray(req.body.splitsMet) ? req.body.splitsMet.filter(x => typeof x === 'string' && x.trim()).slice(0, 10) : [];
  if (!sale.betaler || !met.length) return { gesplitst: null, splitsFout: null };
  // wat terug moet, of wat van een eerdere klant was, vraagt niemand aan zijn tafelgenoten
  const niet = isDubbel(sale) ? 'deze rekening was al betaald, dus dit geld gaat terug.' : eigen ? null : 'dit is de bon van een betaling die er al was.';
  if (niet) return { gesplitst: null, splitsFout: 'Niet gesplitst: ' + niet };
  const v = await pay.verzoekMaak({ van: sale.betaler, aan: met, totaalCenten: Math.round(sale.total * 100),
    oms: 'Rekening ' + sale.room + ', ' + req.supplier.name, splitsMetMij: true, idem: 'kassabon:' + sale.id });
  return v.error ? { gesplitst: null, splitsFout: v.error } : { gesplitst: { vrienden: met.length, perPersoon: v.perPersoon }, splitsFout: null };
}

/* Houd de opslagdeur in deze bestaande kassamodule. De tafelticketworkflow
   krijgt alleen de twee operaties die zij nodig heeft en wordt daarmee geen
   tweede rechtstreekse schrijver in db.data. */
require('./tafelticket-afrekenen')(kern, { factuurVoorLid, regelsVanItems }, {
  posSalesVan(code) {
    return db.data.posSales[code] = (db.data.posSales[code] || []);
  },
  bewaarPosSales(code, lijst) { db.data.posSales[code] = lijst; }
});

};
