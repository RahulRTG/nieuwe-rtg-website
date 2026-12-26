/* Support achter de bestaande zaakKanalen-ingang. Voorbereiden mag de bestaande
   gastchatmigratie aanraken; controleren en projecteren lezen uitsluitend een
   reeds bekend gesprek via de communicatie-eigenaar. Finance blijft bij zijn
   eigen bronbinding in kanalentoegang.js. */
'use strict';
const crypto = require('node:crypto');

module.exports = bronnen => {
  const nee = () => ({ status: 409, error: 'Dit gesprek hoort niet meer bij het gelezen voorstel. Lees de chat en bereid opnieuw voor.' });
  function lijnVan(code, id) {
    const comm = bronnen.comm && bronnen.comm(), cg = bronnen.commGast && bronnen.commGast();
    const z = String(code || ''), zaak = 'zaak:' + z;
    if (!comm || !cg || !id) return null;
    const g = comm.gesprekVan(id), meta = g && g.meta;
    const delen = meta && /^gast:([^|]+)\|([^|]+)\|(.+)$/.exec(meta.sleutel || '');
    if (!delen || delen[1] !== z || meta.zaak !== z || meta.bron !== 'Zaak' || g.soort !== 'order' ||
        meta.dept !== delen[3] || !g.op || !Array.isArray(g.deelnemers) || g.deelnemers.length !== 2 ||
        !comm.magErin(g, zaak) || !comm.magErin(g, delen[2]) ||
        comm.gesprekMetSleutel(meta.sleutel) !== g ||
        'gast:' + cg.lijnSleutel(z, delen[2], delen[3]) !== meta.sleutel) return null;
    return { comm, cg, g, meta, z, zaak, lid: delen[2], afdeling: delen[3] };
  }
  function context(code, id) {
    const lijn = lijnVan(code, id);
    if (!lijn) return null;
    const { comm, g, meta, z, zaak, lid, afdeling } = lijn;
    // Een nog niet afgeronde import kan bij stuurZaak extra inhoud invoegen.
    // Controleren en projecteren herstellen dit nooit zelf.
    if (typeof meta.oudBinnen !== 'string' || !Number.isFinite(Date.parse(meta.oudBinnen))) return null;
    const gelezen = comm.gesprek(zaak, g.id, { aantal: 500 });
    if (gelezen.meer || !Array.isArray(gelezen.berichten)) return null;
    const berichten = gelezen.berichten;
    const zichtbaar = berichten.filter(m => !m.weg);
    const laatste = zichtbaar[zichtbaar.length - 1];
    const identiteit = { versie: 1, gesprekId: g.id, sleutel: meta.sleutel, zaak: z, lid, afdeling, oudBinnen: meta.oudBinnen,
      op: g.op, door: g.door || null, codenaam: meta.codename || g.titel || null,
      deelnemers: [...g.deelnemers].sort() };
    /* Hele actuele inhoud, inclusief ingetrokken regels en de laatste grens.
       Geen tweede kopie van de gesprekgeschiedenis op de balie. */
    const inhoud = berichten.map(m => [m.id, m.at, m.vanMij, m.tekst, m.soort, m.gewijzigd, m.weg, m.antwoordOp, m.bijlage, m.lang]);
    const bron = { ...identiteit, berichtenAfdruk: crypto.createHash('sha256').update(JSON.stringify([g.laatst, inhoud])).digest('hex') };
    return { identiteit, bron, zichtbaar, laatste };
  }
  const gelijk = (oud, nu) => !!oud && Object.keys(nu).every(k => JSON.stringify(oud[k]) === JSON.stringify(nu[k]));
  function actueel(code, bron) {
    try { return bron && bron.versie === 1 ? context(code, bron.gesprekId) : null; }
    catch (e) { return null; }
  }
  function gastToegang(code, bron) {
    const nu = actueel(code, bron);
    return !!(nu && gelijk(bron, nu.identiteit));
  }
  function gastControle(code, lijn, tekst) {
    if (typeof tekst !== 'string' || !tekst.trim() || tekst.length > 500 || tekst !== tekst.trim())
      return { status: 422, error: 'Een chatantwoord bevat 1 tot 500 tekens, zonder witruimte aan de randen; er wordt niets afgeknipt.' };
    const bron = lijn && lijn.bron, nu = actueel(code, bron);
    if (!nu || !gelijk(bron, nu.bron) || !nu.laatste || nu.laatste.vanMij || nu.laatste.soort === 'systeem') return nee();
    return null;
  }
  function gastchats(code) {
    const cg = bronnen.commGast && bronnen.commGast();
    if (!cg) return [];
    return cg.voorZaak(code).slice(0, 50).flatMap(l => {
      let c;
      try {
        const lijn = lijnVan(code, l.gesprekId);
        if (!lijn) return [];
        // voorZaak kan een zichtbare kernlijn zonder afgeronde import overslaan.
        // Alleen voorbereiding laat de bestaande eigenaar die import afronden.
        if (!lijn.meta.oudBinnen) cg.bestaand(lijn.z, lijn.lid, lijn.afdeling);
        c = context(code, l.gesprekId);
      } catch (e) { return []; }
      if (!c || !c.laatste || c.laatste.vanMij || c.laatste.soort === 'systeem') return [];
      const vraag = c.zichtbaar.slice(-6).filter(m => !m.vanMij && m.soort !== 'systeem').slice(-3).map(m => m.tekst || '').join('\n');
      return [{ key: c.bron.sleutel, codenaam: c.bron.codenaam, afdeling: c.bron.afdeling, vraag, bron: c.bron }];
    });
  }
  function gastAntwoord(code, lijn, tekst, wie) {
    const fout = gastControle(code, lijn, tekst);
    if (fout) return fout;
    const b = lijn.bron, cg = bronnen.commGast();
    let r;
    try { r = cg.stuurZaak(code, b.lid, b.afdeling, tekst, wie || null); }
    catch (e) { return { status: 503, onzeker: true, error: 'De verzenduitkomst is niet bevestigd. Controleer de chat voordat u opnieuw beslist.' }; }
    if (r && r.error) return { status: r.status || 409, error: r.error };
    const nu = actueel(code, b);
    if (!r || !r.id || r.from !== 'partner' || r.text !== tekst || !nu ||
        !nu.zichtbaar.some(m => m.id === r.id && m.vanMij && m.tekst === tekst))
      return { status: 503, onzeker: true, error: 'De verzenduitkomst is niet bevestigd. Controleer de chat voordat u opnieuw beslist.' };
    const meld = bronnen.notify && bronnen.notify();
    if (meld) try { meld(b.lid, { icon: 'berichten', title: 'Antwoord · ' + b.afdeling, body: tekst.slice(0, 90), scope: 'gchat' }); } catch (e) { /* optionele melding */ }
    return { ok: true, berichtId: r.id };
  }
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
  return { ...aanvullingen, gastchats, gastControle, gastToegang, gastAntwoord };
};
