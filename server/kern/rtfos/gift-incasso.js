/* Foundation OS, deel "gift-incasso": het incassocontract van de stichting en
   wat er klaarstaat voor de dag dat het er is (GIFT.md par. 8 en 10).

   DIT INT NIETS, OOK NIET MET EEN CONTRACT ERIN. Het contract sluit de stichting
   met haar bank; hier legt de boardroom vast DAT het er is en onder welk
   incassant-ID. De koppeling met die bank is een tweede stap, want elke bank
   levert zijn eigen weg aan. Tot die er is, draagt elk antwoord `geindNu: false`.

   EN DE REKENINGNUMMERS STAAN HIER NIET. RTG bewaart er vier tekens van
   (../machtiging.js, regel 3). Een bank heeft het hele nummer nodig, dus een
   gever geeft dat straks bij de bank zelf op. Dat staat op het scherm, zodat
   niemand denkt dat een druk op de knop genoeg is.

   GEEN NAMEN IN HET OVERZICHT: een codenaam, een kenmerk en een bedrag. */
'use strict';
const iban = require('../../iban');

/* Een incassant-ID (Creditor Identifier): land, controlegetal, drie tekens die
   de bank vrij geeft (meestal ZZZ) en het landelijke nummer. Die drie vrije
   tekens tellen NIET mee in de proef; verder is het de proef van een IBAN. */
function incassantId(v) {
  const id = iban.normaliseer(v);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/.test(id)) return null;
  return iban.geldig(id.slice(0, 4) + id.slice(7)) ? id : null;
}

module.exports = (ctx) => {
  const { nu, schoon, S, audit, euro, save } = ctx;
  const contract = () => S().giftincasso || null;

  function overzicht() {
    const c = contract();
    const lopend = (S().maandgiften || []).filter(a => a.actief);
    const rijen = lopend.filter(a => a.weg === 'machtiging');
    const som = r => euro(r.reduce((n, a) => n + a.centen, 0));
    const vraagt = [];
    if (!c) vraagt.push('De stichting sluit een incassocontract met haar bank en krijgt een incassant-ID op haar eigen naam.');
    vraagt.push('De bank en RTG leggen de koppeling waarlangs een incasso wordt aangeleverd. Die is er nog niet.');
    vraagt.push('Elke gever geeft het volledige rekeningnummer bij de bank op. RTG bewaart alleen de laatste vier tekens.');
    return { ok: true, geindNu: false, contract: c, vraagt,
      uitleg: c
        ? 'Het contract is vastgelegd. Er wordt nog niets ge\u00efnd: de koppeling met de bank ontbreekt.'
        : 'Er is geen incassocontract. Machtigingen worden vastgelegd en er wordt niets ge\u00efnd.',
      samenMetPas: { aantal: lopend.length - rijen.length, perMaand: som(lopend.filter(a => a.weg === 'pas')) },
      machtigingen: { aantal: rijen.length, perMaand: som(rijen),
        rijen: rijen.map(a => ({ codenaam: a.codenaam, kenmerk: a.machtiging && a.machtiging.kenmerk,
          euro: euro(a.centen), stad: a.stadNaam, sinds: a.at })) } };
  }

  /* Alleen de boardroom -- de poort staat op de route. */
  function contractZet(b, wie) {
    b = b || {};
    const door = schoon(wie, 60) || 'boardroom';
    if (b.contract === null) {
      if (!contract()) return { status: 404, error: 'Er is geen incassocontract vastgelegd.' };
      S().giftincasso = null;
      audit(door, 'giftincasso.weg', 'contract', '');
      save();
      return overzicht();
    }
    const id = incassantId(b.incassantId);
    if (!id) return { status: 400, error: 'Dit incassant-ID klopt niet. Het staat in het contract met de bank en begint in Nederland met NL.' };
    const bank = schoon(b.bank, 60), kenmerk = schoon(b.kenmerk, 60), vanaf = String(b.vanaf || '');
    if (!bank || !kenmerk) return { status: 400, error: 'Noteer de bank en het kenmerk van het contract, zodat het stuk terug te vinden is.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(vanaf) || Number.isNaN(Date.parse(vanaf)))
      return { status: 400, error: 'Vanaf welke datum geldt het contract?' };
    S().giftincasso = { incassantId: id, bank, kenmerk, vanaf, door, at: nu() };
    audit(door, 'giftincasso.contract', kenmerk, bank + ', vanaf ' + vanaf);
    save();
    return overzicht();
  }

  return { overzicht, contractZet };
};
module.exports.incassantId = incassantId;
