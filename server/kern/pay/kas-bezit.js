/* WIE DE CLAIM OP EEN KASCODE HEEFT (kern/pay/kas-bezit.js): elke overgang in EEN collectietransactie van ./kasbak.js.
   Wat er daarna met het geld gebeurt, staat in ./kas-claim.js.

   DE CLAIM WEET BIJ WELKE BON ZIJ HOORT, als de kassa dat erbij zegt (`bon`). Dan heeft "is deze verkoop betaald?" altijd
   een antwoord (`vanBon`), ook als het antwoord van de eerste poging verloren ging. En dan gaat het bonnummer voor de
   code: een bon die al een claim heeft, houdt die claim, in welke vorm of met welke nieuwe code de klant ook terugkomt.
   Zo wordt een bon nooit twee keer betaald. */
'use strict';

const LEASE_MS = 60000;
const NIET = { status: 404, error: 'Deze betaalcode is niet (meer) geldig.' };
// de zaak zelf hoort erbij voor welke bon een code gebruikt is, een ander niet
const gebruikt = (r, zaak) => (r.claim && r.claim.bon && r.claim.supplierCode === zaak ? { ...NIET, bon: r.claim.bon } : NIET);

module.exports = ({ bak, crypto, nu, schoon, vrijgavePoort }) => {
  const { transactie, zoek, reden, bearer, afdruk, kopie, iso } = bak;

  const keur = (r, centen) => (reden(r) ? NIET : centen > r.maxCenten
    ? { status: 402, error: 'Boven het maximum van deze code (' + (r.maxCenten / 100).toFixed(2) + ' euro).' } : null);
  const metBon = (bron, zaak, bon) => (bon ? Object.values(bron).find(x => x && x.claim &&
    x.claim.bon === bon && x.claim.supplierCode === zaak) : null);

  /* Zonder code kan alleen een claim die er al is: die van deze bon. */
  async function claimen({ code, soort, supplierCode, centen, idem, idemVerplicht, genre, oms, bon }) {
    const idemHash = idem ? afdruk('kas-claim|' + soort + '|' + supplierCode + '|' + idem) : null;
    return transactie(bron => {
      const r = metBon(bron, supplierCode, bon) || zoek(bron, code);
      if (!r) return { fout: NIET };
      if (r.claim) {
        const zelfde = r.claim.supplierCode === supplierCode && r.claim.soort === soort &&
          ((!!bon && r.claim.bon === bon) || (!!idemHash && bearer.zelfdeHash(r.claim.idem_hash, idemHash)));
        if (r.stand !== 'claimend') return zelfde ? { klaar: kopie(r.uitkomst) } : { fout: gebruikt(r, supplierCode) };
        if (Date.parse(r.claim.lease_tot) > nu())
          return { fout: zelfde ? { status: 409, code: 'KASCODE_BEZIG',
            error: 'Deze betaling wordt nog verwerkt. Probeer het zo met dezelfde sleutel opnieuw.' } : gebruikt(r, supplierCode) };
        r.claim.lease_tot = iso(nu() + LEASE_MS);
        return { r: kopie(r), vreemd: !zelfde };
      }
      const fout = keur(r, centen);
      if (fout) return { fout };
      if (idemVerplicht && !idemHash) return { fout: { status: 400, code: 'IDEMPOTENTIESLEUTEL_VERPLICHT',
        error: 'Deze opdracht verplaatst geld en vraagt een idempotentiesleutel. Stuur een `idem` mee en gebruik bij een herhaling dezelfde waarde.',
        waarom: idemVerplicht } };
      /* DE VRIJGAVEPOORT, op dezelfde plek als in ../../lib/idem.js: na de
         herhaling en na een hervatting (hierboven, die gaan door), voor een
         NIEUWE claim. Dicht = de code blijft open en er is niets geboekt. */
      const dicht = vrijgavePoort ? vrijgavePoort.intern() : null;
      if (dicht) return { fout: dicht };
      bearer.gebruik(r.toegang);
      r.stand = 'claimend';
      r.claim = { id: 'KC' + crypto.randomBytes(8).toString('hex'), soort, supplierCode, centen,
        genre: genre || null, oms: schoon(oms, 120) || null, idem_hash: idemHash, bon: bon || null,
        lease_tot: iso(nu() + LEASE_MS), at: iso(), delen: null, bijgeladen: 0, terug: null };
      r.bijgewerkt_at = iso();
      return { r: kopie(r) };
    });
  }

  /* Werk aan de claim, alleen als hij nog van DEZE claim-id is. */
  const opClaim = (r, werk) => transactie(bron => {
    const x = bron[r.id];
    if (!x || !x.claim || x.claim.id !== r.claim.id || x.stand !== 'claimend') return null;
    const u = werk(x);
    x.bijgewerkt_at = iso();
    return u == null ? true : u;
  });
  /* Was een andere poging eerder klaar met deze claim, dan geldt haar uitkomst: er is een keer betaald. */
  const alKlaar = r => transactie(bron => { const x = bron[r.id];
    return x && x.claim && x.claim.id === r.claim.id && x.uitkomst ? Object.assign(kopie(x.uitkomst), { herhaald: true }) : null; });
  /* Een weigering: de code gaat terug naar het lid. */
  const geefVrij = r => opClaim(r, x => { x.stand = 'open'; x.claim = null; x.toegang.gebruik = 0; return true; });

  /* KIJKEN VERANDERT NIETS. `kijk`: wat zou claimen van deze code vinden, en van wie is zij? `vanBon`: de uitkomst van de
     betaling van deze bon, `{ bezig, van }` zolang die niet vaststaat, of `{}`: er is niets voor geboekt. */
  const kijk = ({ code, supplierCode, centen }) => transactie(bron => {
    const r = zoek(bron, code);
    return !r ? NIET : r.claim ? gebruikt(r, supplierCode) : keur(r, centen) || { ok: true, van: r.codenaam };
  });
  const vanBon = ({ supplierCode, bon }) => transactie(bron => {
    const r = metBon(bron, supplierCode, bon);
    return !r ? {} : r.stand === 'claimend' ? { bezig: true, van: r.codenaam } : kopie(r.uitkomst);
  });

  return { claimen, opClaim, alKlaar, geefVrij, kijk, vanBon };
};
Object.assign(module.exports, { LEASE_MS, NIET, gebruikt });
