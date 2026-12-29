/* Shared-assets (deelmodule): geld terug naar een lid, langs de wachtlijst of via
   een terugkoop. Eigen bestand omdat hier een regel geldt die nergens anders
   speelt: niets verhuist en niets heet betaald voordat RTG Pay heeft betaald.
   Krijgt de gedeelde context een keer bij het opstarten vanuit kern/assets.js. */
'use strict';
const UIT_MAX = 5000; // euro per boeking, kern/pay/stand.js#MAX_CENTEN

module.exports = (ctx) => {
  const { db, save, vastleggen, crypto, schoon, notify, pay, TERUGKOOP_VENSTER_DAGEN,
    OVERDRACHT_FEE_PCT, netjes, nu, lijsten, objectVan, ticketWaarde, kasAdd } = ctx;
  const loopt = new Set(); // tickets waarvan de overdracht op de betaling wacht

  /* Uitstappen (alleen de Asset-smaak), langs de trap:
     1. wachtlijst-koper aanwezig -> directe overdracht (verkoper ontvangt de
        ticketwaarde, koper betaalt ticketwaarde + 5% naar de poolkas);
     2. anders een terugkoopverzoek: RTG-kantoor betaalt uiterlijk binnen
        dertig dagen uit via een Tik, uit de poolkas. */
  async function assetUitstap(sess, codenaam, ticketIdIn) {
    lijsten();
    const t = db.data.assetTickets.find(x => x.id === String(ticketIdIn || '') && x.key === sess.key && x.status === 'actief');
    if (!t) return { status: 404, error: 'Ticket niet gevonden.' };
    if (loopt.has(t.id)) return { status: 409, error: 'Voor dit ticket loopt al een overdracht. Kijk zo nog eens.' };
    if (t.smaak !== 'asset') return { status: 400, error: 'Access-tickets hebben geen restwaarde; ze lopen gewoon af. Binnen de bedenktijd kunt u wel herroepen.' };
    const a = objectVan(t.assetId);
    const waarde = ticketWaarde(a);
    const wi = db.data.assetWachtlijst.findIndex(w => w.assetId === a.id && w.key !== sess.key);
    if (wi >= 0) {
      /* trap 1: de wachtlijst neemt over, maar alleen als het geld er echt is. Het
         ticket verhuisde hier eerst en de betaling mocht daarna stil mislukken: de
         koper had het dan gratis en de verkoper kreeg niets. Lukt het niet, dan
         blijft de wachtende staan en wordt het gewoon trap 2. */
      const koper = db.data.assetWachtlijst[wi], fee = netjes(waarde * OVERDRACHT_FEE_PCT);
      const betaal = async (f, wat) => { try { return await f(wat); } catch (e) { return { error: e.message }; } };
      const slot = t.id + '-' + koper.id;
      loopt.add(t.id);
      const erin = await betaal(pay.huisIn, { vanCodenaam: koper.codenaam, centen: (waarde + fee) * 100, oms: 'Overname Asset-ticket ' + a.naam + ' (incl. ' + Math.round(OVERDRACHT_FEE_PCT * 100) + '% overdracht)', idem: 'overname-' + slot });
      const eruit = erin && erin.ok && await betaal(pay.huisUit, { aanCodenaam: codenaam, centen: waarde * 100, oms: 'Verkoop Asset-ticket ' + a.naam + ' via de wachtlijst', idem: 'uitstap-' + slot });
      if (erin && erin.ok && !(eruit && eruit.ok)) await betaal(pay.huisUit, { aanCodenaam: koper.codenaam, centen: (waarde + fee) * 100, oms: 'Overname Asset-ticket ging niet door', idem: 'overname-terug-' + slot });
      loopt.delete(t.id);
      if (eruit && eruit.ok) {
        const t = db.data.assetTickets.find(x => x.id === String(ticketIdIn)); // na het wachten opnieuw gelezen
        db.data.assetWachtlijst = db.data.assetWachtlijst.filter(w => w.id !== koper.id);
        t.key = koper.key; t.codenaam = koper.codenaam; t.tier = koper.tier;
        t.akkoord = nu(); t.at = nu(); // nieuwe eigenaar, nieuwe bedenktijd
        kasAdd(a.id, fee * 100);
        save();
        notify(sess.key, { icon: 'betalen', title: 'Verkocht via de wachtlijst', body: a.naam + ': de Tik van € ' + waarde + ' staat in uw tegoed.', scope: 'assets' });
        notify(koper.key, { icon: a.icon, title: 'U bent aan de beurt: ' + a.naam, body: 'Het Asset-ticket is van u (€ ' + waarde + ' + € ' + fee + ' overdracht). Restlooptijd tot ' + t.vervaltOp + '.', scope: 'assets' });
        return { ok: true, soort: 'overdracht', waarde, naar: koper.codenaam };
      }
    }
    // trap 2: terugkoop door RTG, uitbetaling binnen het venster door het kantoor
    const uiterlijk = new Date(Date.now() + TERUGKOOP_VENSTER_DAGEN * 86400000).toISOString().slice(0, 10);
    db.data.assetTickets.find(x => x.id === t.id).status = 'uitstap-aangevraagd';
    const v = { id: crypto.randomBytes(4).toString('hex'), ticketId: t.id, assetId: a.id, assetNaam: a.naam, key: sess.key, codenaam: schoon(codenaam, 40), waarde, at: nu(), uiterlijk, status: 'aangevraagd' };
    db.data.assetTerugkoop.unshift(v);
    db.data.assetTerugkoop = db.data.assetTerugkoop.slice(0, 50000);
    save();
    notify(sess.key, { icon: 'agenda', title: 'Terugkoop aangevraagd: ' + a.naam, body: 'Er staat nu geen koper op de wachtlijst; RTG koopt terug en betaalt u uiterlijk ' + uiterlijk + ' € ' + waarde + ' uit.', scope: 'assets' });
    return { ok: true, soort: 'terugkoop-aangevraagd', waarde, uiterlijk, verzoek: v };
  }

  // een terugkoop uitbetalen: de Tik gaat eruit, het ticket valt terug in de pool
  async function assetTerugkoopUit(verzoekIdIn, wie) {
    lijsten();
    const v = db.data.assetTerugkoop.find(x => x.id === String(verzoekIdIn || '') && x.status === 'aangevraagd');
    if (!v) return { status: 404, error: 'Terugkoopverzoek niet gevonden (of al uitbetaald).' };
    /* EERST BETALEN, DAN PAS "UITBETAALD". Dit stond andersom, met een lege catch
       om de betaling: een ticket van 20.000 euro heette uitbetaald terwijl RTG Pay
       hem weigerde (hooguit 5.000 per boeking) en het lid nul euro kreeg. De
       idem-sleutel maakt een tweede tik veilig. */
    let b;
    try { b = await pay.huisUit({ aanCodenaam: v.codenaam, centen: v.waarde * 100, oms: 'Terugkoop ' + v.assetNaam + ' (RTG Asset)', idem: 'terugkoop-' + v.id }); }
    catch (e) { b = { error: e.message }; }
    if (!b || !b.ok) {
      return { status: 409, error: 'Niet uitbetaald; het verzoek blijft open. ' + (v.waarde > UIT_MAX
        ? 'RTG Pay boekt hooguit € ' + UIT_MAX + ' per keer en dit is € ' + v.waarde + '.' : (b && b.error) || 'RTG Pay gaf geen antwoord.') };
    }
    // na het wachten opnieuw lezen: een gelijktijdige tik of een ververste werkkopie kan eerst zijn geweest
    let was = false;
    const boek = () => {
      const v = db.data.assetTerugkoop.find(x => x.id === String(verzoekIdIn));
      if (!v) throw new Error('Het betaalde terugkoopverzoek ontbreekt bij de vastlegging.');
      if (v.status !== 'aangevraagd') { was = true; return; }
      const t = db.data.assetTickets.find(x => x.id === v.ticketId);
      v.status = 'uitbetaald'; v.uitbetaaldAt = nu(); v.door = schoon(wie, 40) || 'RTG-kantoor';
      if (t) { t.status = 'uitgestapt'; t.uitstap = { waarde: v.waarde, at: nu(), soort: 'terugkoop' }; }
      kasAdd(v.assetId, -v.waarde * 100);
    };
    if (vastleggen) { const mis = await vastleggen(boek); if (mis) return mis; } else { boek(); save(); }
    if (was) return { ok: true, herhaald: true, waarde: v.waarde };
    notify(v.key, { icon: 'betalen', title: 'Terugkoop uitbetaald: ' + v.assetNaam, body: 'De Tik van € ' + v.waarde + ' staat in uw tegoed. Het ticket is terug in de pool.', scope: 'assets' });
    return { ok: true, waarde: v.waarde, verzoek: db.data.assetTerugkoop.find(x => x.id === v.id) };
  }

  return { assetUitstap, assetTerugkoopUit };
};
