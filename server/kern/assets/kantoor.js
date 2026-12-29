/* Shared-assets (deelmodule): hertaxatie, het kantooroverzicht, terugkoop uitbetalen en de service-fees.
   Krijgt de gedeelde context een keer bij het opstarten vanuit kern/assets.js. */
const tijdzone = require('../tijdzone');
const UIT_MAX = 5000; // euro per boeking, kern/pay/stand.js#MAX_CENTEN
module.exports = (ctx) => {
  const { db, save, vastleggen, crypto, schoon, notify, pay,
    TICKETS_PER_OBJECT, UREN_PER_TICKET, JAREN_GELDIG, BETALENDE_PASSEN, BEDENKTIJD_DAGEN,
    TERUGKOOP_VENSTER_DAGEN, SERVICE_FEE_PCT, OVERDRACHT_FEE_PCT, ONDERHOUD_DAGEN, PIEK_MAANDEN,
    ACCESS_FACTOR, ASSET_FACTOR, netjes,
    nu, vandaag, lijsten, objectVan, ticketWaarde, prijsAccessVan, prijsAssetVan, serviceFeeVan,
    actieveVan, bezetVan, magKopen, kasAdd, binnenBedenktijd } = ctx;
  function assetHertaxeer(assetIdIn, waardeIn, wie) {
    lijsten();
    const a = objectVan(assetIdIn);
    if (!a) return { status: 404, error: 'Object niet gevonden.' };
    const waarde = Math.round(Number(waardeIn));
    if (!(waarde >= 300000) || waarde > 1000000000) return { status: 400, error: 'Geef een taxatiewaarde tussen € 300.000 en € 1 miljard.' };
    const vorige = a.waarde;
    a.waarde = waarde;
    a.taxatie = { vorige, door: schoon(wie, 40) || 'RTG-kantoor', at: nu() };
    save();
    const leden = [...new Set(actieveVan(a.id).map(t => t.key))];
    const richting = waarde > vorige ? 'omhoog' : 'omlaag';
    for (const key of leden) {
      try { notify(key, { icon: a.icon, title: a.naam + ' is hertaxeerd', body: 'De ticketwaarde ging ' + richting + ' naar € ' + ticketWaarde(a) + '. Uw uitstapwaarde beweegt automatisch mee.', scope: 'assets' }); } catch (e) {}
    }
    return { ok: true, asset: { id: a.id, naam: a.naam, waarde: a.waarde, vorige, ticketWaarde: ticketWaarde(a), prijsAccess: prijsAccessVan(a), prijsAsset: prijsAssetVan(a) } };
  }

  /* ---- het kantoor: de pool besturen ---- */
  // het overzicht: verkoop, poolkas, wachtlijst, open terugkopen en de
  // restdagen die dit jaar extern verhuurd kunnen worden
  function assetKantoor() {
    lijsten();
    const jaar = String(tijdzone.jaarIn());
    return {
      ok: true,
      objecten: db.data.sharedAssets.map(a => {
        const bezet = bezetVan(a.id);
        const geboekt = db.data.assetGebruik.filter(g => g.assetId === a.id && g.datum.slice(0, 4) === jaar).length;
        return {
          id: a.id, naam: a.naam, icon: a.icon, waarde: a.waarde, ticketWaarde: ticketWaarde(a),
          verkocht: bezet.length, access: bezet.filter(t => t.smaak === 'access').length, asset: bezet.filter(t => t.smaak === 'asset').length,
          kas: Math.round((db.data.assetKas[a.id] || 0) / 100),
          wachtenden: db.data.assetWachtlijst.filter(w => w.assetId === a.id).length,
          terugkoopOpen: db.data.assetTerugkoop.filter(v => v.assetId === a.id && v.status === 'aangevraagd').map(v => ({ id: v.id, codenaam: v.codenaam, waarde: v.waarde, uiterlijk: v.uiterlijk })),
          // wat er dit jaar nog te verhuren valt: 365 minus geboekt minus onderhoud
          restdagen: Math.max(0, 365 - geboekt - ONDERHOUD_DAGEN)
        };
      })
    };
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
  // de jaarlijkse servicefee innen: per actief ticket een keer per jaar, naar de poolkas
  async function assetFeesInnen(wie) {
    lijsten();
    const jaar = tijdzone.jaarIn();
    let geind = 0, totaal = 0, mislukt = 0;
    let reden = null;
    for (const t of db.data.assetTickets) {
      if (t.status !== 'actief' || t.feeJaar === jaar) continue;
      const a = objectVan(t.assetId);
      if (!a) continue;
      const fee = serviceFeeVan(a);
      /* De uitkomst BEKIJKEN, niet alleen op een uitzondering wachten. De
         betaalkant gooit niet bij een zakelijke fout -- hij geeft { status,
         error } terug (404 onbekende ontvanger, 402 te weinig saldo). De
         try/catch eronder verantwoordde zich met "volgende ronde opnieuw",
         maar ving iets dat nooit gegooid werd: feeJaar werd gezet en de kas
         opgehoogd terwijl er geen cent verhuisde, en geind/totaal telden op.
         Alleen een echte overboeking telt nu als geind; de rest komt volgende
         ronde terug en staat in het antwoord. */
      let r = null;
      try { r = await pay.huisIn({ vanCodenaam: t.codenaam, centen: fee * 100, oms: 'Servicefee ' + jaar + ' ' + a.naam, idem: 'fee-' + t.id + '-' + jaar }); }
      catch (e) { r = { error: e.message }; }
      if (!r || !r.ok) { mislukt++; if (!reden && r && r.error) reden = r.error; continue; }
      /* GEIND EN AFGEVINKT HOREN SAMEN VAST TE STAAN.

         Hier stond `t.feeJaar = jaar; kasAdd(...)` los, met een `save()` na de
         hele lus. De BETALING erboven is duurzaam (kern/pay staat op de lijst
         van check.js regel 47), het merkteken was dat niet -- en dat is de
         gevaarlijkste helft van de twee. Gemeten in FAALPROEF.json: onder
         `schrijf-verloren` kwam /api/office/asset/fees terug met 200 en
         "geind: N" terwijl `feeJaar` en de kas verdwenen.

         Wat daar werkelijk misgaat is niet het getal maar de VOLGENDE ronde:
         met een verdwenen `feeJaar` wordt de fee opnieuw geprobeerd. De
         idem-sleutel (`fee-<ticket>-<jaar>`) houdt het LID dan schadeloos --
         hij wordt geen tweede keer afgeschreven -- maar `kasAdd` zou wel een
         tweede keer optellen. Eenmaal betaald, tweemaal geboekt.

         Per TICKET een commit en niet een aan het eind: de lus schrijft per
         ticket geld weg, en een commit die twintig tickets omvat laat bij een
         storing niet zien welke van de twintig wel betaald zijn. Een ticket
         dat niet vastgelegd kon worden telt als MISLUKT met de reden erbij --
         het geld is dan geind en het merkteken niet, en dat moet een mens
         zien, niet een teller verbergen. */
      let geboekt = false;
      const boekFee = () => {
        // De betaling kan hierboven hebben gewacht terwijl een andere ronde
        // dit ticketjaar al vastlegde. Herlees binnen de bestaande bundel;
        // betaal-idempotentie alleen voorkomt geen dubbele poolkasboeking.
        const actueel = db.data.assetTickets.find(x => x.id === t.id);
        if (!actueel) throw new Error('Het betaalde assetticket ontbreekt bij de vastlegging.');
        if (actueel.feeJaar === jaar) return;
        actueel.feeJaar = jaar;
        kasAdd(a.id, fee * 100);
        geboekt = true;
      };
      if (vastleggen) {
        const nietVast = await vastleggen(boekFee);
        if (nietVast) {
          mislukt++;
          if (!reden) reden = 'De fee is geind maar niet vastgelegd; de opslag bevestigde het niet. ' +
            'Draai deze ronde opnieuw: het lid wordt niet nog een keer afgeschreven (idem-sleutel).';
          continue;
        }
      } else {
        boekFee();
        save();
      }
      if (!geboekt) continue;
      geind++; totaal += fee;
    }
    return { ok: true, geind, totaal, mislukt, reden, door: schoon(wie, 40) || 'RTG-kantoor',
      /* Zonder vastlegger is `geind` een getal zonder duurzaamheidsbelofte, en
         dat hoort in het antwoord te staan in plaats van eruit te zien als de
         andere. */
      ...(vastleggen ? {} : { vastgelegd: false, waarom: 'deze opstelling heeft geen duurzame bundel' }) };
  }

  return { assetHertaxeer, assetKantoor, assetTerugkoopUit, assetFeesInnen };
};
