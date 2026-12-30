/* RTG Mall, deelbestand "bestellingen": ALLES WAT U LOPEN HEEFT, OP EEN PLEK.

   Dezelfde truc als ./aanbod.js, maar dan de andere kant op: waar de aanbodlaag
   uit tien domeinen EEN zoeklijst maakt, maakt dit uit elf domeinen EEN
   overzicht van wat er loopt. Een tafel bij de een, een klus bij de ander, een
   reis bij het reisbureau en een verblijf bij RTG Thuis stonden tot nu toe in
   vier schermen.

   ================== WAT DIT NADRUKKELIJK NIET IS ==================

   Dit is GEEN gezamenlijke afrekening. Er is bewust geen knop "betaal alles":
   achter deze regels zitten verschillende partijen met verschillende
   bevestigingen, en een enkele knop zou een belofte doen die niemand van hen
   heeft gegeven. Elke regel wijst naar het scherm van het domein dat hem
   werkelijk beheert; annuleren, betalen en wijzigen gebeuren daar.

   Er wordt hier dus ook NIETS geschreven. Geen status gezet, geen betaling
   gemarkeerd, geen annulering. Alleen lezen.

   ================== DRIE DINGEN DIE NIET MOGEN VERDWIJNEN ==================

   1. EEN KAPOTTE BRON. Valt een domein om, dan komt dat als `stuk` terug en
      niet als een korter lijstje. Een overzicht dat stilletjes een reis
      weglaat, is erger dan een overzicht dat zegt dat het de reizen niet kon
      ophalen (LAT-regel 5).
   2. EEN ONBEKENDE STATUS. De domeinen houden hun eigen statussen en die worden
      hier ONGEWIJZIGD getoond. Wat we niet herkennen valt in "loopt" -- met
      zijn eigen naam erbij, niet weggemoffeld onder een verzonnen label.
   3. BETAALD OF NIET. `betaald` komt uit de bron. Waar een bron dat niet
      bijhoudt staat er null, en dat is niet hetzelfde als false. */

const { stand } = require('../ervaring/afgerond');

const SOORT_LABEL = {
  order: 'Bestelling', boeking: 'Afspraak', ticket: 'Ticket',
  reservering: 'Tafel', reis: 'Reis', verblijf: 'Verblijf', ride: 'Rit', vracht: 'Zending',
  winkel: 'Bestelling', groothandel: 'Boodschappen', bezorging: 'Thuisbezorgd'
};

module.exports = (ctx) => {
  const { db } = ctx;
  const tekst = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 120);

  /* De gedeelde vorm. `bedrag` mag null zijn (een offerte zonder prijs, een
     tafel zonder aanbetaling) -- dat is iets anders dan nul. */
  function regel(o) {
    const soort = o.soort;
    return {
      id: tekst(o.id, 60), koopbaarIds: o.koopbaarIds || (o.delen || []).map(d => d.koopbaarId),
      delen: o.delen || [],   // de artikelen, waar iets terug kan (kern/commerce/retourlus.js)
      bron: o.bron, soort, soortLabel: SOORT_LABEL[soort] || soort,
      titel: tekst(o.titel, 140),
      aanbieder: tekst(o.aanbieder, 80) || 'RTG',
      aanbiederCode: o.aanbiederCode || null,
      status: tekst(o.status, 40),
      statusLabel: tekst(o.statusLabel || o.status, 60), reden: o.reden ? tekst(o.reden, 200) : null,
      kanAnnuleren: !!o.kanAnnuleren,   // alleen waar de Mall zelf de bestelling beheert
      stand: stand(soort, o.status),
      betaald: o.betaald == null ? null : !!o.betaald,
      bedrag: o.bedrag == null ? null : Math.round(Number(o.bedrag) * 100) / 100,
      valuta: 'EUR',
      wanneer: o.wanneer || null,
      at: o.at || null,
      // waar deze regel werkelijk wordt beheerd; hier gebeurt niets
      pagina: o.pagina
    };
  }

  const som = (items) => (items || []).reduce((s, i) => s + (Number(i.prijs || i.price || 0) * (Number(i.aantal || i.qty || 1))), 0);

  function bronOrders(key) {
    return (db.ordersVanKlant ? db.ordersVanKlant(key) : (db.data.orders || []).filter(o => o.customerKey === key))
      .map(o => regel({
        id: o.ref, koopbaarIds: ['eten:' + o.supplierCode], bron: 'horeca-winkel', soort: 'order',
        titel: (o.items || []).map(i => i.naam || i.name).filter(Boolean).slice(0, 3).join(', ') || 'Bestelling',
        aanbieder: o.supplierName, aanbiederCode: o.supplierCode,
        status: o.status, betaald: o.paid,
        bedrag: o.total != null ? o.total : som(o.items),
        at: o.at, pagina: '/apps/app.html#tab=terplaatse'
      }));
  }

  function bronBoekingen(key) {
    return (db.boekingenVanKlant ? db.boekingenVanKlant(key) : (db.data.boekingen || []).filter(b => b.customerKey === key))
      .map(b => regel({
        id: b.ref, koopbaarIds: b.service && b.service.id ? ['dienst:' + b.supplierCode + ':' + b.service.id] : [], bron: b.kind === 'ticket' ? 'tickets' : 'diensten',
        soort: b.kind === 'ticket' ? 'ticket' : 'boeking',
        titel: (b.service && b.service.name) || 'Afspraak',
        aanbieder: b.supplierName, aanbiederCode: b.supplierCode,
        status: b.status, betaald: b.paid,
        bedrag: typeof b.price === 'number' ? b.price : (b.price && b.price.totaal),
        wanneer: b.wanneer || (b.datum ? b.datum + (b.tijd ? ' ' + b.tijd : '') : null),
        at: b.at, pagina: '/apps/app.html#tab=terplaatse'
      }));
  }

  function bronReserveringen(key) {
    return (db.data.reserveringen || []).filter(r => r.customerKey === key).map(r => regel({
      id: r.id, koopbaarIds: ['eten:' + r.supplierCode], bron: 'foodcourt', soort: 'reservering',
      titel: r.personen + ' personen',
      aanbieder: r.supplierName, aanbiederCode: r.supplierCode,
      status: r.status,
      // een tafel kent geen betaling tenzij de zaak een aanbetaling vraagt
      betaald: r.aanbetaling ? !!r.aanbetaling.betaald : null,
      bedrag: r.aanbetaling ? (r.aanbetaling.centen || 0) / 100 : null,
      wanneer: r.datum + ' ' + r.tijd, at: r.at, pagina: '/apps/foodcourt.html'
    }));
  }

  function bronReizen(key) {
    // betaald is echt betaald: een volledig uitgevoerde teruggave haalt dat weer weg
    const terugVan = new Set((db.data.reisTeruggaven || []).filter(t => t && t.uitgevoerd && t.volledig).map(t => t.ref));
    return (db.data.reisAanvragen || []).filter(a => !a.keten && a.customerKey === key).map(a => regel({
      id: a.ref, koopbaarIds: ['reis:' + a.tripId], bron: 'reisbureau', soort: 'reis',
      titel: a.titel, aanbieder: 'RTG Reisbureau',
      status: a.status, betaald: !!a.betaald && !terugVan.has(a.ref),
      bedrag: a.prijs ? a.prijs.totaal : null,
      wanneer: a.vertrek || null, at: a.at, pagina: '/apps/reisbureau.html'
    }));
  }

  /* RTG Thuis houdt zijn boekingen op CODENAAM en niet op lidsleutel -- dat is
     geen slordigheid maar het privacy-ontwerp van dat domein. Zonder codenaam
     kunnen we dus niets vinden, en dan doen we ook niet alsof: de bron meldt
     zichzelf als overgeslagen in plaats van een lege lijst te leveren. */
  function bronThuis(key, codenaam) {
    if (!codenaam) { const e = new Error('zonder codenaam zijn verblijven niet op te zoeken'); e.overslaan = true; throw e; }
    const boekingen = db.data.thuisBoekingen || [];
    return boekingen.filter(b => b.gast === codenaam).map(b => regel({
      id: b.ref, koopbaarIds: ['thuis:' + b.huisId], bron: 'thuis', soort: 'verblijf',
      titel: b.titel, aanbieder: b.plaats || 'RTG Thuis',
      status: b.status, betaald: null,   // Thuis houdt geen betaling bij; dat is geen "nee"
      bedrag: b.prijsopbouw ? b.prijsopbouw.totaal : null,
      wanneer: b.van + ' t/m ' + b.tot, at: b.at || null,
      pagina: '/apps/thuis.html'
    }));
  }

  /* Een zending die dit lid met zijn volgcode koppelde (kern/vracht-ontvanger.js). Er
     staat geen bedrag: wat het vervoer kost, is tussen de afzender en de vervoerder. */
  function bronVracht(key) {
    const naam = code => ((db.data.suppliers || []).find(s => s.code === code) || {}).name || code;
    return Object.entries(db.data.vracht || {}).flatMap(([code, lijst]) => (Array.isArray(lijst) ? lijst : [])
      .filter(z => z && z.ontvanger && z.ontvanger.key === key).map(z => regel({
        id: z.ref, bron: 'vracht', soort: 'vracht', titel: z.inhoud, aanbieder: naam(code), aanbiederCode: code,
        status: z.status, wanneer: 'verwacht ' + z.eta, at: z.ontvanger.at, pagina: '/apps/mijnmall.html#vracht' })));
  }

  const BRONNEN = [
    ['horeca-winkel', bronOrders], ['diensten', bronBoekingen],
    ['foodcourt', bronReserveringen], ['reisbureau', bronReizen], ['thuis', bronThuis], ['vracht', bronVracht],
    ...require('./bestelbronnen')(ctx, regel)
  ];

  /* Alles van dit lid. Een bron die omvalt neemt de rest niet mee, maar
     verdwijnt ook niet: hij komt terug in `stuk` met zijn reden. */
  function mijn(key, codenaam) {
    const uit = [], stuk = [];
    for (const [naam, fn] of BRONNEN) {
      try { uit.push(...fn(key, codenaam)); }
      catch (e) {
        stuk.push({ bron: naam, fout: String((e && e.message) || e).slice(0, 200), overslaan: !!(e && e.overslaan) });
      }
    }
    uit.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    const perStand = (s) => uit.filter(r => r.stand === s);
    return {
      ok: true,
      bestellingen: uit,
      aantal: uit.length,
      loopt: perStand('loopt').length,
      klaar: perStand('klaar').length,
      afgezegd: perStand('afgezegd').length,
      bronnen: BRONNEN.map(b => b[0]),
      stuk,
      /* Deze twee zinnen zijn geen sier: zonder de eerste gaat iemand hier een
         betaalknop zoeken, en zonder de tweede denkt hij dat RTG partij is bij
         alle bronnen. */
      opmerking: 'Elke regel wordt beheerd door de partij die hem levert; annuleren, betalen en wijzigen gebeurt daar.',
      geenGezamenlijkeAfrekening: true
    };
  }

  const api = { mijn, BRONNEN: BRONNEN.map(b => b[0]) };
  ctx.bestellingen = api;
  return { mallBestellingen: api };
};

module.exports.SOORT_LABEL = SOORT_LABEL;
