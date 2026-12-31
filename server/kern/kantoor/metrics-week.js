/* De backoffice-laag, deelbestand "metrics-week": de weektrend en de dagcijfers
   van het live-overzicht (transactievolume van zaken, de afdracht aan de
   RTFoundation en de munt-ontvangsten). Afgesplitst van ./metrics.js toen de
   groepspoort erbij kwam (besluit van de eigenaar, 25 september 2026) en dat
   bestand tegen de omvangsgrens aan liep. Het raakt de opslag NIET zelf: de drie
   collecties komen als lezers uit ./metrics.js, dat al een deur naar de opslag is. */
const { TE_KLEINE_GROEP, KLASSEN } = require('../bedrijfsmaat/poort');
const ZAKEN_GRENS = KLASSEN.zaken.grens;
// het overzicht van RTG zelf, over alle zaken: de kalenderdag van het huis
const tijdzone = require('../tijdzone');
// Het label benoemt de kalenderdatum; één formatter voorkomt zeven nieuwe
// Intl-formatters per overzicht. UTC houdt het label los van de serverzone.
const weeklabel = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', timeZone: 'UTC' });

module.exports = ({ invoices, fondsAfdrachten, muntOntvangsten }) => {
  // de weektrend en de dagcijfers, plus foundation-afdracht en munt-ontvangsten
  function weekEnStats(betaaldeOrders, betaaldeRitten, live, nu) {
    /* De groepspoort (bedrijfsmaat/poort.js, besluit 25 sept 2026): een totaal
       over minder dan vijf zaken is de omzet van een aanwijsbare zaak. Dan geen
       bedrag en geen aantal, en geen nul. De lijst per zaak blijft (mens op naam). */
    const zaakVan = (x) => x.supplierCode || null;
    const dicht = (dag) => Object.assign(dag, { omzet: null, aantal: null, stand: TE_KLEINE_GROEP, grens: ZAKEN_GRENS });
    const vandaag = tijdzone.datumIn(nu);
    const dagen = new Map(Array.from({ length: 7 }, (_, i) =>
      [tijdzone.plusDagen(vandaag, i - 6), { orders: [], ritten: [] }]));
    // Bereken alleen de acht echte huis-middernachten. Een huisdag kan bij de
    // zomer-/wintertijd 23 of 25 uur duren. Bedragen en bronrijen blijven vers;
    // er is geen cache per transactietijd die bij grote collecties gaat verdringen.
    const vakken = [...dagen.entries()].map(([datum, inhoud]) => ({
      vanaf: tijdzone.middernacht(datum).getTime(), inhoud
    }));
    const tot = tijdzone.middernacht(tijdzone.plusDagen(vandaag, 1)).getTime();
    const vakVan = t => {
      if (t == null || t === '') return null;
      const ms = new Date(t).getTime();
      if (!Number.isFinite(ms) || ms < vakken[0].vanaf || ms >= tot) return null;
      for (let i = vakken.length - 1; i >= 0; i--) if (ms >= vakken[i].vanaf) return vakken[i].inhoud;
      return null;
    };
    for (const o of betaaldeOrders) vakVan(o.paidAt || o.at)?.orders.push(o);
    for (const r of betaaldeRitten) vakVan(r.paidAt || r.at)?.ritten.push(r);
    const week = [];
    const zakenWeek = new Set();
    for (const [d, { orders: dagOrders, ritten: dagRitten }] of dagen) {
      const zaken = new Set(dagOrders.concat(dagRitten).map(zaakVan).filter(Boolean));
      zaken.forEach(z => zakenWeek.add(z));
      const dag = {
        date: d,
        label: weeklabel.format(new Date(d + 'T12:00:00Z')),
        omzet: dagOrders.reduce((s2, o) => s2 + (o.total || 0), 0) + dagRitten.reduce((s2, r) => s2 + (r.quote || 0), 0),
        aantal: dagOrders.length + dagRitten.length
      };
      week.push(zaken.size > 0 && zaken.size < ZAKEN_GRENS ? dicht(dag) : dag);
    }
    // De RTFoundation krijgt 30% van de abonnementsbijdragen (ex btw); RTG
    // verdient niets aan boekingen, dus die tellen hier niet mee.
    const fonds = invoices()
      .filter(i => (i.status === 'paid' || i.status === 'betaald') && /lidmaatschap|jaarbijdrage|maandbijdrage/i.test(i.desc || ''))
      .reduce((s2, i) => s2 + Math.round((i.bijdrage || 0) / 1.21 * 0.3), 0);
    // Het echte afdracht-grootboek (kern/fonds.js boekt hier per betaling).
    const afdrachten = Array.isArray(fondsAfdrachten()) ? fondsAfdrachten() : [];
    let afTotaal = 0, afTeStorten = 0, afIngepland = 0, afGestort = 0;
    for (const a of afdrachten) {
      const c = a.centen || 0;
      afTotaal += c;
      if (a.status === 'gestort') afGestort += c;
      else if (a.status === 'ingepland') afIngepland += c;
      else afTeStorten += c;
    }
    const fondsAfdracht = {
      aantal: afdrachten.length,
      totaal: Math.round(afTotaal) / 100,
      teStorten: Math.round(afTeStorten) / 100,
      ingepland: Math.round(afIngepland) / 100,
      gestort: Math.round(afGestort) / 100,
      iban: (process.env.RTF_IBAN || '').trim(),
      begunstigde: (process.env.RTF_BEGUNSTIGDE || 'Stichting RTFoundation').trim()
    };
    // Munt-ontvangsten (crypto meteen omgezet naar euro).
    const muntRijen = Array.isArray(muntOntvangsten()) ? muntOntvangsten() : [];
    let muntEuroCenten = 0, muntWacht = 0;
    for (const r of muntRijen) {
      if (r.status === 'ontvangen') muntEuroCenten += (r.settledEuroCenten || r.euroCenten || 0);
      else muntWacht++;
    }
    const muntOntvangst = {
      aan: process.env.MUNT_AAN === '1',
      aantal: muntRijen.length, wacht: muntWacht,
      ontvangen: Math.round(muntEuroCenten) / 100
    };
    const weekDicht = zakenWeek.size > 0 && zakenWeek.size < ZAKEN_GRENS;
    const stats = {
      omzetVandaag: week[6].omzet, aantalVandaag: week[6].aantal,
      omzetWeek: weekDicht || week.some(d => d.omzet == null) ? null : week.reduce((s2, d) => s2 + d.omzet, 0),
      omzetStand: weekDicht || week.some(d => d.omzet == null) ? TE_KLEINE_GROEP : null, omzetGrens: ZAKEN_GRENS,
      foundation: fonds, fondsAfdracht, muntOntvangst, liveNu: live.length
    };
    return { week, stats };
  }

  return { weekEnStats };
};
