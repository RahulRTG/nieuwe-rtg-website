/* Shared-assets (deelmodule): DE OVERNAME VIA DE WACHTLIJST, heen en terug.

   Heen: de wachtende neemt een ticket alleen over als het geld er echt is. Het
   ticket verhuisde ooit eerst, en de betaling mocht daarna stil mislukken.

   Terug: wie overneemt krijgt een nieuwe bedenktijd, en betaalde aan de
   voorganger. Het ticket droeg na de overname nog de betaling van de EERSTE
   koper: bij een herroeping ging de koopsom dus naar diens bank, en kreeg de
   overnemer niets. Een overgenomen ticket draagt nu zijn eigen betaling
   (`overname`), en alleen die gaat terug, naar wie haar deed.

   Bezit geen opslag: de tickets en de wachtlijst komen via ./gebruik.js. */
'use strict';
module.exports = (ctx, { ticketVan, wachtlijst, zetWachtlijst }) => {
  const { save, notify, pay, OVERDRACHT_FEE_PCT, netjes, nu, objectVan, ticketWaarde, kasAdd } = ctx;
  const loopt = new Set(); // tickets waarvan de overdracht of de herroeping op de betaling wacht
  const bezig = id => loopt.has(id);
  const betaal = async (f, wat) => { try { return await f(wat); } catch (e) { return { error: e.message }; } };

  // Een overdracht, of null als er geen koper is of het geld niet bewoog.
  async function neemOver(sess, codenaam, ticket) {
    const a = objectVan(ticket.assetId), waarde = ticketWaarde(a), id = ticket.id;
    const koper = wachtlijst().find(w => w.assetId === a.id && w.key !== sess.key);
    if (!koper) return null;
    const fee = netjes(waarde * OVERDRACHT_FEE_PCT), centen = (waarde + fee) * 100, slot = id + '-' + koper.id;
    loopt.add(id);
    let klaar = false;
    try {
      const erin = await betaal(pay.huisIn, { vanCodenaam: koper.codenaam, centen, oms: 'Overname Asset-ticket ' + a.naam + ' (incl. ' + Math.round(OVERDRACHT_FEE_PCT * 100) + '% overdracht)', idem: 'overname-' + slot });
      if (!erin || !erin.ok) return null;
      const eruit = await betaal(pay.huisUit, { aanCodenaam: codenaam, centen: waarde * 100, oms: 'Verkoop Asset-ticket ' + a.naam + ' via de wachtlijst', idem: 'uitstap-' + slot });
      klaar = !!(eruit && eruit.ok);
      if (!klaar) await betaal(pay.huisUit, { aanCodenaam: koper.codenaam, centen, oms: 'Overname Asset-ticket ging niet door', idem: 'overname-terug-' + slot });
    } finally { loopt.delete(id); }
    if (!klaar) return null;
    const t = ticketVan(id); // na het wachten opnieuw gelezen
    zetWachtlijst(wachtlijst().filter(w => w.id !== koper.id));
    t.key = koper.key; t.codenaam = koper.codenaam; t.tier = koper.tier;
    t.akkoord = nu(); t.at = nu(); // nieuwe eigenaar, nieuwe bedenktijd
    t.prijs = waarde + fee;
    t.betalingId = null; // die hoort bij de voorganger
    t.overname = { slot, centen, feeCenten: fee * 100, at: nu() };
    kasAdd(a.id, fee * 100);
    save();
    notify(sess.key, { icon: 'betalen', title: 'Verkocht via de wachtlijst', body: a.naam + ': de Tik van € ' + waarde + ' staat in uw tegoed.', scope: 'assets' });
    notify(koper.key, { icon: a.icon, title: 'U bent aan de beurt: ' + a.naam, body: 'Het Asset-ticket is van u (€ ' + waarde + ' + € ' + fee + ' overdracht). Restlooptijd tot ' + t.vervaltOp + '.', scope: 'assets' });
    return { ok: true, soort: 'overdracht', waarde, naar: koper.codenaam };
  }

  // Binnen de bedenktijd (dat toetst ./aanvraag-betaal.js): precies wat de overnemer betaalde.
  async function herroepOvername(ticket) {
    const { id, assetNaam, codenaam, overname } = ticket;
    if (loopt.has(id)) return { status: 409, error: 'Voor dit ticket loopt al een terugbetaling. Kijk zo nog eens.' };
    loopt.add(id);
    let r;
    try {
      r = await betaal(pay.huisUit, { aanCodenaam: codenaam, centen: overname.centen, oms: 'Herroeping overname ' + assetNaam,
        idem: 'overname-herroep-' + overname.slot, afwikkeling: 'herroeping van een overname: het lid krijgt terug wat het betaalde' });
    } finally { loopt.delete(id); }
    if (!r || !r.ok) return { status: 409, error: 'De terugbetaling is niet gelukt: ' + ((r && r.error) || 'geen antwoord.') + ' Uw ticket blijft staan.' };
    const t = ticketVan(id), terug = overname.centen / 100;
    if (t.status === 'actief') {
      t.status = 'herroepen'; t.uitstap = { waarde: terug, at: nu(), soort: 'herroeping' };
      kasAdd(t.assetId, -overname.feeCenten);
      save();
    }
    return { ok: true, terug, ticket: t, let: 'De koopsom van € ' + terug + ' is terugbetaald in uw tegoed.' };
  }

  return { bezig, neemOver, herroepOvername };
};
