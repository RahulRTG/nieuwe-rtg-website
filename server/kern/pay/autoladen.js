/* Automatische dekking van een wallettekort via bank of kaart.
   Behoudt plafond, idempotentiesleutel en de late koppeling met de bank. */
'use strict';
module.exports = ({ saldoVan, rekLid, plafondFout, OPLAAD_MIN, AUTOLAAD_STAP, laadOp }) => {
  let bankDekking = null;
  function koppelBank(dekking) { bankDekking = typeof dekking === 'function' ? dekking : null; }

  /* Het hart van "EEN knop": is er te weinig saldo, dan laadt de wallet zelf
     bij en betaalt door. Eerst via de eigen bank (exact het tekort), anders
     via de kaart-naad (afgerond op tientjes). Het lid merkt er niets van
     behalve een regel "bijgeladen" in het overzicht. */
  async function zorgSaldo({ codenaam, centen, idem }) {
    const tekort = Math.round(centen) - saldoVan(rekLid(codenaam));
    if (tekort <= 0) return { ok: true, bijgeladen: 0 };
    if (bankDekking) {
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
    const bedrag = plafondFout(rekLid(codenaam), stap) ? Math.max(tekort, OPLAAD_MIN) : stap;
    /* Zonder sleutel van boven is dit een STAP: de handeling die hierom vroeg
       draagt de idempotentie. Afweging voluit: ../bank/walletbrug.js. */
    const r = await laadOp({ codenaam, centen: bedrag, oms: 'Automatisch bijgeladen',
      idem: idem ? idem + ':autolaad' : null, interneStap: !idem });
    if (r.error) return r;
    return { ok: true, bijgeladen: bedrag, via: 'kaart' };
  }
  return { zorgSaldo, koppelBank };
};
