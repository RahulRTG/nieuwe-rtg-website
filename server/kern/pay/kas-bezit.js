/* WIE DE CLAIM OP EEN KASCODE HEEFT (kern/pay/kas-bezit.js): elke overgang in EEN collectietransactie van ./kasbak.js.
   Wat er daarna met het geld gebeurt, staat in ./kas-claim.js.

   DE CLAIM WEET BIJ WELKE BON ZIJ HOORT, als de kassa dat erbij zegt (`bon`). Dan heeft "is deze verkoop betaald?" altijd
   een antwoord (`vanBon`), ook als het antwoord van de eerste poging verloren ging. En dan gaat het bonnummer voor de
   code: een bon die al een claim heeft, houdt die claim, in welke vorm of met welke nieuwe code de klant ook terugkomt.
   Zo wordt een bon nooit twee keer betaald.

   HET STUK WAAR ZIJ VOOR WAS. De winkelvloer legt haar bon vast voor het geld (../retail/afrekenen.js). De gewone kassa
   schrijft hem erna, met de rest van haar verzoek. Valt dat weg, dan is er betaald en staat er niets op de kassa. Daarom
   draagt de claim het stuk (de bon, en de posten van een rekening) tot het er staat: `verwerkt` haalt het eraf, binnen een
   verzoek in dezelfde vastlegging als de bon (../../db/metverzoek.js). Zolang het er nog aan hangt, begint er geen tweede
   betaling voor hetzelfde: dezelfde posten, of dezelfde klant met hetzelfde bedrag. Hoe het dan verder gaat, staat in
   ../kassa/betaalbon.js.

   BEGINT DE SERVER HET VERZOEK OPNIEUW (../../db/herkans.js), dan gaat het verder met zijn eigen claim: die kent het aan
   het id. Elke stap draagt daarvoor een sleutel.

   NOOIT OP NAAM VAN EEN ANDER, EN NOOIT ALSNOG VOOR IETS ANDERS (alleen aan de gewone kassa, die een `stuk` meegeeft).
   Het bonnummer van de gewone kassa volgt uit wat er op de bon staat, dus de volgende klant met dezelfde bestelling
   heeft hetzelfde nummer. Toont die een code die niet van hetzelfde lid is, of hing deze code nog aan een andere bon,
   dan gaat die eerdere betaling eerst haar eigen weg (`ZONDER_BON`; ../kassa/betaalbon.js loopt haar na): was er
   geboekt, dan krijgt zij haar eigen bon, en anders gaat de code terug. Daarna betaalt deze klant zelf. */
'use strict';
const { eenTel } = require('../../db/terugdraaien');

const LEASE_MS = 60000;
const NIET = { status: 404, error: 'Deze betaalcode is niet (meer) geldig.' };
const ZONDER_BON = { status: 409, code: 'KASCODE_ZONDER_BON', error: 'Hiervoor is al betaald, en de bon staat nog niet op de kassa.' };
const NET_BETAALD = { status: 409, code: 'KASCODE_BEZIG', error: 'Voor deze klant loopt al een betaling van precies dit bedrag, en de bon ' +
  'daarvan komt eraan. Probeer het over een minuut opnieuw; de klant betaalt niet twee keer.' };

module.exports = ({ bak, crypto, nu, schoon, vrijgavePoort }) => {
  const { transactie, zoek, reden, bearer, afdruk, kopie, iso, kaal } = bak;

  const keur = (r, centen) => (reden(r) ? NIET : centen > r.maxCenten
    ? { status: 402, error: 'Boven het maximum van deze code (' + (r.maxCenten / 100).toFixed(2) + ' euro).' } : null);
  const metBon = (bron, zaak, bon) => (bon ? Object.values(bron).find(x => x && x.claim &&
    x.claim.bon === bon && x.claim.supplierCode === zaak) : null);
  const metStuk = bron => Object.values(bron).filter(x => x && x.claim && x.claim.stuk);
  const voorHetzelfde = ({ stuk, supplierCode, centen }, codenaam) => ({ codenaam: wie, claim: c }) => c.supplierCode === supplierCode &&
    (stuk.posten ? (c.stuk.posten || []).some(p => stuk.posten.includes(p)) : !c.stuk.posten && wie === codenaam && c.centen === centen);

  /* Zonder code kan alleen een claim die er al is: die van deze bon. */
  async function claimen({ code, soort, supplierCode, centen, idem, idemVerplicht, genre, oms, bon, stuk }) {
    const idemHash = idem ? afdruk('kas-claim|' + soort + '|' + supplierCode + '|' + idem) : null;
    const wat = afdruk(['kas-claim', soort, supplierCode, bon || idem || kaal(code)].join('|'));
    const mijn = eenTel(bak, wat, () => 'KC' + crypto.randomBytes(8).toString('hex'));
    return transactie(bron => {
      const vanBon = metBon(bron, supplierCode, bon), vanCode = code ? zoek(bron, code) : null, r = vanBon || vanCode;
      if (!r) return { fout: NIET };
      if (stuk && vanBon && code && (vanCode || {}).codenaam !== vanBon.codenaam) return { fout: { ...ZONDER_BON, bon, ...(vanCode ? { waarom: 'ander-lid' } : {}) } };
      const al = stuk && !(r.claim && r.claim.bon === bon) && metStuk(bron).find(voorHetzelfde({ stuk, supplierCode, centen }, r.codenaam));
      if (al) return { fout: !stuk.posten && Date.parse(al.claim.lease_tot) > nu() ? NET_BETAALD : { ...ZONDER_BON, bon: al.claim.bon } };
      if (r.claim) {
        const eigen = r.claim.id === mijn;
        const zelfde = eigen || (r.claim.supplierCode === supplierCode && r.claim.soort === soort &&
          ((!!bon && r.claim.bon === bon) || (!!idemHash && bearer.zelfdeHash(r.claim.idem_hash, idemHash))));
        if (r.stand !== 'claimend') return zelfde ? { klaar: kopie(r.uitkomst), r: kopie(r), eigen } : { fout: NIET };
        if (!eigen && Date.parse(r.claim.lease_tot) > nu())
          return { fout: zelfde ? { status: 409, code: 'KASCODE_BEZIG',
            error: 'Deze betaling wordt nog verwerkt. Probeer het zo met dezelfde sleutel opnieuw.' } : NIET };
        if (stuk && !zelfde && r.claim.stuk && r.claim.supplierCode === supplierCode) return { fout: { ...ZONDER_BON, bon: r.claim.bon, waarom: 'andere-bon' } };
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
      r.claim = { id: mijn, soort, supplierCode, centen,
        genre: genre || null, oms: schoon(oms, 120) || null, idem_hash: idemHash, bon: bon || null, ...(stuk ? { stuk: kopie(stuk) } : {}),
        lease_tot: iso(nu() + LEASE_MS), at: iso(), delen: null, bijgeladen: 0, terug: null };
      r.bijgewerkt_at = iso();
      return { r: kopie(r) };
    }, { stap: 'kas-claim:' + wat });
  }

  /* Werk aan de claim, alleen als hij nog van DEZE claim-id is. `stap` zegt welke stap van de saga het is. */
  const opClaim = (r, stap, werk) => transactie(bron => {
    const x = bron[r.id];
    if (!x || !x.claim || x.claim.id !== r.claim.id || x.stand !== 'claimend') return null;
    const u = werk(x);
    x.bijgewerkt_at = iso();
    return u == null ? true : u;
  }, { stap: 'kas-' + stap + ':' + r.claim.id });
  /* Was een andere poging eerder klaar met deze claim, dan geldt haar uitkomst: er is een keer betaald. */
  const alKlaar = r => transactie(bron => { const x = bron[r.id];
    return x && x.claim && x.claim.id === r.claim.id && x.uitkomst ? Object.assign(kopie(x.uitkomst), { herhaald: true }) : null; });
  /* Een weigering: de code gaat terug naar het lid. */
  const geefVrij = r => opClaim(r, 'vrij', x => { x.stand = 'open'; x.claim = null; x.toegang.gebruik = 0; return true; });

  /* KIJKEN VERANDERT NIETS. `kijk`: wat zou claimen van deze code vinden, en van wie is zij? Is zij al gebruikt, dan
     hoort alleen de zaak waar dat was voor welke bon: daar toont de klant haar misschien in een andere vorm nog eens.
     `vanBon`: de uitkomst van de betaling van deze bon, `{ bezig, van }` zolang die niet vaststaat, of `{}`: er is niets
     voor geboekt. */
  const kijk = ({ supplierCode, code, centen }) => transactie(bron => {
    const r = zoek(bron, code), c = r && r.claim;
    if (c) return c.bon && c.supplierCode === supplierCode ? { ...NIET, bon: c.bon } : NIET;
    return r ? keur(r, centen) || { ok: true, van: r.codenaam } : NIET;
  });
  const vanBon = ({ supplierCode, bon }) => transactie(bron => {
    const r = metBon(bron, supplierCode, bon);
    return !r ? {} : r.stand === 'claimend' ? { bezig: true, van: r.codenaam } : kopie(r.uitkomst);
  });

  /* Welke betalingen wachten nog op hun bon? Uit de eigen stand: bijna altijd geen. `ouder`: minstens zo lang geleden. */
  const zonderBon = ({ supplierCode, ouder = 0 } = {}) => metStuk(bak.kijk())
    .filter(({ claim: c }) => (!supplierCode || c.supplierCode === supplierCode) && nu() - Date.parse(c.at) >= ouder)
    .map(({ claim: c }) => ({ supplierCode: c.supplierCode, bon: c.bon, posten: c.stuk.posten || [] }));
  /* Haalt het stuk van de betaling en geeft het terug, of null als er geen meer aan hangt. */
  const verwerkt = ({ supplierCode, bon }) => transactie(bron => {
    const r = metBon(bron, supplierCode, bon);
    if (!r || r.stand !== 'betaald' || !r.claim.stuk) return null;
    const stuk = kopie(r.claim.stuk);
    delete r.claim.stuk;
    r.bijgewerkt_at = iso();
    return stuk;
  }, { metVerzoek: true });

  return { claimen, opClaim, alKlaar, geefVrij, kijk, vanBon, zonderBon, verwerkt };
};
Object.assign(module.exports, { LEASE_MS, NIET });
