/* Facturatie (deelmodule): het loket: de publieke weergave, vinden en de
   lijsten per zaak en per lid, de inzagecheck, de pdf en de AI-opdrachten
   in gewone taal. boek komt via de context binnen
   nadat kern/facturatie.js de motor heeft gemount. */
const PLAN = require('./plan');
const { factuurstand } = require('./stand');
const { zin } = require('../fiscaal/zekerheid');
module.exports = (ctx) => {
  const { db, save, crypto, findSupplier, keyVanCodenaam, notify, notifySupplier, sseToCustomer, sseToSupplier, factuur, anthropic, schoon,
    SOORTEN, nu, scho, rond } = ctx;
  const { lees, nummer, standaardBtw, verwerkRegels, boek } = ctx;
  function publiek(f) {
    return {
      id: f.id, nummer: f.nummer, soort: f.soort, datum: f.datum, at: f.at,
      documentSoort: f.documentSoort || 'factuur', creditVan: f.creditVan || null, reden: f.reden || null,
      verkoper: f.verkoper.naam, verkoperCode: f.verkoper.code,
      koper: f.koper.naam, koperCodenaam: f.koper.codenaam, koperCode: f.koper.supplierCode || null,
      /* ref is de herkomst: de bon, de rit of -- sinds de handelsketen -- de
         aanvraag waar deze factuur uit voortkomt. Hij werd wel opgeslagen maar
         niet getoond, en dan is een factuur niet terug te leiden naar wat hem
         veroorzaakte; bij zaak-aan-zaak is dat precies wat je moet kunnen. */
      ref: f.ref || null,
      regels: f.regels, subtotaal: f.subtotaal, btwBedrag: f.btwBedrag, totaal: f.totaal, methode: f.methode,
      /* Wat een scherm erover zegt: open, betaald, geld terug of verrekend, uit het saldo
         (./stand.js). `betaald` en `vervaldatum` blijven voor wie ze al las. Een factuur van
         voor de betaalstand draagt geen veld: dan `null`, en geen uitspraak. `historie`: Werk
         OS houdt er een deelbetaling, afspraak of herinnering op bij; de gewone afboeking
         weigert dan. */
      stand: factuurstand(f),
      betaald: typeof f.betaald === 'boolean' ? f.betaald : null, vervaldatum: f.vervaldatum || null,
      historie: [f.afwikkelingen, f.betaalregelingen, f.herinneringen].some((h) => h && h.length),
      // Oude facturen krijgen bij het lezen veilig de persoonlijke standaard;
      // zo is de Receipt Vault ook na een upgrade volledig classificeerbaar.
      classificatie: f.classificatie === 'zakelijk' ? 'zakelijk' : 'prive'
    };
  }
  function vind(id) { return lees().facturen.find(f => f.id === id) || null; }

  /* De nieuwste 500, en van wat ouder is alleen waar nog iets mee moet: een open factuur, geld dat terug moet,
     en wat deze week is afgeboekt (een vergissing is dan te herstellen). Elke kassabon is een factuur: bij een
     drukke zaak zakt een factuur op rekening anders binnen een week uit de lijst. */
  function inLijst(rijen, limit) {
    const n = limit || 500, week = new Date(Date.parse(nu()) - 7 * 86400000).toISOString();
    return rijen.filter((f, i) => i < n || f.betaald === false || (f.betaaldAt > week && (!f.methode || f.methode === 'factuur'))).map(publiek);
  }
  // De facturen van een zaak: als verkoper (uitgaand) en als koper (inkomend). De tellers gaan over alles.
  function voorSupplier(code, limit) {
    const alle = lees().facturen, som = (rijen, veld) => rond(rijen.reduce((n, f) => n + (f[veld] || 0), 0));
    const uit = alle.filter(f => f.verkoper.code === code), inkoop = alle.filter(f => f.koper.supplierCode === code);
    return { verkocht: inLijst(uit, limit), gekocht: inLijst(inkoop, limit),
      stats: { verkocht: uit.length, gekocht: inkoop.length, omzet: som(uit, 'totaal'), btwAfdracht: som(uit, 'btwBedrag') } };
  }
  // Alle facturen van een lid (als koper).
  function voorLid(key, limit) {
    const mijn = lees().facturen.filter(f => f.koper.key === key).slice(0, limit || 500).map(publiek);
    return { facturen: mijn, telling: lees().facturen.filter(f => f.koper.key === key).length, besteed: rond(mijn.reduce((n, f) => n + f.totaal, 0)) };
  }
  function classificeer(id, key, classificatie) {
    const f = vind(String(id || ''));
    if (!f) return { status: 404, error: 'Factuur niet gevonden.' };
    if (!key || f.koper.key !== key) return { status: 403, error: 'Deze factuur hoort niet bij dit account.' };
    const keuze = String(classificatie || '').toLowerCase();
    if (keuze !== 'prive' && keuze !== 'zakelijk') {
      return { status: 400, error: 'Kies prive of zakelijk.' };
    }
    f.classificatie = keuze;
    save();
    if (sseToCustomer) sseToCustomer(key, 'sync', { scope: 'facturen' });
    return { status: 200, ok: true, factuur: publiek(f) };
  }
  function mag(f, ctx) {
    if (!f) return false;
    if (ctx.supplierCode && (f.verkoper.code === ctx.supplierCode || f.koper.supplierCode === ctx.supplierCode)) return true;
    if (ctx.key && f.koper.key === ctx.key) return true;
    return false;
  }
  function classificeer(id, key, waarde) {
    const f = vind(String(id || ''));
    if (!f || f.koper.key !== key) return { status: 404, error: 'Factuur niet gevonden.' };
    if (!['prive', 'zakelijk'].includes(String(waarde || '')))
      return { status: 400, error: 'Kies privé of zakelijk.' };
    f.classificatie = String(waarde);
    save();
    return { status: 200, ok: true, factuur: publiek(f) };
  }

  /* Receipt Vault: alleen de koper classificeert zijn eigen document. Een
     leverancier die dezelfde factuur kan zien mag de persoonlijke indeling
     niet wijzigen; classificatie is metadata van de kluis, geen boekhouding. */
  function classificeer(id, key, waarde) {
    const f = vind(String(id || ''));
    if (!f || !key || f.koper.key !== key) {
      return { status: 404, error: 'Factuur niet gevonden.' };
    }
    const classificatie = String(waarde || '');
    if (classificatie !== 'prive' && classificatie !== 'zakelijk') {
      return { status: 400, error: 'Kies prive of zakelijk.' };
    }
    f.classificatie = classificatie;
    save();
    return { status: 200, ok: true, factuur: publiek(f) };
  }

  // De PDF van een factuur (voor beide partijen dezelfde bon).
  function pdf(f) {
    if (factuur && factuur.transactieFactuur) return factuur.transactieFactuur(f);
    // eenvoudige terugval als de PDF-helper (nog) niet bestaat
    const regels = [{ x: 56, y: 64, text: 'FACTUUR ' + f.nummer, size: 14, font: 'F2' }];
    let y = 110;
    regels.push({ x: 56, y: 90, text: f.verkoper.naam + ' aan ' + f.koper.naam, size: 10 });
    for (const r of f.regels) { regels.push({ x: 56, y, text: r.aantal + 'x ' + r.omschrijving + '  EUR ' + r.incl.toFixed(2), size: 10 }); y += 18; }
    regels.push({ x: 56, y: y + 10, text: 'Totaal EUR ' + f.totaal.toFixed(2) + ' (incl. btw EUR ' + f.btwBedrag.toFixed(2) + ')', size: 11, font: 'F2' });
    return factuur.pdf({ regels, lijnen: [] });
  }

  /* ---- de AI-factuurtool ---- */
  async function ai(ctx, opdracht, aiAan) {
    opdracht = scho(opdracht, 400);
    if (!opdracht) return { antwoord: 'Vraag iets over uw facturen, of zeg bijv. "maak een factuur voor Gouden Vos, 3 uur consult a 80 euro".' };
    const q = opdracht.toLowerCase();
    /* een factuur MAKEN (leverancier): niet meer hier. Sinds het besluit van de
       eigenaar (MARKETING.md par. 6.6a) legt de Finance-afdeling een plan op de
       marketingbalie, en pas goedkeuren boekt. */
    if (ctx.supplierCode && PLAN.isMaak(q)) {
      return { antwoord: 'Een factuur boek ik niet meer zelf. Ik leg hem als voorstel op de marketingbalie; geboekt wordt hij pas als u hem daar goedkeurt.', naarBalie: true };
    }
    /* Een VRAAG beantwoorden. In de opdracht staan omzet, btw of uitgaven, en wat
       de vrager er zelf bij tikt. Die gaan alleen naar het eigen lokale model,
       nooit naar buiten (`alleenLokaal`, server/ai.js); is dat er niet, dan
       antwoordt de telling hieronder. */
    const set = ctx.supplierCode ? voorSupplier(ctx.supplierCode) : voorLid(ctx.key);
    if (aiAan && anthropic) {
      try {
        const kort = ctx.supplierCode
          ? 'Verkocht: ' + set.stats.verkocht + ' facturen, omzet EUR ' + set.stats.omzet + ', btw EUR ' + set.stats.btwAfdracht + '.'
          : 'Ontvangen: ' + set.telling + ' facturen, samen EUR ' + set.besteed + '.';
        const { RAHUL_LEAD } = require('../rahul');
        const sys = RAHUL_LEAD + 'je bent de facturen-assistent op RTG. Antwoord kort en concreet in het Nederlands, zonder eigen voorbehoud. Situatie: ' + kort;
        const r = await anthropic.messages.create({ alleenLokaal: true, model: 'claude-sonnet-5', max_tokens: 300, system: sys, messages: [{ role: 'user', content: opdracht }] });
        const t = (r && r.content && r.content[0] && r.content[0].text || '').trim();
        /* Een AI-antwoord over de boekhouding van een zaak sluit af met de zin van zijn klasse. */
        if (t) return { antwoord: ctx.supplierCode ? t + ' ' + zin('boekhouding.advies') : t };
      } catch (e) { /* val terug */ }
    }
    if (ctx.supplierCode) return { antwoord: 'U heeft ' + set.stats.verkocht + ' facturen verstuurd (omzet EUR ' + set.stats.omzet.toFixed(2) + ', btw EUR ' + set.stats.btwAfdracht.toFixed(2) + '). Zeg "maak een factuur voor ..." om er een te maken.' };
    return { antwoord: 'U heeft ' + set.telling + ' facturen ontvangen, samen EUR ' + set.besteed.toFixed(2) + '. Tik een factuur aan om de PDF te downloaden.' };
  }
  return { publiek, vind, voorSupplier, voorLid, classificeer, mag, pdf, ai };
};
