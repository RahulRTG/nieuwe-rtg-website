/* Automatische dekking van een wallettekort via bank of kaart.
   Behoudt plafond, idempotentiesleutel en de late koppeling met de bank. */
'use strict';
const { naStap } = require('../../db/vroegestap');
const nietBekend = () => null;

module.exports = ({ saldoVan, rekLid, plafondFout, OPLAAD_MIN, MAX_CENTEN = Infinity, AUTOLAAD_STAP, laadOp, gestart = nietBekend, geldModus }) => {
  let bankDekking = null;
  function koppelBank(dekking) { bankDekking = typeof dekking === 'function' ? dekking : null; }

  /* Het hart van "EEN knop": is er te weinig saldo, dan laadt de wallet zelf
     bij en betaalt door. Eerst via de eigen bank (exact het tekort), anders
     via de kaart-naad (afgerond op tientjes). Het lid merkt er niets van
     behalve een regel "bijgeladen" in het overzicht. */
  async function zorgSaldo({ codenaam, centen, idem }) {
    const tekort = Math.round(centen) - saldoVan(rekLid(codenaam));
    if (tekort <= 0) return { ok: true, bijgeladen: await alBijgeladen({ codenaam, idem }) };
    /* Een sleutel, een oplading: ligt die van deze handeling al bij de bank, dan gaat het om DAT bedrag, ook als het
       tekort intussen anders is. Een ander bedrag onder dezelfde sleutel weigert de betaalwaarheid. */
    const al = gestart(codenaam, stapSleutel(idem));
    if (bankDekking && !al) {
      /* De sleutel gaat MEE: anders weigert de geldgrens de dekking en slikt deze
         catch dat op -- zo kreeg een lid `bijgeladen: 0` zonder uitleg. */
      try { const b = await bankDekking({ codenaam, centen: tekort, idem }); if (b && b.ok) return { ok: true, bijgeladen: tekort, via: 'bank' }; }
      catch (e) { /* de bank kon niet dekken: gewoon door naar de kaart */ }
    }
    /* Afronden op tientjes is comfort, het plafond is een grens -- dus als de
       afronding er niet meer bij past, laden we exact het tekort. Dat past
       altijd: het tekort brengt de wallet op het bedrag van de boeking zelf, en
       een boeking is nooit groter dan MAX_CENTEN, dat onder het plafond ligt.
       Zonder deze regel zou een lid met een bijna volle wallet niets meer kunnen
       betalen -- de duurste manier om een plafond te ontdekken. */
    const stap = Math.ceil(tekort / AUTOLAAD_STAP) * AUTOLAAD_STAP;
    const bedrag = al ? al.centen : plafondFout(rekLid(codenaam), stap) ? Math.max(tekort, OPLAAD_MIN) : stap;
    /* Zonder sleutel van boven is dit een STAP: de handeling die hierom vroeg
       draagt de idempotentie. Afweging voluit: ../bank/walletbrug.js. */
    const r = await laadOp({ codenaam, centen: bedrag, oms: 'Automatisch bijgeladen',
      idem: stapSleutel(idem), interneStap: !idem });
    if (r.error) return r;
    return { ok: true, bijgeladen: bedrag, via: 'kaart' };
  }
  const stapSleutel = idem => (idem ? idem + ':autolaad' : null);

  /* LAADDE DE VORIGE RONDE VAN DIT VERZOEK AL BIJ? Zij botste daarna, en de server begon zelf opnieuw
     (../../db/herkans.js). Dan staat dat geld er al en hoort het lid dat alsnog. De oplading wordt meteen helemaal
     afgerond: dezelfde sleutel, dus er gaat niets dubbel. Geeft het bijgeladen bedrag, of 0. Alleen dan: verder
     hoeft een betaling uit het saldo de betalingen niet te lezen. */
  async function alBijgeladen({ codenaam, idem }) {
    const al = naStap() && gestart(codenaam, stapSleutel(idem));
    if (!al) return 0;
    const klaar = al.afgehandeldAt || (await laadOp({ codenaam, centen: al.centen, oms: 'Automatisch bijgeladen', idem: stapSleutel(idem) })).ok;
    return klaar ? al.centen : 0;
  }

  /* VOOR EEN BUNDEL: meer betalingen in een verzoek (een zorgpakket gaat naar twee zaken). Bijladen legt meteen vast,
     en neemt mee wat dit verzoek al in de wallet had geboekt. Laadde de tweede betaling bij, dan stond de eerste dus
     vast terwijl haar administratie met het verzoek nog kon sneuvelen, en betaalde een herhaling haar nog eens. Dus
     eerst de hele bundel dekken, en dan pas boeken. In motorstand draagt elke boeking zelf een sleutel (./boeking.js)
     en blijft de volgorde van ./dekking.js staan. Is de bundel te groot voor een oplading of voor de wallet, dan
     laadt elke betaling voor zichzelf bij; na een botsing begint de server dan niet zelf opnieuw (../../db/vroegestap.js). */
  async function dekVooraf(vraag) {
    const rek = rekLid(vraag.codenaam), tekort = Math.round(vraag.centen) - saldoVan(rek);
    if (geldModus === 'motor' || tekort > MAX_CENTEN || plafondFout(rek, tekort)) return { ok: true, bijgeladen: 0 };
    return zorgSaldo(vraag);
  }

  return { zorgSaldo, dekVooraf, alBijgeladen, koppelBank };
};
