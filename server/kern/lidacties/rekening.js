/* Lidacties (deelmodule): "De rekening" -- betalen na het eten.

   De zaak laat bestellingen achteraf lopen (betaalMoment 'achteraf'), en aan
   het eind van het bezoek vraagt het lid de rekening op. Alle openstaande,
   achteraf-lopende bonnen bij die zaak worden dan als een rekening opgeteld en
   in een keer afgerekend, met een fooi over het geheel. Aan-de-balie-bonnen
   tellen niet mee (die worden aan de kassa voldaan) en vooraf-bonnen evenmin
   (die zijn al bij het plaatsen betaald).

   Verbatim afgesplitst van bestellen.js zodat beide modules in de 5-10 KB-band
   blijven; de gedeelde context komt een keer bij het opstarten binnen. */

module.exports = (ctx) => {
  const { pay, liveCodename, findSupplier, ordersVanKlant, fooiUit, keuken, notifySupplier, sseToSupplier, sseToOffice, factuurVoorLid } = ctx;
  const { regelsVanItems } = require('./factuur');
  const { rekenAf, metBetaalslot } = require('./afrekenen')(ctx);

  function lopendeBonnen(session, code) {
    const s = findSupplier(code);
    if (!s) return { s: null, bonnen: [] };
    const bonnen = ordersVanKlant(session.key).filter(o =>
      o.supplierCode === s.code && !o.paid && o.betaalMoment === 'achteraf' && !o.aanBalie &&
      !['terugbetaald', 'geannuleerd', 'geweigerd'].includes(o.status));
    return { s, bonnen };
  }

  function rekeningVoor(session, body) {
    const { s, bonnen } = lopendeBonnen(session, body.supplierCode);
    if (!s) return { status: 404, error: 'Leverancier niet gevonden.' };
    const subtotaal = bonnen.reduce((n, o) => n + (o.total || 0), 0);
    return {
      ok: true,
      rekening: {
        supplierCode: s.code, supplierName: s.name,
        aantal: bonnen.length,
        tafel: (bonnen.find(o => o.table) || {}).table || '',
        regels: bonnen.map(o => ({ ref: o.ref, at: o.at, total: o.total, items: (o.items || []).map(it => ({ name: it.name, qty: it.qty, price: it.price })) })),
        subtotaal
      }
    };
  }

  async function betaalRekeningVoor(session, body) {
    return metBetaalslot(session, async () => {
    const herstel = pay.openZaakbetaling({ codenaam: liveCodename(session), supplierCode: body.supplierCode });
    if (herstel?.error) return herstel;
    const { s, bonnen: open } = lopendeBonnen(session, body.supplierCode);
    let bonnen = herstel ? herstel.regels.map(r => ordersVanKlant(session.key).find(o => o.ref === r.ref)) : open;
    if (bonnen.some(o => !o)) return { status: 409, error: 'De oorspronkelijke rekening vereist controle.' };
    if (!s) return { status: 404, error: 'Leverancier niet gevonden.' };
    if (!bonnen.length) return { status: 404, error: 'Er staat geen lopende rekening open bij deze zaak.' };
    const subtotaal = bonnen.reduce((n, o) => n + (o.total || 0), 0);
    const fooi = herstel ? herstel.fooi : fooiUit(body, subtotaal);
    const geld = await rekenAf({ session, supplierCode: s.code, supplierNaam: s.name,
      bedrag: subtotaal, fooi, soort: 'rekening', ref: bonnen[0].ref,
      idem: herstel ? herstel.idem : 'rekening:' + bonnen.map(o => o.ref).join(','),
      onderwerpen: bonnen, collectie: 'orders' });
    if (geld.error) return geld;
    if (geld.herhaald) return { status: 409, error: 'Deze rekening is al betaald.' };
    const korting = geld.korting, voordeel = geld.voordeel;
    bonnen = bonnen.map(o => ordersVanKlant(session.key).find(x => x.ref === o.ref));
    const facturen = [];
    for (const o of bonnen) {
      try { keuken.boekVerkoopAf(s, o.items || [], 'rekening ' + o.ref); } catch (e) {}
      const factuur = await factuurVoorLid({ supplierCode: o.supplierCode, supplierNaam: o.supplierName,
        codenaam: o.customerCodename, ref: o.ref, methode: 'rtg', regels: regelsVanItems(o.items) });
      facturen.push({ ref: o.ref, ...factuur });
    }
    const openFactuur = facturen.find(f => f.factuurOpen !== false);
    const aantalItems = bonnen.reduce((n, o) => n + (o.items || []).reduce((m, it) => m + it.qty, 0), 0);
    const eerste = bonnen[0];
    notifySupplier(s.code, { icon: 'rekening', title: 'Rekening voldaan', body: eerste.customerCodename + (eerste.table ? ' · ' + eerste.table : '') + ', ' + bonnen.length + ' bon(nen), ' + aantalItems + ' item(s), € ' + subtotaal + (fooi ? ' · fooi € ' + fooi : '') });
    sseToSupplier(s.code, 'sync', { scope: 'orders' });
    sseToOffice('sync', { scope: 'orders' });
    /* WAT HET LID BETAALT IS NIET HET SUBTOTAAL. Hier stond `betaald: subtotaal
       + fooi`, terwijl er twee kortingen boven waren verrekend: het puntentegoed
       van het lid en het RTG-ledenvoordeel. Het scherm toonde ze als aftrekposten
       en het gerapporteerde bedrag negeerde ze allebei -- dus de rekening klopte
       niet met zichzelf.

       De zaak ontvangt het volle subtotaal: haar eigen ledenvoordeel zit al in de
       bonprijs (../ledenvoordeel.js). `voordeel` is alleen nog gevuld bij het
       herstel van een betaling van voor 29 december 2026; toen legde RTG bij. */
    const lidBetaalt = Math.round((subtotaal - korting - voordeel + fooi) * 100) / 100;
    return { ok: true, bijgeladen: geld.bijgeladen || 0, facturen, factuurOpen: !!openFactuur,
      ...(openFactuur ? { waarschuwing: openFactuur.waarschuwing } : {}), rekening: { supplierName: s.name, aantal: bonnen.length, subtotaal, fooi,
      puntenKorting: korting, regieKorting: voordeel,
      betaald: lidBetaalt,
      zaakOntvangt: subtotaal,
      rtgLegtBij: voordeel,
      refs: bonnen.map(o => o.ref) } };
    });
  }

  return { rekeningVoor, betaalRekeningVoor };
};
