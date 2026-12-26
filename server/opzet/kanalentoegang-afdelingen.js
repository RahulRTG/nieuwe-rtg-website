/* Afdelingen achter de bestaande zaakKanalen-ingang. Gastchatbinding en
   bevestigde verzending wonen in kanalentoegang-gastchat.js; Finance behoudt
   zijn eigen bronbinding in kanalentoegang.js. De overige kanalen lezen via
   hun bestaande eigenaar, factuurBoeken bewaakt ook het actuele gezag. */
'use strict';

module.exports = bronnen => {
  const aanvullingen = {
    ...require('./kanalentoegang-post')(bronnen),
    ...require('./kanalentoegang-buiten')(bronnen),
  /* SINDS DE FINANCE-OCHTEND: de afsluiting van vorige maand en wat de zaak
     zelf nog moet betalen. Alleen lezen. */
  afsluiting(code, nuMs) {
    const a = bronnen.aansluiting && bronnen.aansluiting();
    if (!a) return null;
    const d = new Date(Number.isFinite(nuMs) ? nuMs : Date.now());
    const vorige = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
    return a.sluiting({ code: String(code || '') }, vorige);
  },
  uitgaven(code, nuMs) {
    const d = bronnen.db();
    return d ? require('../kern/onderneming/crediteuren')({ db: d }).crediteuren({ supplierCode: String(code || '') }, nuMs) : null;
  },
  /* Een goedgekeurd factuurplan boeken, duurzaam (boekVast, zoals een factuur
     met de hand). Wacht op de kluis, dus een belofte. */
  async factuurBoeken(code, concept, actueel) {
    if (typeof actueel !== 'function' || actueel() !== true) return { status: 403, error: 'Uw actuele bevoegdheid voor deze factuur ontbreekt.' };
    const f = bronnen.facturatie();
    if (!f) return { error: 'de facturatie is niet beschikbaar' };
    const p = require('../kern/facturatie/plan').uitTekst(concept);
    if (p.error) return { error: p.error };
    const d = bronnen.db(), z = String(code || '');
    const zaak = ((d && d.data && d.data.suppliers) || []).find((s) => s && s.code === z);
    const r = await f.boekVast({ soort: 'dienst', verkoperCode: z, verkoperNaam: zaak ? zaak.name : z, koper: { naam: p.plan.koper },
      regels: [{ omschrijving: p.plan.omschrijving, aantal: p.plan.aantal, stuk: p.plan.stuk }], methode: 'factuur' }, p.plan.koper, { actueel });
    if (!r || r.error) return { error: (r && r.error) || 'de factuur is niet geboekt' };
    return { ok: true, afhandeling: 'geboekt', uitkomst: 'factuur ' + r.factuur.nummer + ' geboekt voor ' + r.factuur.koper + ': EUR ' + Number(r.factuur.totaal).toFixed(2) };
  },
  /* SINDS PIPELINE (par. 6.2): de offertes van de zaak (kern/onderneming/
     pijplijn.js leest dezelfde rij), op codenaam, met het aantal dagen sinds de
     prijs werd uitgebracht. Alleen lezen; een offerte wijzigen doet vakwerk. */
  offertes(code, nuMs) {
    const d = bronnen.db();
    const z = String(code || ''), nu = Number.isFinite(nuMs) ? nuMs : Date.now();
    return (Array.isArray(d && d.data && d.data.vakOffertes) ? d.data.vakOffertes : [])
      .filter((x) => x && x.supplierCode === z && x.customerCodename)
      .map((x) => ({ id: x.id, klant: x.customerCodename, omschrijving: String(x.omschrijving || '').slice(0, 80), status: x.status,
        bedrag: Number.isFinite(Number(x.prijs)) ? Number(x.prijs) : null,
        dagen: Math.floor((nu - Date.parse(x.antwoordAt || x.at)) / 86400000) }));
  },
  /* SINDS DELIVERY (par. 6.6): de lopende klussen van de zaak, zoals
     kern/onderneming/klussen.js ze uit offerte, agenda en factuur volgt. */
  klussen(code, nuMs) {
    const d = bronnen.db();
    if (!d) return [];
    const k = require('../kern/onderneming/klussen')({ db: d, boekingenVanZaak: bronnen.boekingenVanZaak || (() => []) })
      .klussen({ supplierCode: String(code || '') }, nuMs);
    return (k ? k.rijen : []).filter((r) => r.klant).map((r) => ({ id: r.offerte, klant: r.klant,
      omschrijving: r.omschrijving, stadium: r.stadium, wanneer: r.wanneer }));
  },
  /* Een zaak zonder vakgenre verkoopt en levert in Werk OS (bedrijf/zaakwerk.js):
     kansen die in de fase offerte stilstaan, en lopende projecten. Alleen lezen. */
  werkKansen(code, nuMs) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return b && b.zaakKansen ? b.zaakKansen(String(code || ''), nuMs).slice(0, 100) : [];
  },
  werkProjecten(code) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return b && b.zaakProjecten ? b.zaakProjecten(String(code || '')).slice(0, 100) : [];
  },
  tickets(code) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return (b && b.zaakTickets ? b.zaakTickets(String(code || '')) : []).slice(0, 50).map((t) => ({ key: 'ticket:' + t.id,
      codenaam: t.melder || 'een melder', afdeling: t.onderwerp, vraag: String(t.tekst || t.onderwerp || '').slice(0, 600), prioriteit: t.prioriteit }));
  },
  ticketReactie(code, key, tekst, wie) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    if (!b || !b.zaakReactie) return { error: 'Werk OS is niet beschikbaar' };
    return b.zaakReactie(String(code || ''), String(key || '').replace(/^ticket:/, ''), tekst, wie);
  }
  };
  return { ...aanvullingen, ...require('./kanalentoegang-gastchat')({
    comm: bronnen.comm, commGast: bronnen.commGast, notify: bronnen.notify
  }) };
};
