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
   Altijd eerst het geld en dan de stand. Wie beslist over een klacht: ./geldvrij.js. */
'use strict';
const { OPEN, terugPctVoor, beleidVan } = require('./annuleren');
const { datumIn, plusDagen } = require('../tijdzone');
const huisklok = require('../../lib/klok').nu;
const UUR = 3600000, MAX_CENTEN = 500000;
const cent = n => Math.round((Number(n) || 0) * 100);
const ZELF = 'RTG schrijft niets af. Spreek de betaling af met de host.';
const euro = c => '\u20AC\u00A0' + (c / 100).toFixed(2).replace('.', ',');

const ONZEKER = 'Er kwam geen bevestiging van je betaling. Is er toch iets afgeschreven, dan gaat dat vanzelf terug naar je RTG Pay.';

module.exports = ({ payVan, klachtVan, boekingen, huizen, save, ANNULERING }) => {
  const pay = () => { try { return (payVan && payVan()) || null; } catch (e) { return null; } };
  const vind = ref => boekingen().find(x => x.ref === ref);
  const poging = require('../../lib/betaalpoging')({ vind, save });
  const tijd = () => new Date(huisklok()).toISOString();
  const totaal = b => cent(b.prijsopbouw && b.prijsopbouw.totaal);
  const terugTotaal = b => ((b.geld && b.geld.terug) || []).reduce((s, t) => s + t.centen, 0);
  // wat er nu nog vaststaat voor dit verblijf
  const vast = b => (b.geld ? b.geld.centen - terugTotaal(b) - (b.geld.vrij ? b.geld.vrij.centen : 0) : 0);
  // loopt er een klacht? Niet kunnen lezen is niet hetzelfde als geen klacht
  const klachtOpen = b => { if (!klachtVan) return false; try { return !!klachtVan(b.ref); } catch (e) { return true; } };
  const vrijVanaf = b => plusDagen(b.tot, 1);

  // mag er nu nieuw geld vaststaan? Geen antwoord is nee.
  const open = () => { try { return pay().vrijgavePoort.verblijfVasthouden() === null; } catch (e) { return false; } };
  /* Boven het maximum per betaling, of met de poort dicht, spreken zij het zelf af. */
  const kan = opbouw => open() && cent(opbouw.totaal) > 0 && cent(opbouw.totaal) <= MAX_CENTEN;

  /* Twee uur bij direct boeken, twee dagen nadat de verhuurder ja zei; nooit voorbij de
     dag van aankomst, en altijd minstens een uur. */
  function zetTermijn(b, direct) {
    const nu = huisklok(), eind = Date.parse(b.van + 'T23:00:00Z');
    b.betaalVoor = new Date(Math.max(nu + UUR, Math.min(nu + (direct ? 2 : 48) * UUR, eind))).toISOString();
  }

  /* De poort ging dicht terwijl er nog niet betaald was: de boeking gaat door, zonder RTG. */
  function zelfAfspreken(b) {
    delete b.viaRtg; delete b.betaalVoor;
    if (b.status === OPEN) b.status = 'bevestigd';
    b.betaling = ZELF;
  }

  const heen = b => ({ codenaam: b.gast, supplierCode: b.ref, idem: 'thuis:' + b.ref, ref: b.ref });
  // is er voor dit verblijf echt afgeschreven? Alleen lezen.
  const ontvangst = b => { const p = pay(); return p ? p.ontvangstZaak(heen(b)) : null; };

  /* Viel het antwoord van de betaling weg en stopt de boeking, dan zegt RTG Pay of er geld is.
     `laat`: dit geld hoort bij een verblijf dat niet doorgaat en gaat dus helemaal terug,
     nooit naar de verhuurder (./geldvrij.js). */
  function vindGastgeld(b) {
    if (!b || b.geld || b.gastWeg || !(b.viaRtg || b.poging) || b.status === 'aangevraagd') return false;
    if (!(ontvangst(b) || {}).ok) return false;
    b.geld = { centen: totaal(b), op: tijd(), terug: [], laat: true }; delete b.poging; save();
    return true;
  }

  async function betaal(b) {
    const ref = b.ref, centen = totaal(b), p = pay();
    if (b.geld) return { ok: true, herhaald: true };
    if (!p) return { status: 503, error: 'RTG Pay is niet bereikbaar.' + (b.poging ? ' ' + ONZEKER : ' Er is niets afgeschreven.') };
    poging.begin(ref, { at: tijd() });
    let r;
    try { r = await p.betaalZaak({ ...heen(b), centen, bijlageCenten: 0, soort: 'verblijf', oms: 'Verblijf ' + b.plaats + ', ' + b.van }); }
    catch (e) { r = { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; je betaalt nooit dubbel.' }; }
    if (r.error) { if (r.status >= 400 && r.status < 500 && !ontvangst(b)) poging.einde(ref); return { status: r.status || 402, error: r.error, code: r.code }; }
    const nu = vind(ref);
    if (!nu) return { status: 409, error: 'Deze boeking is er niet meer. Neem contact op met RTG.' };
    if (nu.geld && !nu.geld.laat) return { ok: true, herhaald: true }; // een gelijktijdige tik was eerst
    if (!nu.geld) nu.geld = { centen, op: tijd(), terug: [] };
    delete nu.poging;
    if (nu.status !== OPEN) { // intussen vervallen of geannuleerd: alles gaat meteen terug
      nu.geld.laat = true; nu.terugPct = 100; save(); await terug(nu, vast(nu), 'laat');
      return { status: 409, error: 'Deze boeking loopt niet meer. Het geld gaat terug naar je RTG Pay.' };
    }
    nu.status = 'bevestigd'; delete nu.betaalVoor; save();
    return { ok: true };
  }

  /* De gast betaalt precies het bedrag dat hij zag. */
  async function betaalDoorGast(codenaam, data) {
    const b = vind(String((data || {}).ref || ''));
    if (!b || b.gast !== codenaam) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.geld) return { ok: true, herhaald: true };
    if (b.status !== OPEN) return { status: 409, error: b.status === 'aangevraagd' ? 'De host heeft nog niet geantwoord. Je betaalt pas daarna.' : 'Deze boeking wacht niet op betaling.' };
    if (Date.parse(b.betaalVoor) <= huisklok()) return { status: 409, error: 'De tijd om te betalen is voorbij. Boek opnieuw als de dagen nog vrij zijn.' };
    const gezien = data.totaal;
    if (gezien == null || gezien === '' || cent(gezien) !== totaal(b)) return { status: 409, code: 'BEVESTIG_BEDRAG', totaal: totaal(b) / 100,
      error: 'Dit verblijf kost ' + euro(totaal(b)) + '. Bevestig dit bedrag om te betalen.' };
    if (!open() && !(ontvangst(b) || {}).ok) { zelfAfspreken(b); save(); return { ok: true, zelfAfspreken: true, melding: b.poging ? 'Betalen via RTG kan nu niet. Je boeking gaat door. ' + ONZEKER + ' Spreek de betaling af met de host.'
      : 'Betalen via RTG kan nu niet. Je boeking gaat door en er is niets afgeschreven. ' + ZELF }; }
    return betaal(b);
  }

  /* Een deel terug naar de gast. `waarom` hoort bij een gebeurtenis en maakt de sleutel.
     Is de gast weg, dan bestaat zijn rekening niet meer: dan boekt de software niets. */
  async function terug(b, centen, waarom) {
    if (!b.geld || centen <= 0) return { ok: true, centen: 0 };
    const al = b.geld.terug.find(t => t.waarom === waarom);
    if (al) return { ok: true, centen: al.centen, herhaald: true };
    if (centen > vast(b)) return { status: 409, error: 'Er staat nog ' + euro(vast(b)) + ' vast; meer kan er niet terug.' };
    if (b.gastWeg) { if (!b.geld.zelfRegelen) { b.geld.zelfRegelen = centen; save(); } return { ok: true, centen: 0, zelfRegelen: true }; }
    const p = pay(), ref = b.ref;
    if (!p) return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
    let r;
    try { r = await p.terugZaak({ codenaam: b.gast, supplierCode: ref, centen, bijlageCenten: 0, oms: 'Terug van verblijf ' + b.plaats, ref, idem: 'thuis-terug:' + ref + ':' + waarom }); }
    catch (e) { r = { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
    if (r.error) return { status: r.status || 409, error: r.error };
    const nu = vind(ref) || b;
    if (!nu.geld.terug.some(t => t.waarom === waarom)) { nu.geld.terug.push({ centen, waarom, op: tijd() }); save(); }
    return { ok: true, centen };
  }

  /* Wat de gast krijgt als hij nu annuleert, en wat hij nog krijgt van een afgezegd verblijf. */
  const deel = (b, pct) => Math.min(vast(b), Math.max(0, Math.round(b.geld.centen * pct / 100) - terugTotaal(b)));
  const annuleerNu = b => { const pct = terugPctVoor(b, beleidVan(huizen()[b.huisId])); return { pct, centen: b.geld ? deel(b, pct) : 0 }; };

  const { zicht, restzin } = require('./geldzicht')({ OPEN, ONZEKER, totaal, vast, terugTotaal, vrijVanaf, klachtOpen, euro, beleid: b => ANNULERING[beleidVan(huizen()[b.huisId])] });

  return { OPEN, ZELF, open, zelfAfspreken, kan, zetTermijn, ontvangst, vindGastgeld, restzin, terugTotaal, betaal, betaalDoorGast, terug, vast, klachtOpen, vrijVanaf, deel, annuleerNu, zicht, euro, pay, vind,
    vandaag: () => datumIn() };
};
