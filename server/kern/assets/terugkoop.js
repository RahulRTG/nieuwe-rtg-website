/* Shared-assets (deelmodule): EEN TERUGKOOP UITBETALEN.

   RTG boekt zelf terug, veilig en misbruikbestendig (besluit eigenaar, 29
   december 2026). Tot die dag betaalde de gedeelde kantoorcode met een klik tot
   5.000 euro uit, en daarboven kon het niet.

   WIE: twee mensen op naam, nooit dezelfde, en nooit de houder van het ticket.
   De route (routes/kantoren/terugkoop.js) regelt de passkeys en de geldketen;
   hier wordt het nog eens gekeurd, want dit is de plek waar het geld beweegt.

   WAT: alleen een ticket waarvoor aantoonbaar betaald is. Zonder die eis kon een
   ticket van voor de aanvraagplicht, waar nooit geld voor binnenkwam, geld
   opleveren. Ligt de betaling ter controle of ging zij terug, dan wacht dit.

   WAARHEEN: de RTG Rekening van het lid. Heeft het er geen, dan RTG Pay tot de
   grens daarvan. De weg ligt vast VOOR er betaald wordt: opende het lid na een
   afgebroken poging een rekening, dan betaalde de volgende poging anders nog
   eens, langs de andere weg.

   Bezit geen opslag: verzoeken en tickets komen via ./kantoor.js. */
'use strict';
const PAY_MAX_CENTEN = 500000; // per boeking, kern/pay/stand.js#MAX_CENTEN
const BETAALD = ['BEVESTIGD', 'TERUGBETALING_WACHT', 'GEDEELTELIJK_TERUGBETAALD'];

/* Klopt het geld onder dit ticket? Null als het klopt, anders de reden. */
function herkomstFout(t, betaalWaarheid) {
  if (t.overname && t.overname.centen > 0) return null;
  const w = t.betalingId && betaalWaarheid ? betaalWaarheid.van(t.betalingId) : null;
  if (!w) return 'Bij dit ticket hoort geen bevestigde betaling.';
  return BETAALD.includes(w.status) ? null : 'De betaling van dit ticket is niet in orde (' + w.status + '); RTG zoekt dat eerst uit.';
}

module.exports = (ctx, { verzoekVan, ticketVan }) => {
  const { vastleggen, save, schoon, notify, pay, bank, betaalWaarheid, nu, kasAdd } = ctx;
  const nee = (status, error) => ({ status, error });
  const leg = async (fn) => { if (vastleggen) return vastleggen(fn); fn(); save(); return null; };

  function kiesWeg(v) {
    if (v.weg) return v.weg;
    const b = bank && bank(), iban = b && b.bankBetaalrekeningVan ? b.bankBetaalrekeningVan(v.codenaam) : null;
    if (iban) return { soort: 'rekening', iban };
    return v.waarde * 100 <= PAY_MAX_CENTEN ? { soort: 'pay' } : null;
  }

  // Alles wat uitbetalen tegenhoudt, zonder iets te schrijven. `mensen`: wie erbij betrokken is.
  function blik(id, mensen = []) {
    const v = verzoekVan(id);
    if (!v || v.status !== 'aangevraagd') return nee(404, 'Terugkoopverzoek niet gevonden (of er is al over besloten).');
    if (mensen.some(m => !m)) return nee(403, 'Een terugkoop betaalt een mens van RTG op naam uit; met de gedeelde kantoorcode kan dat niet.');
    if (mensen.includes(v.key)) return nee(403, 'De terugkoop van uw eigen ticket behandelt een ander.');
    const t = ticketVan(v.ticketId);
    if (!t || t.key !== v.key || t.status !== 'uitstap-aangevraagd') return nee(409, 'Het ticket bij dit verzoek staat niet meer op naam van dit lid klaar voor terugkoop.');
    const fout = herkomstFout(t, betaalWaarheid);
    if (fout) return nee(409, fout + ' Uitbetalen kan niet.');
    const weg = kiesWeg(v);
    return { ok: true, id: v.id, centen: v.waarde * 100, assetNaam: v.assetNaam, codenaam: v.codenaam, weg: weg && weg.soort,
      ...(weg ? {} : { status: 409, ok: false, error: 'Dit bedrag past niet in RTG Pay (hooguit € ' + PAY_MAX_CENTEN / 100 + '). Het lid opent eerst een RTG Rekening in de app; daarna kan RTG het daarheen betalen.' }) };
  }

  const regel = (v) => {
    const t = ticketVan(v.ticketId) || {}, b = blik(v.id);
    return { id: v.id, codenaam: v.codenaam, waarde: v.waarde, uiterlijk: v.uiterlijk, betaald: t.prijs || null, weg: b.weg || null, bezwaar: b.ok ? null : b.error };
  };

  async function assetTerugkoopUit(id, { door, tweede } = {}) {
    const b = blik(id, [door, tweede]);
    if (!b.ok) return b;
    if (door === tweede) return nee(403, 'De tweede handtekening komt van een ander.');
    const v = verzoekVan(id);
    if (!v.weg) {
      const mis = await leg(() => { const x = verzoekVan(id); if (!x.weg) x.weg = kiesWeg(x); });
      if (mis) return mis;
    }
    const { codenaam, assetNaam, waarde, weg } = verzoekVan(id);
    const oms = 'Terugkoop ' + assetNaam + ' (RTG Asset)', idem = 'terugkoop-' + v.id;
    let r;
    try {
      r = weg.soort === 'rekening' ? await bank().bankHuisUit({ codenaam, iban: weg.iban, centen: waarde * 100, oms, idem })
        : await pay.huisUit({ aanCodenaam: codenaam, centen: waarde * 100, oms, idem });
    } catch (e) { r = { onzeker: true, error: e.message }; }
    if (!r || !r.ok) {
      // Een duidelijke weigering bewoog niets: dan mag een volgende poging een andere weg kiezen.
      if (r && !r.onzeker && r.status && r.status < 500) await leg(() => { const x = verzoekVan(id); if (x.status === 'aangevraagd') delete x.weg; });
      return nee(409, 'Niet uitbetaald; het verzoek blijft open. ' + ((r && r.error) || 'De betaallaag gaf geen antwoord.'));
    }
    let was = false;
    const mis = await leg(() => {
      const x = verzoekVan(id); // na het wachten opnieuw gelezen: een gelijktijdige tik kan eerst zijn geweest
      if (!x) throw new Error('Het betaalde terugkoopverzoek ontbreekt bij de vastlegging.');
      if (x.status !== 'aangevraagd') { was = true; return; }
      const t = ticketVan(x.ticketId);
      Object.assign(x, { status: 'uitbetaald', uitbetaaldAt: nu(), door, tweede, boeking: r.boeking || null });
      if (t) { t.status = 'uitgestapt'; t.uitstap = { waarde: x.waarde, at: nu(), soort: 'terugkoop' }; }
      kasAdd(x.assetId, -x.waarde * 100);
    });
    if (mis) return mis;
    if (!was) notify(v.key, { icon: 'betalen', title: 'Terugkoop uitbetaald: ' + assetNaam, scope: 'assets',
      body: '€ ' + waarde + (weg.soort === 'rekening' ? ' staat op uw RTG Rekening.' : ' staat in uw tegoed bij RTG Pay.') + ' Het ticket is terug in de pool.' });
    return { ok: true, waarde, weg: weg.soort, boeking: r.boeking || null, ...(was ? { herhaald: true } : {}) };
  }

  // Afwijzen beweegt geen geld: het lid houdt zijn ticket en leest waarom.
  function assetTerugkoopAfwijzen(id, { door, reden } = {}) {
    const v = verzoekVan(id), waarom = schoon(reden, 300);
    if (!v || v.status !== 'aangevraagd') return nee(404, 'Terugkoopverzoek niet gevonden (of er is al over besloten).');
    if (!door) return nee(403, 'Een afwijzing neemt een mens van RTG op naam.');
    if (door === v.key) return nee(403, 'De terugkoop van uw eigen ticket behandelt een ander.');
    if (v.weg) return nee(409, 'Er is al een uitbetaling gestart. Rond die eerst af; daarna is afwijzen niet meer nodig.');
    if (String(waarom || '').trim().length < 10) return nee(400, 'Geef een reden van ten minste tien tekens; die leest het lid.');
    Object.assign(v, { status: 'afgewezen', besluit: { door, reden: waarom, at: nu() } });
    const t = ticketVan(v.ticketId);
    if (t && t.status === 'uitstap-aangevraagd') t.status = 'actief';
    save();
    notify(v.key, { icon: 'agenda', title: 'Terugkoop niet doorgegaan: ' + v.assetNaam, body: 'U houdt uw ticket. Reden: ' + waarom, scope: 'assets' });
    return { ok: true };
  }

  return { regel, assetTerugkoopBlik: blik, assetTerugkoopUit, assetTerugkoopAfwijzen };
};
module.exports.herkomstFout = herkomstFout;
