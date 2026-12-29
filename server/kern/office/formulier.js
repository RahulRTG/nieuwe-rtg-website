/* RTG Office, het formulier: de ene officesoort die door ANDEREN wordt
   gebruikt. De eigenaar bouwt vragen (open, keuze of schaal 1-5) en deelt
   het document; wie het kan lezen kan het invullen, en wie het kan
   schrijven ziet de uitslag.

   De inzendingen staan niet in het document zelf (dan zou elke autosave
   van de eigenaar over de antwoorden van anderen heen schrijven) maar in
   een eigen bak per formulier, een inzending per persoon: opnieuw
   insturen vervangt de vorige.

   De anoniem-stand, eerlijk gezegd: bij 'anoniem' ziet de eigenaar nooit
   wie wat antwoordde -- maar de server weet het wel, want zonder te weten
   wie inzond kan "een inzending per persoon" niet bestaan. Die zin hoort
   op het scherm, niet alleen hier.

   "Nooit" hangt aan de INZENDING en niet aan het formulier. De uitslag keek
   naar de stand van dat moment, en de eigenaar kan die omzetten: dan stonden
   de namen er alsnog bij. Een inzending draagt daarom zelf of ze anoniem was.
   Anonieme teksten staan per vraag op alfabet. Op volgorde van binnenkomst
   hoorde de derde tekst bij de ene vraag bij de derde bij de volgende. */

const { MAX_INZENDINGEN } = require('./basis');
const { poort } = require('./uitgangspoort');
const isAnoniem = (inhoud) => !!inhoud && inhoud.wijze === 'anoniem';

module.exports = ({ save }, basis) => {
  const { nu, docMet, naamVan, magSchrijven, magLezen } = basis;
  // de inzendingen zijn van kern/office/basis (eigencollectie); hier alleen de vorm van het werk
  const bak = () => basis.eigen.bak('officeAntwoorden');
  function pak(did) {
    const d = docMet(did);
    if (!d) return { fout: { status: 404, error: 'Formulier niet gevonden.' } };
    if (d.soort !== 'formulier') return { fout: { status: 400, error: 'Dit document is geen formulier.' } };
    return { d };
  }

  /* ---- invullen: wie mag lezen, mag antwoorden ---- */
  function vul(key, did, data, kring) {
    const { d, fout } = pak(did);
    if (fout) return fout;
    if (!magLezen(d, key, kring)) return { status: 403, error: 'Dit formulier is niet met u gedeeld.' };
    const mijn = bak()[d.id] && bak()[d.id][key];
    const dicht = !!(d.inhoud && d.inhoud.dicht);
    // kijk: alleen de eigen stand opvragen (al ingevuld? gesloten?), zonder in te sturen
    if (data.kijk) return { status: 200, ingevuld: !!mijn, om: mijn ? mijn.om : null, dicht };
    // gesloten is gesloten: ook een eerder antwoord wordt niet meer vervangen
    if (dicht) return { status: 409, error: 'Dit formulier is gesloten; er kunnen geen antwoorden meer bij.' };
    /* De invuller stuurt mee welke stand zijn scherm toonde. Zette de eigenaar hem
       intussen om, dan gaat er niets in: hij beslist eerst opnieuw. Een scherm van
       voor dit veld stuurt niets mee. */
    const wijze = isAnoniem(d.inhoud) ? 'anoniem' : 'codenaam';
    if (data.wijze != null && data.wijze !== wijze)
      return { status: 409, wijze, error: 'Er is niets verstuurd: dit formulier is intussen omgezet naar ' +
        (wijze === 'anoniem' ? 'anoniem' : 'invullen op codenaam') + '. Lees de uitleg bovenaan en stuur opnieuw in als u dat wilt.' };
    const vragen = (d.inhoud && d.inhoud.vragen) || [];
    const bron = Array.isArray(data.antwoorden) ? data.antwoorden : [];
    // per vraag het antwoord in de vorm van die vraag; wat niet past wordt
    // geen gok maar een leeg antwoord
    const antwoorden = vragen.map((v, i) => {
      const a = bron[i];
      // een overgeslagen vraag is GEEN antwoord: zonder deze regel maakt
      // Number(null) er een 0 van, en telt "niets gekozen" als de eerste optie
      if (a == null || a === '') return v.soort === 'open' ? '' : null;
      if (v.soort === 'keuze') {
        const n = Math.round(Number(a));
        return Number.isFinite(n) && n >= 0 && n < (v.opties || []).length ? n : null;
      }
      if (v.soort === 'schaal') {
        const n = Math.round(Number(a));
        return n >= 1 && n <= 5 ? n : null;
      }
      return String(a).slice(0, 500);
    });
    const iets = antwoorden.some((a, i) => vragen[i].soort === 'open' ? String(a).trim() : a != null);
    if (!iets) return { status: 400, error: 'Vul eerst een antwoord in.' };
    // verplicht is verplicht -- en de fout zegt WELKE vraag er nog openstaat
    for (let i = 0; i < vragen.length; i++) {
      const leeg2 = vragen[i].soort === 'open' ? !String(antwoorden[i]).trim() : antwoorden[i] == null;
      if (vragen[i].verplicht && leeg2)
        return { status: 400, error: 'Vraag ' + (i + 1) + ' is verplicht: ' + (vragen[i].tekst || '(zonder tekst)') };
    }
    const alle = bak();
    if (!alle[d.id]) alle[d.id] = {};
    if (!mijn && Object.keys(alle[d.id]).length >= MAX_INZENDINGEN)
      return { status: 409, error: 'Dit formulier zit vol (' + MAX_INZENDINGEN + ' inzendingen).' };
    alle[d.id][key] = { om: nu(), antwoorden, anoniem: isAnoniem(d.inhoud) };
    save();
    return { status: 200, ok: true, vervangen: !!mijn, aantal: Object.keys(alle[d.id]).length };
  }

  /* ---- de uitslag: voor wie het formulier beheert (mag schrijven) ---- */
  function uitslag(key, did, kring) {
    const { d, fout } = pak(did);
    if (fout) return fout;
    if (!magSchrijven(d, key, kring)) return { status: 403, error: 'De uitslag is voor wie het formulier beheert.' };
    const inzendingen = Object.entries(bak()[d.id] || {});
    const vragen = (d.inhoud && d.inhoud.vragen) || [];
    const anoniem = isAnoniem(d.inhoud);
    const zonderNaam = (z) => anoniem || z.anoniem === true;
    const per = vragen.map((v, i) => {
      const antw = inzendingen.map(([wie, z]) => ({ wie, stil: zonderNaam(z), a: (z.antwoorden || [])[i] }));
      if (v.soort === 'keuze') {
        const telling = (v.opties || []).map(o => ({ optie: o, aantal: 0 }));
        for (const x of antw) if (x.a != null && telling[x.a]) telling[x.a].aantal++;
        return { tekst: v.tekst, soort: 'keuze', telling };
      }
      if (v.soort === 'schaal') {
        const nrs = antw.map(x => x.a).filter(n => n >= 1 && n <= 5);
        const telling = [1, 2, 3, 4, 5].map(n => nrs.filter(x => x === n).length);
        const gemiddelde = nrs.length
          ? Math.round(nrs.reduce((s, n) => s + n, 0) / nrs.length * 10) / 10 : null;
        return { tekst: v.tekst, soort: 'schaal', gemiddelde, telling };
      }
      const teksten = antw.filter(x => String(x.a || '').trim());
      return { tekst: v.tekst, soort: 'open',
        teksten: teksten.filter(x => !x.stil).map(x => ({ van: naamVan(x.wie), tekst: x.a }))
          .concat(teksten.filter(x => x.stil).map(x => x.a).sort().map(tekst => ({ tekst }))) };
    });
    return { status: 200, wijze: anoniem ? 'anoniem' : 'codenaam', aantal: inzendingen.length,
      samenwerken: { classificatie: poort(d, 'lijst').classificatie },
      dicht: !!(d.inhoud && d.inhoud.dicht), vragen: per,
      anoniem: inzendingen.filter(([, z]) => zonderNaam(z)).length,
      // bij codenaam ziet de beheerder wie er invulde; bij anoniem bewust niet
      wie: anoniem ? undefined
        : inzendingen.filter(([, z]) => !zonderNaam(z)).map(([k, z]) => ({ van: naamVan(k), om: z.om })) };
  }

  return { officeVul: vul, officeUitslag: uitslag };
};

/* Inzendingen van voor 22 december 2026 dragen die stand nog niet
   (../../opzet/stemgeheim-overgang.js). Stond hun formulier ooit op anoniem, voor
   zover de bewaarde versies dat nog weten, dan zijn ze anoniem. */
function zonderStand(antwoorden, data) {
  const docs = new Map(Object.values(data.officeDocs || {}).map(d => [d.id, d])), uit = [];
  for (const [did, rijen] of Object.entries(antwoorden)) {
    const d = docs.get(did);
    if (!d || ![d.inhoud, ...(d.versies || []).map(v => v.inhoud)].some(isAnoniem)) continue;
    uit.push(...Object.values(rijen).filter(z => z && z.anoniem === undefined));
  }
  return uit;
}
module.exports.nodig = (antwoorden, data) => zonderStand(antwoorden, data).length > 0;
module.exports.zetOm = (antwoorden, merk, data) => { for (const z of zonderStand(antwoorden, data)) z.anoniem = true; };
