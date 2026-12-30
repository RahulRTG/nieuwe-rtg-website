/* Shared-assets (deelmodule): hertaxatie, het kantooroverzicht, en de service-fees.
   Krijgt de gedeelde context een keer bij het opstarten vanuit kern/assets.js. */
const tijdzone = require('../tijdzone');
module.exports = (ctx) => {
  const { vastleggen, db, save, schoon, notify, pay, ONDERHOUD_DAGEN, nu, lijsten, objectVan, ticketWaarde,
    prijsAccessVan, prijsAssetVan, serviceFeeVan, actieveVan, bezetVan, kasAdd } = ctx;
  // uitbetalen of afwijzen staat in ./terugkoop.js; de opslag blijft hier
  const { regel, ...terugkoop } = require('./terugkoop')(ctx, {
    verzoekVan: id => { lijsten(); return db.data.assetTerugkoop.find(x => x.id === String(id || '')); },
    ticketVan: id => { lijsten(); return db.data.assetTickets.find(x => x.id === id); } });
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
          terugkoopOpen: db.data.assetTerugkoop.filter(v => v.assetId === a.id && v.status === 'aangevraagd').map(regel),
          taxatie: a.taxatie ? { door: a.taxatie.door, at: a.taxatie.at, vorige: a.taxatie.vorige } : null,
          // wat er dit jaar nog te verhuren valt: 365 minus geboekt minus onderhoud
          restdagen: Math.max(0, 365 - geboekt - ONDERHOUD_DAGEN)
        };
      })
    };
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

  return { assetHertaxeer, assetKantoor, ...terugkoop, assetFeesInnen };
};
