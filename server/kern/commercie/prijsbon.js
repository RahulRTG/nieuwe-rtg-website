/* DE BON ACHTER EEN PRIJSMELDING.

   Een melding zei zelf wat het lid betaalde. Dat kon zolang niemand een knop had;
   met een knop is het een veld waar iemand elk bedrag in typt, en RTG zet het
   verschil recht. Daarom komt wat er BETAALD is hier van de eigen, betaalde bon,
   en zegt het lid alleen wat het bij de zaak zelf ZAG.

   Alleen lezen, behalve `pasPrijsAan`: die verlaagt de prijs op de kaart als de
   zaak de melding erkent, want dat beloven de voorwaarden. Verhogen kan hier niet. */
'use strict';
const { ledenPrijs } = require('../util');

const cent = (euro) => Math.round(Number(euro) * 100);
const nietBetaald = (b) => !b.paid || b.refunded || ['terugbetaald', 'geweigerd', 'geannuleerd'].includes(b.status);

module.exports = ({ orderMetRef, boekingMetRef }) => {
  const bonVan = (ref) => orderMetRef(String(ref || '')) || boekingMetRef(String(ref || '')) || null;

  /* De post die het lid aanwijst, met wat het er echt voor betaalde. Een
     RTG-korting op de bon telt mee: die euro's heeft het lid niet betaald. */
  function post(key, { ref, itemId }) {
    const b = bonVan(ref);
    if (!b || !key || (b.customerKey || b.customerTier) !== key)
      return { status: 404, error: 'Deze bestelling staat niet bij u.' };
    if (nietBetaald(b))
      return { status: 409, error: 'De garantie gaat over wat u betaalde. Deze bestelling is niet betaald, of is al teruggestort.' };
    const basis = { ref: b.ref, supplierCode: b.supplierCode };
    if (!Array.isArray(b.items))
      return { ...basis, itemId: null, naam: (b.service && b.service.name) || 'Boeking', aantal: 1,
        betaaldCenten: Math.max(0, cent(b.price) - cent(b.regieKorting || 0)) };
    const it = b.items.find((x) => x.id === itemId) || (b.items.length === 1 && !itemId ? b.items[0] : null);
    if (!it) return { status: 400, error: 'Kies om welk product het gaat.' };
    const som = b.items.reduce((s, x) => s + cent(x.price) * x.qty, 0);
    const vol = cent(it.price) * it.qty;
    const deel = som > 0 ? Math.round(cent(b.regieKorting || 0) * vol / som) : 0;
    return { ...basis, itemId: it.id, naam: it.name, aantal: it.qty, betaaldCenten: Math.max(0, vol - deel) };
  }

  /* Na een terugstorting is er geen verschil meer om recht te zetten. */
  const teruggestort = (ref) => { const b = ref && bonVan(ref); return !!b && nietBetaald(b); };

  function pasPrijsAan(zaak, itemId, nieuwCenten) {
    const m = itemId && ((zaak && zaak.menu) || []).find((x) => x.id === itemId);
    if (!m || !(nieuwCenten > 0)) return false;
    const publiek = Math.min(Number(m.publiekePrijs != null ? m.publiekePrijs : m.price) || 0, nieuwCenten / 100);
    const leden = ledenPrijs(publiek, m.price);
    if (publiek === m.publiekePrijs && leden === m.price) return false;
    m.publiekePrijs = publiek;
    m.price = leden;
    return true;
  }

  return { post, teruggestort, pasPrijsAan };
};
