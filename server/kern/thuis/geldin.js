/* RTG Thuis, deel "geldin": DE BETALING VAN DE GAST. Tot 5.000 euro in een keer, daarboven in
   delen (./geldstukken.js): elke tik betaalt een deel, en het verblijf gaat pas door als alles
   binnen is. Betaalt hij niet op tijd verder, dan vervalt de boeking en gaat alles terug.

   Wat er binnen is zegt RTG Pay en niet de boeking; `b.delen` is alleen het teken dat er al
   een deel is betaald. Van ./geld.js is de rest. */
'use strict';
const huisklok = require('../../lib/klok').nu;
const { stukken, nr } = require('./geldstukken');
const { ONZEKER } = require('./geldzicht');

module.exports = ({ OPEN, ZELF, geld, pay, vind, save, tijd, cent, euro }) => {
  const poging = require('../../lib/betaalpoging')({ vind, save });
  const delen = b => stukken(geld.totaal(b));
  const heen = (b, i) => ({ codenaam: b.gast, supplierCode: b.ref, idem: nr('thuis:' + b.ref, i), ref: b.ref });
  // is dit deel echt afgeschreven? Alleen lezen.
  const bewijs = (b, i) => { const p = pay(); return p ? p.ontvangstZaak(heen(b, i)) : null; };
  const binnen = (b, i) => !!(bewijs(b, i) || {}).ok;
  const ontvangen = b => delen(b).reduce((s, c, i) => s + (binnen(b, i) ? c : 0), 0);
  // alles binnen? Dan het bewijs, anders wat RTG Pay over het eerste open deel zegt
  const ontvangst = b => { const n = delen(b).length; for (let i = 0; i < n - 1; i++) if (!binnen(b, i)) return bewijs(b, i); return bewijs(b, Math.max(0, n - 1)); };

  /* Waar de gast staat; null bij een gewone betaling in een keer. */
  function voortgang(b) {
    const d = delen(b);
    if (d.length < 2) return null;
    const i = b.delen || b.poging ? d.findIndex((c, k) => !binnen(b, k)) : 0;
    return { van: d.length, nu: i < 0 ? d.length : i + 1, bedrag: d[i < 0 ? d.length - 1 : i] / 100, betaald: d.slice(0, i < 0 ? d.length : i).reduce((s, c) => s + c, 0) / 100 };
  }

  /* Viel het antwoord van de betaling weg en stopt de boeking, dan zegt RTG Pay of er geld is.
     `laat`: dit geld hoort bij een verblijf dat niet doorgaat en gaat dus helemaal terug,
     nooit naar de verhuurder (./geldvrij.js). */
  function vindGastgeld(b) {
    if (!b || b.geld || b.gastWeg || !(b.viaRtg || b.poging || b.delen) || b.status === 'aangevraagd') return false;
    const centen = ontvangen(b);
    if (!centen) return false;
    b.geld = { centen, op: tijd(), terug: [], laat: true }; delete b.poging; delete b.delen; save();
    return true;
  }

  async function betaal(b, deel) {
    const ref = b.ref, d = delen(b), p = pay();
    if (b.geld) return { ok: true, herhaald: true };
    if (!p) return { status: 503, error: 'RTG Pay is niet bereikbaar.' + (b.poging ? ' ' + ONZEKER : ' Er is niets afgeschreven.') };
    const i = deel ? deel - 1 : Math.max(0, d.findIndex((c, k) => !binnen(b, k)));
    poging.begin(ref, { at: tijd() });
    let r;
    try { r = await p.betaalZaak({ ...heen(b, i), centen: d[i], bijlageCenten: 0, soort: 'verblijf', oms: 'Verblijf ' + b.plaats + ', ' + b.van + (d.length > 1 ? ' (deel ' + (i + 1) + ' van ' + d.length + ')' : '') }); }
    catch (e) { r = { status: 503, error: 'De betaling kon niet worden bevestigd. Probeer het opnieuw; je betaalt nooit dubbel.' }; }
    if (r.error) { if (r.status >= 400 && r.status < 500 && !bewijs(b, i)) poging.einde(ref); return { status: r.status || 402, error: r.error, code: r.code }; }
    const nu = vind(ref);
    if (!nu) return { status: 409, error: 'Deze boeking is er niet meer. Neem contact op met RTG.' };
    if (nu.geld && !nu.geld.laat) return { ok: true, herhaald: true }; // een gelijktijdige tik was eerst
    if (nu.status !== OPEN) { // intussen vervallen of geannuleerd: alles gaat meteen terug
      if (!nu.geld) nu.geld = { centen: d.length > 1 ? ontvangen(nu) : d[0], op: tijd(), terug: [] };
      delete nu.poging; delete nu.delen;
      nu.geld.laat = true; nu.terugPct = 100; save(); await geld.terug(nu, geld.vast(nu), 'laat');
      return { status: 409, error: 'Deze boeking loopt niet meer. Het geld gaat terug naar je RTG Pay.' };
    }
    delete nu.poging;
    if (d.length > 1 && !d.every((c, k) => k === i || binnen(nu, k))) {
      nu.delen = true; save();
      return { ok: true, deel: i + 1, melding: 'Deel ' + (i + 1) + ' van ' + d.length + ' is betaald. Je verblijf gaat door zodra alles betaald is.' };
    }
    nu.geld = { centen: geld.totaal(nu), op: tijd(), terug: [] }; delete nu.delen;
    nu.status = 'bevestigd'; delete nu.betaalVoor; save();
    return { ok: true };
  }

  /* De gast betaalt precies het bedrag dat hij zag, en bij delen precies het deel dat hij zag. */
  async function betaalDoorGast(codenaam, data) {
    const b = vind(String((data || {}).ref || ''));
    if (!b || b.gast !== codenaam) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.geld) return { ok: true, herhaald: true };
    if (b.status !== OPEN) return { status: 409, error: b.status === 'aangevraagd' ? 'De host heeft nog niet geantwoord. Je betaalt pas daarna.' : 'Deze boeking wacht niet op betaling.' };
    if (Date.parse(b.betaalVoor) <= huisklok()) return { status: 409, error: 'De tijd om te betalen is voorbij. Boek opnieuw als de dagen nog vrij zijn.' };
    const gezien = data.totaal, totaal = geld.totaal(b), v = voortgang(b), deel = v ? Number(data.deel) : 0;
    if (v && Number.isInteger(deel) && deel >= 1 && deel < v.nu) return { ok: true, herhaald: true, deel }; // dit deel was er al
    if (gezien == null || gezien === '' || cent(gezien) !== totaal || (v && deel !== v.nu)) return { status: 409, code: 'BEVESTIG_BEDRAG', totaal: totaal / 100, ...(v ? { delen: v } : {}),
      error: 'Dit verblijf kost ' + euro(totaal) + (v ? '. Je betaalt dat in ' + v.van + ' delen; nu is deel ' + v.nu + ' aan de beurt: ' + euro(cent(v.bedrag)) + '.' : '. Bevestig dit bedrag om te betalen.') };
    if (!geld.open() && !(ontvangst(b) || {}).ok) { geld.zelfAfspreken(b); save(); return { ok: true, zelfAfspreken: true, melding: 'Betalen via RTG kan nu niet. Je boeking gaat door' + (b.poging ? '. ' + ONZEKER + ' Spreek de betaling af met de host.'
      : b.delen ? '. Wat je al betaalde, gaat vanzelf terug naar je RTG Pay. Spreek de betaling af met de host.' : ' en er is niets afgeschreven. ' + ZELF) }; }
    return betaal(b, deel);
  }

  return { ontvangst, vindGastgeld, betaal, betaalDoorGast, voortgang };
};
