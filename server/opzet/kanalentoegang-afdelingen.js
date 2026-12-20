/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor de
   afdelingen naast marketing. Zelfde ingang, zelfde regel: alleen wat de
   agent nodig heeft om een voorstel te maken, en alleen de handeling die de
   manager op de balie goedkeurde.

   SINDS FINANCE (MARKETING.md par. 6.5): de open facturen van de zaak (op
   codenaam, nooit de naam die er soms naast staat) en de boekingen van de
   laatste 90 dagen OP haar eigen RTG-rekeningen LEZEN, en een door de manager
   goedgekeurde koppeling AFBOEKEN via de bestaande afboeking van de verkoper.

   SINDS SUPPORT (par. 6.4): de gastchats van de zaak waarin de gast het laatste
   woord heeft LEZEN (codenaam, afdeling, de laatste woorden van de gast), en
   een door de manager goedgekeurd antwoord in precies die chat zetten.

   SINDS 20 DECEMBER 2026 OOK het postvak van de zaak (de draden waarin de
   afzender het laatste woord heeft; systeemberichten, automatische berichten
   en geblokkeerde of gevaarlijke post niet) en de open tickets van haar
   Werk OS-werkruimte. Een goedgekeurd antwoord gaat in die draad, vanaf het
   zaakadres en met de naam van wie het goedkeurde eronder (dat deel staat in
   ./kanalentoegang-post.js); een ticketreactie zet Werk OS zelf
   (bedrijf/service.js `zaakReactie`). */
'use strict';
module.exports = (bronnen) => ({
  ...require('./kanalentoegang-post')(bronnen),
  ...require('./kanalentoegang-buiten')(bronnen),
  financeStand(code, nuMs) {
    const d = bronnen.db();
    const data = (d && d.data) || {};
    const z = String(code || '');
    const open = (data.facturen || []).filter((f) => f && f.verkoper && f.verkoper.code === z && f.betaald === false)
      .map((f) => ({ id: f.id, nummer: f.nummer, klant: (f.koper && f.koper.codenaam) || null, totaal: f.totaal, vervaldatum: f.vervaldatum || null,
        laatsteHerinnering: (f.herinneringen || []).map((h) => String((h && h.datum) || '')).sort().pop() || null }));
    const eigen = new Set(Object.values(data.bankRekeningen || {}).filter((m) => m && m.codenaam === 'zaak:' + z).map((m) => m.iban));
    const sinds = (Number.isFinite(nuMs) ? nuMs : Date.now()) - 90 * 86400000;
    const inkomend = (Array.isArray(data.bankBoekingen) ? data.bankBoekingen : [])
      .filter((b) => b && eigen.has(b.naar) && !eigen.has(b.van) && Date.parse(b.at) >= sinds)
      .map((b) => ({ id: b.id, at: b.at, centen: Math.round(Number(b.centen)), oms: b.oms || '' }));
    return { open, inkomend };
  },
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
  async factuurBoeken(code, concept) {
    const f = bronnen.facturatie();
    if (!f) return { error: 'de facturatie is niet beschikbaar' };
    const p = require('../kern/facturatie/plan').uitTekst(concept);
    if (p.error) return { error: p.error };
    const d = bronnen.db(), z = String(code || '');
    const zaak = ((d && d.data && d.data.suppliers) || []).find((s) => s && s.code === z);
    const r = await f.boekVast({ soort: 'dienst', verkoperCode: z, verkoperNaam: zaak ? zaak.name : z, koper: { naam: p.plan.koper },
      regels: [{ omschrijving: p.plan.omschrijving, aantal: p.plan.aantal, stuk: p.plan.stuk }], methode: 'factuur' }, p.plan.koper);
    if (!r || r.error) return { error: (r && r.error) || 'de factuur is niet geboekt' };
    return { ok: true, uitkomst: 'factuur ' + r.factuur.nummer + ' geboekt voor ' + r.factuur.koper + ': EUR ' + Number(r.factuur.totaal).toFixed(2) };
  },
  factuurAfboeken(code, id) {
    const f = bronnen.facturatie();
    if (!f) return { error: 'de facturatie is niet beschikbaar' };
    return f.factuurBetaald(String(id || ''), String(code || ''), true);
  },
  gastchats(code) {
    const cg = bronnen.commGast();
    if (!cg) return [];
    return cg.voorZaak(code).filter((l) => l.lastFrom === 'guest').slice(0, 50).map((l) => {
      const [, lid, ...dept] = l.key.replace(/^gast:/, '').split('|');
      const vraag = cg.berichten(code, lid, dept.join('|'), 6, 'zaak').filter((m) => m.from === 'guest').slice(-3).map((m) => m.text).join('\n');
      return { key: l.key, codenaam: l.codename, afdeling: l.dept, vraag: vraag.slice(0, 600) };
    });
  },
  gastAntwoord(code, key, tekst, wie) {
    const cg = bronnen.commGast();
    if (!cg) return { error: 'de gastchat is niet beschikbaar' };
    const [zaak, lid, ...rest] = String(key || '').replace(/^gast:/, '').split('|');
    const dept = rest.join('|'), z = String(code || '');
    const lijst = String(zaak || '').toUpperCase() === z && lid ? cg.berichten(z, lid, dept, 1, 'zaak') : [];
    if (!lijst.length) return { error: 'dit gesprek hoort niet (meer) bij de zaak' };
    if (lijst[0].from !== 'guest') return { error: 'er is intussen al geantwoord in dit gesprek; er is niets gestuurd' };
    cg.stuurZaak(z, lid, dept, String(tekst || '').slice(0, 500), wie || null);
    const n = bronnen.notify && bronnen.notify();
    if (n) try { n(lid, { icon: 'berichten', title: 'Antwoord · ' + dept, body: String(tekst).slice(0, 90), scope: 'gchat' }); } catch (e) { /* melding is een extraatje */ }
    return { ok: true };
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
});
