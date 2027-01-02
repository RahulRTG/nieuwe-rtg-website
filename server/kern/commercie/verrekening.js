/* WAT ER BELOOFD IS EN NIET BEWOOG.

   Drie lagen legden een verplichting vast met een bedrag en een status, en bij
   alle drie bleef het daarbij:

     het oude ledenvoordeel         "RTG legt bij"  -> status te_verrekenen
     kern/commercie/prijsmelding.js "het verschil wordt voor u rechtgezet"
                                    -> rechtgezetCenten, en verder niets
     kern/commercie/allocatie.js    "30% naar de RTFoundation"
                                    -> GERESERVEERD, en verder niets

   Dat was met opzet: die lagen horen geen grootboek te kennen (zie hun koppen).
   Maar een verplichting die nooit door iets wordt opgepakt, is een boekhouding
   met een wachtkamer waar niemand de deur van opent -- en dan is de belofte
   alsnog een zin op een scherm.

   DIT BESTAND IS DIE DEUR. Het kent de verplichtingen en krijgt een boekfunctie
   mee; het rekent zelf niets uit. Dat onderscheid is het punt: gaat het bedrag
   hier opnieuw door een formule, dan bestaan er twee antwoorden op "hoeveel".

   WIE ER BETAALT, per verplichting:

     partner:<zaak>      de ZAAK zet haar eigen prijsverschil recht bij het lid
                         (besluit van de eigenaar, 29 december 2026; zo staat het
                         ook in de partnervoorwaarden)
     rtg:sociaal         de sociale afdracht, tot de rail hem oppakt

   WAT DIT NIET DOET: geld het huis uit sturen. De sociale afdracht gaat naar een
   externe rekening en dat loopt via kern/fonds.js en de betaalopdracht -- daar
   hoort het, want alleen die laag weet hoe geld terugkomt als een rail hem
   weigert. Wat hier gebeurt is de stap ervoor: de verplichting BETAALBAAR maken
   zodra de bestemming bekend is. Zolang RTF_IBAN leeg is, gebeurt dat niet, en
   dan blijft de rij eerlijk op GERESERVEERD staan.

   EN HET BOEKT NOOIT TWEE KEER. Elke bron draagt zijn eigen stempel zodra hij is
   verrekend (`voordeelOpbouw.status`, `verrekenRef`, de allocatie-status); een
   ronde die twee keer draait, vindt de tweede keer niets. Dat is geen
   optimalisatie maar de enige bescherming: een ronde die per ongeluk twee keer
   loopt, zou anders twee keer betalen. */
'use strict';

/* Tijd komt uit de tijdmachine en niet van het besturingssysteem: alleen zo is
   "wat gebeurt er op 29 februari" een vraag die je kunt stellen (server/lib/klok.js).
   De injecteerbare `nu` blijft bestaan -- toetsen zetten hem -- maar de TERUGVAL
   is de klok en niet Date.now(). */
const klok = require('../../lib/klok');

const REK = { sociaal: 'rtg:sociaal' };

const { maakPrijsverrekening } = require('./prijsverrekening');
const { maakPrijscredit } = require('./prijscredit');
const { maakVerkoopcredit } = require('./verkoopcredit');
const { teruggeefRitten } = require('../mobiliteit/ritverkoop');
const { teruggeefVerblijven } = require('../thuis/geldvoorschot');
const { teruggeefRetouren } = require('../kassa/retourbon');

function maakVerrekening({ db, save, boekAsync, prijsmeldingen, allocatie, rekLid, rekPartner, teruggestort, facturatie, nu }) {
  const tijd = nu || klok.nu;
  const boek = typeof boekAsync === 'function' ? boekAsync : null;

  function orders() { return (db.data && db.data.orders) || []; }
  /* Wat een zaak via RTG verkocht: met een lid erbij, dus zonder kassa en deur. */
  const verkopenVia = code => Object.entries({ bestelling: 'orders', rit: 'rides', boeking: 'boekingen' })
    .flatMap(([soort, naam]) => ((db.data || {})[naam] || [])
      .filter(v => v && v.supplierCode === code && v.customerKey && !v.deur).map(v => ({ soort, v })));

  /* ---- 1. HET OUDE LEDENVOORDEEL: afsluiten, NIET betalen ----
     RTG legde dit bij op het moment van betalen (kern/pay/zaakbetaling.js,
     `payBijgelegdCenten`). Daarnaast bleef dezelfde korting hier als schuld
     staan; alleen omdat haar rekening leeg was, is er nooit dubbel betaald.
     Nieuwe rijen komen er niet: het voordeel is van de zaak en zit in de prijs
     (kern/ledenvoordeel.js). Staat de bijleg NIET op de bestelling, dan kijkt
     een mens ernaar; een ronde raadt niet wie er geld tegoed heeft. */
  function sluitLedenvoordeel() {
    let gesloten = 0, afgekeurd = 0, centen = 0;
    for (const o of orders()) {
      const v = o.voordeelOpbouw;
      if (!v || v.status !== 'te_verrekenen') continue;
      if ((o.payBijgelegdCenten || 0) >= v.rtgLegtBijCenten) {
        Object.assign(v, { status: 'verrekend', verrekendOp: tijd(), waarmee: 'bij de betaling bijgelegd' });
        gesloten++; centen += v.rtgLegtBijCenten;
      } else {
        Object.assign(v, { status: 'afgekeurd', bezwaar: 'er staat geen bijleg op deze betaling' });
        afgekeurd++;
      }
    }
    if (gesloten || afgekeurd) save();
    return { ok: true, gesloten, afgekeurd, centen };
  }

  const facturen = () => db.data.facturen || [];
  const terug = maakVerkoopcredit({ facturen, save, facturatie, tijd,
    verkopen: () => ['orders', 'rides', 'boekingen'].flatMap(naam => db.data[naam] || []).concat(teruggeefRitten(db.data.mobOpdrachten), teruggeefVerblijven(db.data.thuisBoekingen), teruggeefRetouren(db.data.posSales)) });
  const verkoopVan = m => (verkopenVia(m.supplierCode).find(x => x.v.ref === m.ref) || {}).v;

  /* ---- 2. DE PRIJSGARANTIE: de zaak betaalt het verschil aan het lid ---- */
  const garantie = maakPrijsverrekening({ prijsmeldingen, save, boek, rekLid, rekPartner, teruggestort, tijd, verkoopVan });
  const credit = maakPrijscredit({ facturen, save, prijsmeldingen, facturatie, verkoopVan, tijd });

  /* ---- 3. DE SOCIALE AFDRACHT: betaalbaar maken zodra de bestemming er is ----
     Geen uitbetaling: die loopt via kern/fonds.js en de betaalopdracht, want
     alleen die laag weet hoe geld terugkomt als een rail hem weigert. Wat hier
     gebeurt is de stap ervoor.

     Zonder bestemming gebeurt er NIETS, en dat is het eerlijke gedrag: zolang
     RTF_IBAN leeg is blijft de rij op GERESERVEERD staan, en dat is precies wat
     de claim ook zegt. */
  function maakSociaalBetaalbaar({ lokaal, foundation, maxPerRonde = 200 } = {}) {
    if (!allocatie) return { ok: false, error: 'geen allocatie' };
    if (!lokaal && !foundation)
      return { ok: true, geprobeerd: 0, gelukt: 0, reden: 'geen bestemming bekend' };
    const open = allocatie.lijst({ status: 'GERESERVEERD' }).slice(0, maxPerRonde);
    let gelukt = 0, centen = 0;
    for (const a of open) {
      const r = allocatie.maakBetaalbaar(a, { lokaal, foundation });
      if (r && r.ok) { gelukt++; centen += a.centen; }
    }
    return { ok: true, geprobeerd: open.length, gelukt, centen };
  }

  /* Wat er nog op de plank ligt. Dit is het getal dat er niet was: drie
     verplichtingen die wel bestonden en die niemand optelde. */
  function openstaand() {
    const voordeel = orders().filter(o => o.voordeelOpbouw && o.voordeelOpbouw.status === 'te_verrekenen');
    const afgekeurd = orders().filter(o => o.voordeelOpbouw && o.voordeelOpbouw.status === 'afgekeurd');
    const wachtend = garantie.open();
    const soc = allocatie ? allocatie.stand() : { openCenten: 0 };
    return {
      ledenvoordeel: { aantal: voordeel.length,
        centen: voordeel.reduce((s, o) => s + o.voordeelOpbouw.rtgLegtBijCenten, 0) },
      afgekeurd: { aantal: afgekeurd.length,
        centen: afgekeurd.reduce((s, o) => s + (o.voordeelOpbouw.rtgLegtBijCenten || 0), 0) },
      prijsgarantie: { aantal: wachtend.length,
        centen: wachtend.reduce((s, m) => s + (m.rechtgezetCenten || 0), 0) },
      sociaal: { centen: soc.openCenten || 0 },
      zonderCreditnota: terug.zonderCreditnota()
    };
  }

  return { REK, sluitLedenvoordeel, verrekenPrijsgarantie: garantie.verreken, crediteerPrijsverschil: credit.crediteer,
    crediteerTerugbetaald: terug.crediteer, maakSociaalBetaalbaar, openstaand, verkopenVia };
}

module.exports = { maakVerrekening, REK };
