/* RTG Thuis, deel "geld": DE GAST BETAALT VIA RTG PAY EN DE VERHUURDER KRIJGT HET 1 DAG
   NA VERTREK. Besluit van de eigenaar, 30 december 2026 (GELD.md, "Verblijven bij RTG Thuis").

   WANNEER. Zodra de verhuurder ja zegt, of meteen bij een huis dat je direct boekt. Tot
   de gast betaalt staan de dagen voor hem vast; betaalt hij niet op tijd, dan vervalt het.

   WAAR HET GELD STAAT. Op een eigen rekening per verblijf in RTG Pay, de ref van de
   boeking. Niemand kan daar iets mee: geen lid, geen zaak, en RTG telt het niet als
   eigen geld. Gast en verhuurder zien allebei wat er vaststaat en tot wanneer.

   HET MAG IN PRODUCTIE PAS OPEN via een betaalpartner die later uitbetaalt. Dat bewaakt een
   eigen poort, `geld.verblijf_vasthouden` (../vrijgave/), naast die van RTG Pay zelf. Dicht
   of niet te lezen: dan spreken gast en verhuurder de betaling zelf af, en vervalt er niets
   omdat er niet via RTG is betaald. Wat al vaststaat wordt altijd afgewikkeld.

   VASTE SLEUTELS. `thuis:<ref>` heen, `thuis-terug:<ref>:<waarom>` terug en een
   economische sleutel voor de verhuurder. Een tweede tik of een herstart boekt niets extra.
   Altijd eerst het geld en dan de stand. De betaling zelf: ./geldin.js. Wie beslist over een
   klacht: ./geldvrij.js. */
'use strict';
const { OPEN, terugPctVoor, beleidVan } = require('./annuleren');
const { datumIn, plusDagen } = require('../tijdzone');
const huisklok = require('../../lib/klok').nu;
const { MAX_TOTAAL, MAX_BOEKING, stukken, nr } = require('./geldstukken');
const UUR = 3600000;
const cent = n => Math.round((Number(n) || 0) * 100);
const ZELF = 'RTG schrijft niets af. Spreek de betaling af met de host.';
const euro = c => '\u20AC\u00A0' + (c / 100).toFixed(2).replace('.', ',');

const maakZicht = require('./geldzicht');

module.exports = ({ payVan, klachtVan, boekingen, huizen, save, ANNULERING }) => {
  const pay = () => { try { return (payVan && payVan()) || null; } catch (e) { return null; } };
  const vind = ref => boekingen().find(x => x.ref === ref);
  const tijd = () => new Date(huisklok()).toISOString();
  const totaal = b => cent(b.prijsopbouw && b.prijsopbouw.totaal);
  const terugTotaal = b => ((b.geld && b.geld.terug) || []).reduce((s, t) => s + t.centen, 0);
  const som = (rij, f) => (rij || []).reduce((s, x) => s + f(x), 0);
  // wat er nu nog vaststaat voor dit verblijf; `uit`: wat van een uitbetaling in stukken al weg is.
  // een voorschot van RTG komt erbij, en wat daarvoor is ingehouden gaat eraf (./geldvoorschot.js)
  const vast = b => (b.geld ? b.geld.centen + som(b.geld.voorschot, v => v.centen) - terugTotaal(b) - som(b.geld.inhoud, i => (i.op ? i.centen : 0)) - (b.geld.vrij ? b.geld.vrij.centen : b.geld.uit || 0) : 0);
  // loopt er een klacht? Niet kunnen lezen is niet hetzelfde als geen klacht
  const klachtOpen = b => { if (!klachtVan) return false; try { return !!klachtVan(b.ref); } catch (e) { return true; } };
  const vrijVanaf = b => plusDagen(b.tot, 1);

  // mag er nu nieuw geld vaststaan? Geen antwoord is nee.
  const open = () => { try { return pay().vrijgavePoort.verblijfVasthouden() === null; } catch (e) { return false; } };
  /* Boven 5.000 euro in delen (./geldin.js). Boven het maximum, of met de poort dicht, spreken zij het zelf af. */
  const kan = opbouw => open() && cent(opbouw.totaal) > 0 && cent(opbouw.totaal) <= MAX_TOTAAL;

  /* Twee uur bij direct boeken (een dag als het in delen gaat), twee dagen nadat de verhuurder ja zei; nooit voorbij de
     dag van aankomst, en altijd minstens een uur. */
  function zetTermijn(b, direct) {
    const nu = huisklok(), eind = Date.parse(b.van + 'T23:00:00Z');
    b.betaalVoor = new Date(Math.max(nu + UUR, Math.min(nu + (!direct ? 48 : totaal(b) > MAX_BOEKING ? 24 : 2) * UUR, eind))).toISOString();
  }

  /* De poort ging dicht terwijl er nog niet betaald was: de boeking gaat door, zonder RTG. */
  function zelfAfspreken(b) {
    delete b.viaRtg; delete b.betaalVoor;
    if (b.status === OPEN) b.status = 'bevestigd';
    b.betaling = ZELF;
  }

  /* Een deel terug naar de gast. `waarom` hoort bij een gebeurtenis en maakt de sleutel.
     Is de gast weg, dan bestaat zijn rekening niet meer: dan boekt de software niets. */
  async function terug(b, centen, waarom) {
    if (!b.geld || centen <= 0) return { ok: true, centen: 0 };
    // `van` is het hele bedrag als het in stukken gaat; was dat nog niet af, dan gaat het hier verder
    const al = b.geld.terug.find(t => t.waarom === waarom), gedaan = al ? som(b.geld.terug, t => (t.waarom === waarom || t.waarom.startsWith(waarom + ':') ? t.centen : 0)) : 0;
    if (al && gedaan >= (al.van || 0)) return { ok: true, centen: al.van || al.centen, herhaald: true };
    if (al) centen = al.van;
    if (centen - gedaan > vast(b)) return { status: 409, error: 'Er staat nog ' + euro(vast(b)) + ' vast; meer kan er niet terug.' };
    if (b.gastWeg) { if (!b.geld.zelfRegelen) { b.geld.zelfRegelen = centen; save(); } return { ok: true, centen: 0, zelfRegelen: true }; }
    const p = pay(), ref = b.ref;
    if (!p) return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
    // boven de grens van een boeking in stukken; elk stuk staat meteen op de boeking
    for (const [i, c] of stukken(centen).entries()) {
      const merk = nr(waarom, i);
      if ((vind(ref) || b).geld.terug.some(t => t.waarom === merk)) continue;
      let r;
      try { r = await p.terugZaak({ codenaam: b.gast, supplierCode: ref, centen: c, bijlageCenten: 0, oms: 'Terug van verblijf ' + b.plaats, ref, idem: nr('thuis-terug:' + ref + ':' + waarom, i) }); }
      catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt' + (i ? '; RTG probeert de rest vanzelf opnieuw.' : '; er is niets veranderd.') }; }
      if (r.error) return { status: r.status || 409, error: r.error };
      const nu = vind(ref) || b;
      if (!nu.geld.terug.some(t => t.waarom === merk)) { nu.geld.terug.push({ centen: c, waarom: merk, op: tijd(), ...(centen > c ? { van: centen } : {}) }); save(); }
    }
    return { ok: true, centen };
  }

  /* Wat de gast krijgt als hij nu annuleert, en wat hij nog krijgt van een afgezegd verblijf. */
  const deel = (b, pct) => Math.min(vast(b), Math.max(0, Math.round(b.geld.centen * pct / 100) - terugTotaal(b)));
  const annuleerNu = b => { const pct = terugPctVoor(b, beleidVan(huizen()[b.huisId])); return { pct, centen: b.geld ? deel(b, pct) : 0 }; };

  const geldin = require('./geldin')({ OPEN, ZELF, pay, vind, save, tijd, cent, euro, geld: { totaal, vast, terug, open, zelfAfspreken } });
  const { zicht, restzin } = maakZicht({ OPEN, voortgang: geldin.voortgang, totaal, vast, terugTotaal, vrijVanaf, klachtOpen, euro, beleid: b => ANNULERING[beleidVan(huizen()[b.huisId])] });

  return { ...geldin, OPEN, ZELF, open, zelfAfspreken, kan, zetTermijn, restzin, terugTotaal, terug, vast, klachtOpen, vrijVanaf, deel, annuleerNu, zicht, euro, pay, vind,
    vandaag: () => datumIn() };
};
