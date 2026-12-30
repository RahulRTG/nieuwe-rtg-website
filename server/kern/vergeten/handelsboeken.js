/* Vergeten, deelbestand "handelsboeken": WAT ER VAN EEN LID STAAT IN DE BOEKEN VAN DE HANDEL EN
   DE HULP. Negen plekken die geen ander deelbestand noemde, en waar de wandeling van de bezem
   (test/vergeten.test.js) niet langs kwam. Na "verwijder mijn account" stond er dus nog:

     winkelBestellingen   zijn ECHTE naam en e-mailadres bij een bestelling van het eigen merk of
                          van een boerderij: de enige plek buiten de kluis waar die leesbaar stonden
     groothandelOrders    zijn sleutel en codenaam als klant van een groothandel
     verkoopDeals         zijn proefrit, zijn bod, zijn inruilauto en zijn adres bij een autobedrijf
     contracten           het contract dat een zaak met hem sloot of hem voorlegde
     zorgpolis            zijn sleutel en codenaam als verzekerde, en zijn declaraties
     synergieKopen        welk pakket hij kocht, op codenaam
     codekoppelingen      welke toegangscode van een stichting aan zijn sleutel hing
     balieKlachten        zijn klacht bij de ledenbalie, met zijn accountnummer
     serviceZaken         zijn hulpvraag, met zijn eigen woorden

   DE REGEL IS OVERAL DEZELFDE ALS IN ./bestellingen.js EN ./anoniem.js: de administratie van de
   zaak blijft (wat er is verkocht, voor hoeveel, wat er is besloten), de PERSOON gaat eruit en
   zijn eigen woorden ook. Niets wordt geannuleerd of terugbetaald: wie vergeten wil worden heeft
   niets opgezegd. Wat nog LOOPT kan de zaak daarna niet meer aan hem leveren; zij krijgt daar een
   bericht over, zonder te horen wie het was, in plaats van het zelf te ontdekken.

   EEN KOPPELING IS GEEN ADMINISTRATIE en gaat helemaal weg: een toegangscode die aan niemand
   meer hangt, bewijst niets.

   De zorgpas zelf wordt beeindigd, niet gewist: de verzekeraar houdt de polis en de declaraties
   als haar eigen boek, zonder dat er nog iemand aan hangt. */
'use strict';
const heelnaam = require('../../lib/heelnaam');
const { datumIn } = require('../tijdzone');
const doorgang = require('./doorgang');
const { WEG, OP_VERZOEK } = heelnaam;

const lijst = (x) => (Array.isArray(x) ? x : []);
const kaart = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const klein = (x) => String(x || '').trim().toLowerCase();
// waar niets meer te leveren valt, hoeft de zaak niets te horen
const KLAAR = new Set(['geleverd', 'afgeleverd', 'geannuleerd', 'geweigerd', 'afgewezen', 'verkocht', 'gereden', 'vervallen']);

/* Per collectie: wat er van hem is. Elk geeft terug hoeveel rijen hij raakte. */
const REGELS = {
  winkelBestellingen(tak, { key, email }, lopend) {
    let n = 0;
    for (const o of lijst(tak('winkelBestellingen'))) {
      // nieuwe rijen dragen zijn sleutel en codenaam, rijen van voor december 2026 zijn naam en e-mail
      if (!o || !((key && o.customerKey === key) || (email && klein(o.email) === email))) continue;
      if (['wacht-op-betaling', 'nieuw', 'aanvaard', 'klaar'].includes(o.status)) lopend.push({ code: o.leverancier || null, wat: 'bestelling ' + (o.productNaam || o.id) });
      if ('contactName' in o) { o.contactName = OP_VERZOEK; o.email = ''; }
      if ('customerKey' in o) { o.customerKey = null; o.codenaam = WEG; delete o.sleutel; if (o.betaling) o.betaling.codenaam = null; }
      if ('note' in o) o.note = '';
      n++;
    }
    return n;
  },
  groothandelOrders(tak, { key }, lopend) {
    let n = 0;
    for (const o of lijst(tak('groothandelOrders'))) {
      if (!o || !o.klant || o.klant.soort !== 'lid' || o.klant.id !== key) continue;
      if (!KLAAR.has(o.status)) lopend.push({ code: o.groothandelCode, wat: 'bestelling ' + o.ref });
      o.klant = { soort: 'lid', id: WEG, naam: WEG };
      if (o.adres) o.adres = ''; if (o.notitie) o.notitie = '';
      n++;
    }
    return n;
  },
  verkoopDeals(tak, { key }, lopend) {
    let n = 0;
    for (const x of lijst(tak('verkoopDeals'))) {
      if (!x || x.key !== key) continue;
      if (!KLAAR.has(x.status)) lopend.push({ code: x.supplierCode, wat: (x.soort === 'proefrit' ? 'proefrit ' : 'koop ') + x.ref });
      x.key = WEG; x.codenaam = WEG;
      for (const veld of ['wens', 'adres']) if (x[veld]) x[veld] = '';
      // de inruilauto is van hem: kenteken en staat horen niet in een boek zonder eigenaar
      if (x.inruil) x.inruil = { taxatie: x.inruil.taxatie == null ? null : x.inruil.taxatie };
      // het contract noemt hem bij zijn codenaam; de getekende tekst blijft, zijn naam niet
      if (x.contract && typeof x.contract.tekst === 'string') x.contract.tekst = OP_VERZOEK;
      if (x.contract && x.contract.getekend && typeof x.contract.getekend === 'object') x.contract.getekend = { at: x.contract.getekend.at || null };
      n++;
    }
    return n;
  },
  // alleen zaakcontracten; een lidmaatschapscontract in dezelfde lijst heeft geen partij
  contracten(tak, { key }, lopend) {
    let n = 0;
    for (const c of lijst(tak('contracten'))) {
      if (!c || !c.partij || c.partij.kind !== 'lid' || c.partij.key !== key) continue;
      if (c.status === 'wacht') { c.status = 'ingetrokken'; lopend.push({ code: c.supplierCode, wat: 'contract ' + c.ref }); }
      c.partij = { kind: 'lid', key: WEG, codename: WEG };
      c.tekst = OP_VERZOEK; c.velden = [];
      if (c.tekenPartij) c.tekenPartij = { at: c.tekenPartij.at || null };
      if (c.gesloten && c.gesloten.reden) delete c.gesloten.reden;
      n++;
    }
    return n;
  },
  zorgpolis(tak, { key, codenaam }) {
    let n = 0;
    for (const z of Object.values(kaart(tak('zorgpolis')))) {
      const passen = new Set();
      for (const v of lijst(z && z.verzekerden)) {
        if (!v || v.memberKey !== key) continue;
        passen.add(v.pas);
        v.memberKey = null; v.codenaam = WEG;
        if (v.status === 'actief') { v.status = 'beeindigd'; v.tot = datumIn(); }
        n++;
      }
      for (const x of lijst(z && z.declaraties)) {
        if (!x || !(passen.has(x.pas) || (codenaam && x.codenaam === codenaam))) continue;
        x.codenaam = WEG; x.omschrijving = OP_VERZOEK;
        n++;
      }
    }
    return n;
  },
  synergieKopen(tak, { codenaam }) {
    let n = 0;
    for (const k of lijst(tak('synergieKopen'))) if (k && codenaam && k.codenaam === codenaam) { k.codenaam = WEG; n++; }
    return n;
  },
  codekoppelingen(tak, { key }) {
    let n = 0;
    const alle = kaart(tak('codekoppelingen'));
    for (const [k, rij] of Object.entries(alle)) if (rij && rij.key === key) { delete alle[k]; n++; }
    return n;
  },
  balieKlachten(tak, { accountId, codenaam }) {
    let n = 0;
    for (const k of lijst(tak('balieKlachten'))) {
      if (!k || !((accountId != null && k.lidId === accountId) || (codenaam && k.codenaam === codenaam))) continue;
      k.lidId = null; k.codenaam = null; k.tekst = OP_VERZOEK;
      if (k.bezwaar) k.bezwaar.tekst = OP_VERZOEK;
      /* De boeking is van hem. Bij een open klacht over een verblijf blijft het nummer: daar
         wacht geld op een besluit (../thuis/geldvrij.js), en in de boeking staat hij niet meer. */
      const wacht = k.over && k.over.soort === 'verblijf' && k.over.kant !== 'host' && !['opgelost', 'gesloten'].includes(k.status);
      if (k.over) k.over = { soort: k.over.soort, code: wacht ? k.over.code : WEG, titel: wacht ? 'een verblijf' : WEG, ...(k.over.kant ? { kant: k.over.kant } : {}) };
      for (const b of [k.besluit, k.bezwaar && k.bezwaar.eerste]) if (b && b.uitleg) b.uitleg = heelnaam(codenaam).zonder(b.uitleg, WEG);
      n++;
    }
    return n;
  },
  serviceZaken(tak, { key, codenaam }) {
    let n = 0;
    const naam = heelnaam(codenaam);
    for (const z of lijst(tak('serviceZaken'))) {
      if (!z || !(z.melder === key || (codenaam && z.melder === codenaam))) continue;
      z.melder = WEG; z.titel = OP_VERZOEK;
      for (const t of lijst(z.tijdlijn)) {
        if (!t) continue;
        // zijn eigen woorden gaan weg; wat een medewerker antwoordde blijft, zonder zijn naam
        if (t.van === 'melder' || t.door === 'melder') { if (t.tekst) t.tekst = OP_VERZOEK; }
        else for (const veld of ['tekst', 'notitie']) if (naam.noemt(t[veld])) t[veld] = naam.zonder(t[veld], WEG);
      }
      n++;
    }
    return n;
  }
};

module.exports = (kern) => {
  /* Een rij zonder zaak (het eigen merk van RTG) heeft geen bel; die blijft op de lijst van het
     kantoor staan zonder naam. */
  function wisHandelsboeken(key, codenaam, sessie) {
    if (!key) return {};
    const { db, accounts, notifySupplier } = kern; // pas hier: bij het aanleggen is de kern nog niet compleet
    let email = '';
    try { email = klein(sessie && sessie.account && accounts && accounts.emailOf(sessie.account)); } catch (e) { email = ''; }
    const wie = { key, codenaam: codenaam || null, email, accountId: sessie && sessie.account ? sessie.account.id : null };
    const mijn = [], uit = {}, tak = doorgang(db);
    for (const [naam, regel] of Object.entries(REGELS)) uit[naam] = regel(tak, wie, mijn);
    for (const x of mijn) {
      if (!x.code || typeof notifySupplier !== 'function') continue;
      try { notifySupplier(x.code, { icon: 'info', title: 'Een klant liet zijn gegevens wissen',
        body: 'Bij ' + x.wat + ' staan geen naam en contactgegevens meer. U kunt deze niet meer afleveren of afronden met de klant.' }); } catch (e) {}
    }
    return uit;
  }
  return { wisHandelsboeken, HANDELSBOEKEN: Object.keys(REGELS) };
};
