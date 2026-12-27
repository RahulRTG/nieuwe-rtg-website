/* DE GEVOLGEN VAN EEN ANDERE VLUCHT, over alle apps heen: het hotel, de tafel,
   het ticket, de afspraak, de rit en de eigen agenda van het lid, in een lijst
   en voordat er iets verandert.

   VIJF UITKOMSTEN, en elk zegt wie er aan zet is:
     gaat-mee   RTG regelt het zodra het lid akkoord geeft: de ritten van deze
                reis, en een andere kamer of tafel die niet duurder is
     keuze      RTG kan het regelen, maar het kost meer; het lid zet hem aan
     zelf       het botst, en alleen het lid of de zaak kan het verzetten
     nakijken   RTG weet te weinig om het te zeggen
     klopt      geen gevolg; het staat er wel, want "niet genoemd" leest als
                "vergeten"
   Een bron die niet te lezen was staat in `stil`: dan is de lijst niet compleet
   en zegt hij dat. Wat een onderdeel overkomt staat in ./gevolgen-weeg (heen) en
   ./gevolgen-terug; aanvragen loopt langs het domein zelf (`herstelVan`).

   LOOPT ER AL EEN AANVRAAG voor een andere kamer of tafel, dan hoort die bij de
   vlucht van nu en staat zij in de lijst, en niet de boeking die zij vervangt.
   Past die eerdere boeking weer, dan trekt RTG de aanvraag in: anders zegt een
   zaak later ja op de verkeerde dag, en vervalt de goede. */
'use strict';

const V = require('./verbinding');
const B = require('./verbinding-beeld');
const { weeg, weegOverstap, schuif, haalbaar, sluitAan, moment, landt, slaapt, plus } = require('./gevolgen-weeg');
const { weegTerug } = require('./gevolgen-terug');
const NA_DAGEN = 14;
const RANG = { zelf: 0, keuze: 1, 'gaat-mee': 2, nakijken: 3, klopt: 4 };

module.exports = (ctx) => {
  const { L, lagenVan, vervoerVan, herstelVan } = ctx, verzekering = require('./gevolgen-polis')(ctx);
  const vluchtTijden = id => { const vb = V.verbinding(L(), id); return vb ? B.tijden(vb) : null; };

  /* Kan RTG het zelf oplossen? Dan staat de beste vervanger er al bij. Hij gaat
     vanzelf mee als hij niet duurder is; kost hij meer, dan kiest het lid. Een kamer
     die al voor een ander deel van het gezelschap klaarstaat (`vergeven`), telt niet.
     In de eerste ronde (`eigen`) krijgt alleen wie zijn eigen kamer kan houden er een. */
  function metVervanger(key, x, w, weging, vast, voor, vergeven, eigen) {
    /* Een kamer bij een overstap die er al niet meer was: daar vraagt RTG niets voor aan. */
    const oudeStop = x.soort === 'verblijf' && w.nieuw && weegOverstap(x, Object.assign({}, w.oud, { overnacht: w.ging }), w.nieuw);
    if (oudeStop) return { uitkomst: oudeStop.uitkomst, uitleg: oudeStop.uitleg };
    const { wens, ...rij } = weging(x, w.oud, w.nieuw, vast, voor), h = w.nieuw && herstelVan(x.soort);
    if (!h) return rij;
    const naar = o => ({ soort: x.soort, kenmerk: x.kenmerk, keuze: o.keuze, titel: o.titel, van: o.van, tot: o.tot || null, tijd: o.tijd || null, totaal: o.totaal, was: o.was });
    const doel = wens || (x.soort === 'verblijf' || w.terug ? null : schuif(x, w.oud, w.nieuw));
    /* Een tafel waar u dan niet kunt zijn, is geen vervanger. */
    const haalt = o => (x.soort === 'verblijf' ? !vergeven.some(g => g.keuze === o.keuze && g.van < o.tot && o.van < g.tot) : haalbaar(x, moment({ van: o.van, tijd: o.tijd, zone: x.zone }), w.nieuw, w.retour));
    let eerder = null, o = null;
    try {
      eerder = doel && h.eerder(key, x.kenmerk);
      if (eerder && haalt(eerder) && eerder.van === doel.van && (eerder.tot || null) === doel.tot) return Object.assign(rij, { uitkomst: 'gaat-mee', vervang: naar(eerder), uitleg: 'Uw eerdere boeking past weer. RTG trekt deze aanvraag in.' });
      /* Past de vervanger bij de nieuwe reis op zichzelf, op zijn eigen dag en tijd? */
      if (rij.uitkomst === 'zelf' && wens) o = h.opties(key, x.kenmerk, wens.van, wens.tot).find(p => haalt(p) && weging(Object.assign({}, x, { van: p.van, tot: p.tot, tijd: p.tijd || x.tijd }), w.nieuw, w.nieuw, vast).uitkomst !== 'zelf');
    } catch (e) { o = null; }
    if (!o) return rij;
    if (x.soort === 'verblijf') { if (eigen && o.rang) return null; vergeven.push(o); }
    return Object.assign(rij, { uitkomst: o.totaal > o.was ? 'keuze' : 'gaat-mee', vervang: naar(o), uitleg: 'RTG vraagt dit voor u aan. Uw oude boeking blijft staan tot de nieuwe is bevestigd.' });
  }

  const rij = (x, wat) => Object.assign({ soort: x.soort, titel: x.titel, van: x.van, tot: x.tot || null, tijd: x.tijd || null, link: x.link }, wat);
  /* Alles wat het lid in de dagen van deze reis heeft staan, uit alle bronnen. */
  function rondom(key, w) {
    const { boekingen, oud, nieuw, terug, retour } = w, eigen = new Set(boekingen), alle = [], stil = [];
    /* Tot het eind van de reis; zonder terugreis weten we dat niet en kijken we
       veertien dagen vooruit. Een kamer telt ook als hij de dag ervoor eindigt. */
    const vanAf = [oud, nieuw || oud].map(v => v.datum).sort()[0], eind = [oud, nieuw || oud, retour || oud].map(landt).sort()[2];
    const totEn = terug || retour ? eind : plus(eind, NA_DAGEN), telt = x => x.van && x.van <= totEn && (x.tot || x.van) >= (x.soort === 'verblijf' ? plus(vanAf, -1) : vanAf);
    for (const [naam, lees] of Object.entries(lagenVan(key))) {
      let rijen; try { rijen = lees(); } catch (e) { stil.push(naam); continue; }
      if (rijen.onvolledig) stil.push(naam);
      alle.push(...rijen.filter(x => !eigen.has(x.kenmerk)));
    }
    /* Vervalt de reis, dan staan de aanvraag en de oude boeking er allebei. */
    const loopt = x => { try { return !!nieuw && herstelVan(x.soort).vervangen(x.kenmerk); } catch (e) { return false; } };
    const staat = alle.filter(x => !loopt(x));
    return { kamers: staat.filter(x => x.soort === 'verblijf'), stil, inReis: staat.filter(telt) };
  }

  /* `w` is de wijziging: { orderId, versie, boekingen, aantal, oud, nieuw, terug,
     retour, verschil, reisdag, ging }. `oud` en `nieuw` zijn de tijden van de richting die
     verandert (`terug`: de terugreis), `retour` die van de terugreis die blijft.
     `boekingen` zijn haar eigen vluchtboekingen; die staan ook in de bronnen en
     horen niet als gevolg van zichzelf terug te komen. */
  function gevolgen(key, w) {
    const { oud, nieuw, terug, retour } = w, { kamers, inReis, stil } = rondom(key, w), regels = [], weging = terug ? weegTerug : weeg;
    const al = sluitAan(kamers, terug ? (x, y) => y.van === x.tot : (x, y) => y.tot === x.van), vergeven = [];
    /* Begint uw volgende kamer op de dag dat deze eindigt, dan ligt dat eind vast. En is
       deze al voorbij voordat u aankomt, dan vraagt RTG er geen naast een latere kamer
       die u dan heeft of die zelf meeschuift. */
    const naar = slaapt(nieuw || oud), eerst = [slaapt(oud), naar].sort()[1], erna = (x, y) => y !== x && (y.van === x.tot || (x.tot <= naar && y.van > x.tot && y.van <= eerst)), wat = new Map();
    for (const eigen of [true, false]) for (const x of inReis.filter(x => !wat.get(x))) {
      const vast = terug ? al.has(x) : !!retour || kamers.some(y => erna(x, y));
      wat.set(x, metVervanger(key, x, w, weging, vast, al.has(x), vergeven, eigen));
    }
    regels.push(...inReis.map(x => rij(x, wat.get(x))));
    const vervoer = terug ? { regels: [], bijkomend: 0, stil: [] } : vervoerGevolg(key, w);
    /* Wat dit nu kost; wat niet te lezen was, is onbekend (null) en geen nul. */
    const nu = { rit: vervoer.stil.length ? null : vervoer.bijkomend, kamers: stil.includes('reizen en verblijven') ? null : regels.filter(x => x.soort === 'verblijf' && x.vervang).map(x => x.vervang.totaal - x.vervang.was) };
    if (!nieuw || nieuw.id !== oud.id) regels.push(verzekering(key, w, nu));
    return { regels: regels.concat(vervoer.regels).sort((a, b) => RANG[a.uitkomst] - RANG[b.uitkomst]), bijkomend: vervoer.bijkomend, stil: stil.concat(vervoer.stil) };
  }
  /* Gaat er iemand minder mee, dan verschuift er niets. Er kan wel een taxi of een
     kaartje te veel zijn; dat regelt het vervoer. Een kamer of tafel voor het oude
     aantal wijzigt RTG niet zelf, maar het lid moet hem hier wel zien staan. */
  function minder(key, w) {
    const { inReis, stil } = rondom(key, w), vervoer = vervoerGevolg(key, w);
    const regels = inReis.filter(x => !['agenda', 'vlucht'].includes(x.soort) && !(x.personen <= w.aantal))
      .map(x => rij(x, { uitkomst: 'nakijken', uitleg: x.personen ? 'Dit staat voor ' + x.personen + ' personen. Pas het aan als dat niet meer klopt.' : 'Er gaat iemand minder mee. Pas dit aan als het aantal niet meer klopt.' }));
    return { regels: vervoer.regels.concat(regels), bijkomend: vervoer.bijkomend, stil: stil.concat(vervoer.stil) };
  }
  function vervoerGevolg(key, w) {
    try { return Object.assign({ stil: [] }, vervoerVan().heelGevolg(key, w.orderId, w.nieuw, w.aantal)); } catch (e) { return { regels: [], bijkomend: 0, stil: ['vervoer'] }; }
  }
  /* Na het akkoord: de gekozen vervangers aanvragen. Elk apart: lukt er een niet,
     dan leest het lid dat per regel, en of zijn oude boeking er nog staat. */
  function vervang(sess, keuzes) {
    const uit = { gevraagd: [], hersteld: [], mislukt: [] }, tekst = v => String(v || '');
    for (const w of (Array.isArray(keuzes) ? keuzes : []).slice(0, 12)) {
      let r; try { const h = herstelVan(w && w.soort); r = h ? h.vraag(sess, { kenmerk: tekst(w.kenmerk), keuze: tekst(w.keuze), van: tekst(w.van), tot: tekst(w.tot), totaal: w.totaal }) : { error: 'Dit kan RTG niet vervangen.' }; }
      catch (e) { r = { error: 'Aanvragen lukte nu niet. Kijk na of uw boeking er nog staat.' }; }
      if (r.error) uit.mislukt.push(r.error + (r.staat ? ' Uw oude boeking staat er nog.' : '')); else (r.terug ? uit.hersteld : uit.gevraagd).push(r.titel);
    }
    return uit;
  }
  return { gevolgen, minder, vervang, vluchtTijden };
};
