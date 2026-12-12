'use strict';
/* DE TWEE AFNEMERS VAN verbindCode die geen route zijn: de wervingscode bij het
   registreren (routes/auth/account.js) en de aanname vanuit een sollicitatie.
   Afgesplitst uit ./uitnodiging-claim.js, dat over de claim zelf gaat en
   anders over de omvanggrens van keuringsregel 13 ging (N36). Allebei geven
   ze alleen een uitslag door en nooit het hele antwoord van verbindCode. */
const { idVanKey } = require('../../../lib/lidsleutel');

module.exports = (ctx, verbindCode, verbind) => {
  const { accounts } = ctx;
  // Deze afnemer gebruikt de opgeslagen sollicitatie en haar account. De
  // claimmotor houdt dezelfde intrekkings-, claim- en activatieregels.
  const verbindAanname = (lid, sollicitatieId, supplier) => verbind(lid, sollicitatieId, {}, supplier,
    bron => (bron[supplier] || []).find(inv => inv && inv.supplierCode === supplier &&
      inv.aanname && inv.aanname.sollicitatieId === sollicitatieId &&
      inv.aanname.memberId === Number(lid.id)), true);

  async function wisselCodeIn(lid, kassacode) {
    if (!lid || !kassacode) return null;
    try {
      const v = await verbindCode(lid, kassacode, {}, null);
      return v && v.ok
        ? { code: v.s.code, bedrijf: v.s.name, staffId: v.staff.id,
          role: v.invite.role, ...(v.pin ? { pin: v.pin } : {}) }
        : null;
    } catch (e) { return null; }
  }

  /* Besluit van de eigenaar, 19 oktober 2026: aannemen koppelt de nieuwe
     medewerker direct aan zijn eigen account, zonder kassacode. Sinds
     solliciteren een account vraagt, heeft elke sollicitatie een sleutel en
     loopt aannemen dus altijd hierlangs (test/staffinvite.test.js). */
  async function neemAan(supplier, uitgegeven, sollicitatieKey, sollicitatieId) {
    const id = idVanKey(sollicitatieKey);
    if (id == null) return null;
    const lid = accounts.getUserById(id);
    if (!lid || (accounts.isActief && !accounts.isActief(lid))) return sollicitatieId
      ? { status: 409, error: 'Het account van deze sollicitant is niet meer actief.' } : null;
    const v = sollicitatieId
      ? await verbindAanname(lid, sollicitatieId, supplier.code)
      : await verbindCode(lid, uitgegeven.kassacode, {}, supplier.code);
    return v && v.ok ? { staffId: v.staff.id, naam: v.naam, dienstverband: v.dienstverband || null,
      ...(v.herhaald ? { herhaald: true } : {}) } : (sollicitatieId ? v : null);
  }

  return { wisselCodeIn, neemAan };
};
