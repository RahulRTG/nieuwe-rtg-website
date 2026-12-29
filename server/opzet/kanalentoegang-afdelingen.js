/* De smalle ingang zaakKanalen (./kanalentoegang.js), het deel voor de
   afdelingen naast marketing. Zelfde ingang, zelfde regel: alleen wat de
   agent nodig heeft om een voorstel te maken, en alleen de handeling die de
   manager op de balie goedkeurde.

   SINDS FINANCE (MARKETING.md par. 6.5): zie ./kanalentoegang-finance.js, achter
   deze zelfde ingang.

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
const finance = require('./kanalentoegang-finance'), { dezeZaak } = finance;
module.exports = (bronnen) => ({
  ...require('./kanalentoegang-post')(bronnen),
  ...require('./kanalentoegang-buiten')(bronnen),
  ...finance(bronnen),
  gastchats(code) {
    const cg = bronnen.commGast();
    if (!cg) return [];
    const vanGast = (key) => {
      const [, lid, ...dept] = key.replace(/^gast:/, '').split('|');
      return cg.berichten(code, lid, dept.join('|'), 6, 'zaak').filter((m) => m.from === 'guest').slice(-3);
    };
    /* Alle wachtende gesprekken; de berichten zelf worden pas gelezen als iemand de vraag leest.
       `laatste` is welk bericht het laatste was: een antwoord hoort daarbij (kern/marketing/balie-vraag.js). */
    return cg.voorZaak(code).filter((l) => l.lastFrom === 'guest').map((l) => ({ key: l.key, codenaam: l.codename, afdeling: l.dept,
      get vraag() { return vanGast(l.key).map((m) => String(m.text).replace(/\s*\n\s*/g, ' ')).join('\n').slice(-600); },
      get laatste() { return (vanGast(l.key).pop() || {}).id || null; } }));
  },
  /* Hebben de zaak en de gast allebei nog toegang tot dit gesprek (kern/marketing/balie-bron.js)? */
  gastOpen(code, key) {
    const cg = bronnen.commGast(), [zaak, lid, ...rest] = String(key || '').replace(/^gast:/, '').split('|'), z = String(code || '');
    return !!cg && !!lid && String(zaak).toUpperCase() === z && cg.berichten(z, lid, rest.join('|'), 1, 'zaak').length > 0;
  },
  gastAntwoord(code, key, tekst, wie) {
    const cg = bronnen.commGast();
    if (!cg) return { error: 'de gastchat is niet beschikbaar' };
    const [zaak, lid, ...rest] = String(key || '').replace(/^gast:/, '').split('|');
    const dept = rest.join('|'), z = String(code || '');
    const lijst = String(zaak || '').toUpperCase() === z && lid ? cg.berichten(z, lid, dept, 1, 'zaak') : [];
    if (!lijst.length) return { error: 'dit gesprek hoort niet (meer) bij de zaak' };
    if (lijst[0].from !== 'guest') return { error: 'er is intussen al geantwoord in dit gesprek; er is niets gestuurd' };
    const m = cg.stuurZaak(z, lid, dept, String(tekst || '').slice(0, 500), wie || null);
    // pas verstuurd als de chat het bericht teruggeeft zoals het is goedgekeurd
    if (!m || !m.id || m.text !== String(tekst || '')) return { error: 'de verzending is niet bevestigd; kijk eerst in de chat voordat u het opnieuw probeert' };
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
  /* SINDS DELIVERY (par. 6.6): de klussen van de zaak, zoals kern/onderneming/
     klussen.js ze uit offerte, agenda en factuur volgt. Allemaal, en niet de 25 van
     het scherm: een klus die daar net buiten viel, leek hier afgelopen. */
  klussen(code, nuMs) {
    const d = bronnen.db();
    if (!d) return [];
    const k = require('../kern/onderneming/klussen')({ db: d, zaakVan: dezeZaak(d, code), boekingenVanZaak: bronnen.boekingenVanZaak || (() => []) })
      .klussen(null, nuMs, true);
    return (k ? k.rijen : []).filter((r) => r.klant).map((r) => ({ id: r.offerte, klant: r.klant,
      omschrijving: r.omschrijving, stadium: r.stadium, wanneer: r.wanneer }));
  },
  /* Een zaak zonder vakgenre verkoopt en levert in Werk OS (bedrijf/zaakwerk.js):
     kansen die in de fase offerte stilstaan, en lopende projecten. Alleen lezen,
     en alles: hoeveel er per keer op de balie komen bepaalt de agent, en die telt
     wat hij liet liggen. Een grens hier zou de rest verzwijgen. */
  werkKansen(code, nuMs) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return b && b.zaakKansen ? b.zaakKansen(String(code || ''), nuMs) : [];
  },
  werkProjecten(code) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return b && b.zaakProjecten ? b.zaakProjecten(String(code || '')) : [];
  },
  /* Welke werkruimtes er nu voor deze zaak meelezen (kern/marketing/balie-bron.js). */
  werkRuimtes(code) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return b && b.zaakRuimtecodes ? b.zaakRuimtecodes(String(code || '')) : [];
  },
  /* Een ticket zonder onderwerp en zonder tekst vraagt niets; daar valt niets op te antwoorden. */
  tickets(code) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    return (b && b.zaakTickets ? b.zaakTickets(String(code || '')) : []).filter((t) => t.tekst || t.onderwerp).map((t) => ({ key: 'ticket:' + t.id,
      werkruimte: t.werkruimte, codenaam: t.melder || 'een melder', afdeling: t.onderwerp, vraag: String(t.tekst || t.onderwerp).slice(0, 600), prioriteit: t.prioriteit }));
  },
  ticketReactie(code, key, tekst, wie) {
    const b = bronnen.bedrijf && bronnen.bedrijf();
    if (!b || !b.zaakReactie) return { error: 'Werk OS is niet beschikbaar' };
    return b.zaakReactie(String(code || ''), String(key || '').replace(/^ticket:/, ''), tekst, wie);
  }
});
