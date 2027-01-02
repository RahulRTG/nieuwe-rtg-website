/* RTG Pay, het oplaaddeel: geld de wallet in. Opladen via de betaal-naad
   (Apple Pay/kaart), de eigen bank als eerste dekking bij een tekort, het
   automatische bijladen achter "EEN knop" (zorgSaldo), en de herstart-
   reconcile in motor-modus. De grootboekregels zelf staan in ./index.js;
   dit deel krijgt de guard (boekAsync) en de helpers mee en verandert
   NIETS aan de boekingsregels. */
function maakOpladen(basis) {
  const { betaal, metIdem, boekAsync, rekLid, saldoVan, nu, d, save, vrijgavePoort,
    motorklant, geldModus, keyVanCodenaam, plafondFout, betaalWaarheid, reserveerSleutel, boekBekend,
    OPLAAD_MIN, MAX_CENTEN, AUTOLAAD_STAP } = basis;
  const { randomUUID } = require('crypto');
  const { eenTel } = require('../../db/terugdraaien');
  const stand = require('./oplaadstand');
  const { maakSleutel } = require('../../db/economische-identiteit');

  const actorVan = codenaam => 'pay:' + codenaam, sleutelVan = (codenaam, idem) => 'pay-oplaad:' + codenaam + ':' + idem;
  /* De oplading die onder deze sleutel al bij de bank ligt, of null: een herhaling na een botsing of een crash. */
  function gestart(codenaam, idem) {
    const r = idem && betaalWaarheid && betaalWaarheid.opSleutel ? betaalWaarheid.opSleutel(actorVan(codenaam), sleutelVan(codenaam, idem)) : null;
    return r && r.providerId ? r : null;
  }

  /* ---------- opladen (Apple Pay / kaart via de betaal-naad) ---------- */
  async function laadOp({ codenaam, centen, idem, oms, userId, interneStap }) {
    const c = Math.round(Number(centen));
    if (!Number.isFinite(c) || c < OPLAAD_MIN || c > MAX_CENTEN) return { status: 400, error: 'Opladen kan van 1 tot 5000 euro.' };
    /* HET PLAFOND VALT HIER, EN NIET PAS BIJ DE BOEKING.

       Verderop wordt eerst de KAART BELAST en pas daarna bijgeschreven. Zou het
       walletplafond alleen in boekAsync staan, dan is de volgorde: geld van de
       kaart af, en dan een 409 omdat het er niet meer bij past -- afgeschreven
       zonder bijgeschreven, precies de fout die de kop van oplaadAfronden
       hieronder beschrijft voor de webhook. Een grens die je pas na de kassa
       ontdekt, is geen grens maar een schadepost. Ligt DEZE oplading al bij de
       bank, dan is die vraag beantwoord, en kan haar geld al in het saldo zitten. */
    const vol = !gestart(codenaam, idem) && plafondFout(rekLid(codenaam), c);
    if (vol) return vol;
    // `interneStap`: stap binnen een andere handeling (zie zorgSaldo), nooit van buiten.
    return metIdem(idem ? 'oplaad:' + codenaam + ':' + idem : null, 'oplaad|' + codenaam + '|' + c, async () => {
      /* VIA DE BETAALWAARHEID (MONEY-012); waarom, staat in ./oplaadwaarheid.js.
         Zonder `idem` krijgt de poging een eigen sleutel: een tweede tik is dan
         een tweede betaling, maar een verloren antwoord raakt niet meer zoek.
         Begint de server het verzoek zelf opnieuw, dan is dat dezelfde poging.
         `opnieuw`: een bestelling houdt haar sleutel. Weigerde de bank haar
         bijlading een keer, dan mag het lid het met dezelfde knop nog eens
         proberen; zonder dit kreeg hij die eerste weigering voor altijd terug. */
      if (!betaalWaarheid) return { status: 503, error: 'De betaalwaarheid is niet aangesloten; er is niets afgeschreven.' };
      let w;
      try {
        w = betaalWaarheid.maak({ actor: actorVan(codenaam), soort: 'pay-oplaad', bronRef: codenaam, opnieuw: true,
          idem: sleutelVan(codenaam, idem ? String(idem) : eenTel(gestart, codenaam, () => 'los:' + randomUUID())),
          centen: c, valuta: 'eur', context: { codenaam, userId: userId || null, oms: oms || 'Opladen' } });
      } catch (e) { return { status: 409, error: e.message }; }
      /* een lopende oplading is niet onbekend, en geweigerd is AF: ./oplaadstand.js */
      const alGestart = !!w.providerId;
      let uit;
      try { uit = await betaalWaarheid.begin(w.id, { omschrijving: oms || 'RTG Pay opladen' }); }
      catch (e) { return stand.naFout(betaalWaarheid.van(w.id), e, alGestart, w.id); }
      const r = betaalWaarheid.van(w.id);
      if (r && r.afgehandeldAt) return { ok: true, saldo: saldoVan(rekLid(codenaam)), geladen: c, betalingId: w.id };
      return { status: 402, error: stand.zinNa(r && r.status), betalingId: w.id,
        betaalStatus: (r && r.providerStatus) || (uit && uit.betaling && uit.betaling.status) || null };
    /* `poort`: opladen is een eigen capability (geld.opwaarderen) naast het
       interne saldo dat de idem-laag al vraagt -- ook als STAP binnen een andere
       handeling, want dan gaat er evengoed geld van een kaart. De bijschrijving
       van een oplading die al bevestigd is (oplaadAfronden hieronder) komt hier
       niet langs en loopt dus door tijdens een noodstop. */
    }, Object.assign({ poort: vrijgavePoort ? vrijgavePoort.opwaarderen : undefined },
      interneStap ? {} : { geld: 'laadt de wallet op, met transactiekosten op dat moment' }));
  }

  /* HET BIJSCHRIJVEN ZELF, als eigen functie -- want het gebeurt op TWEE
     momenten: meteen (de aanbieder bevestigt direct) en later (de webhook
     bevestigt, kern/settlement.js). Die tweede weg bestond niet en daar ging
     het geld verloren. Een tweede boekingsregel ernaast zou hetzelfde soort
     fout zijn: twee bronnen die ooit uit de pas lopen. Dus een. */
  /* EEN KEER PER BETALING: de sleutel komt hier uit het betaling-id (`ref`),
     dat beide wegen hierheen dragen (./oplaadwaarheid.js en kern/settlement.js).
     Een herhaling van welke kant ook landt op dezelfde sleutel. Geen id: geen
     boeking, want dan is er niets om een herhaling aan te herkennen. */
  async function oplaadAfronden({ codenaam, centen, oms, ref }) {
    const c = Math.round(Number(centen));
    if (!Number.isFinite(c) || c <= 0) return { status: 400, error: 'Geen geldig bedrag om bij te schrijven.' };
    if (ref == null || String(ref) === '')
      return { status: 400, error: 'Een oplading wordt alleen bijgeschreven op het id van haar betaling.' };
    const b = await boekAsync({ van: 'extern:oplaad', naar: rekLid(codenaam), centen: c, soort: 'oplaad', oms: oms || 'Opladen', ref,
      economischeSleutel: maakSleutel('pay-oplaad', [String(ref)]) });
    if (b.error) return b;
    /* DE TRANSACTIEKOSTEN, op het OPLAADMOMENT. Dat is niet toevallig de plek:
       WAARDE.md par. 1 zegt het al met zoveel woorden -- transactiekosten
       verdwijnen niet, ze verhuizen naar het moment dat er geld van buiten
       binnenkomt, en dat is hier. Wat een lid daarna met zijn saldo doet, kost de
       betaalpartner niets meer.

       Pas gemeld NA de boeking: een mislukte oplading heeft ons geen
       transactiekosten gekost, en een teller die vooraf staat, telt precies de
       gevallen mee die niet gebeurd zijn. Een herhaling boekte niets en telt niet. */
    if (typeof meetTransactie === 'function' && !b.herhaald) {
      try { await meetTransactie({ codenaam, centen: c, ref }); } catch (e) {}
    }
    return { ok: true, saldo: saldoVan(rekLid(codenaam)), geladen: c };
  }

  // de enige bijschrijving van een bevestigde oplading, precies een keer: ./oplaadwaarheid.js
  const staatInBoeken = (ref) => (d().payBoekingen || []).some(b => b && b.soort === 'oplaad' && b.ref === ref);
  require('./oplaadwaarheid')({ betaalWaarheid, oplaadAfronden, staatInBoeken, nu,
    alGeboekt: w => (staatInBoeken(w.id) ? { ok: true } : boekBekend({ van: 'extern:oplaad', naar: rekLid(w.context.codenaam), centen: w.centen,
      soort: 'oplaad', ref: w.id, economischeSleutel: maakSleutel('pay-oplaad', [w.id]) })) });

  /* De kostprijslaag hangt hier LAAT aan: kern/kosten wordt na kern/pay gebouwd,
     en pay hoeft niets van de kosten te weten om te bestaan (zelfde draadje als
     koppelBank hierboven). Zonder koppeling wordt er niets gemeld, en dat is
     beter dan een oplading die omvalt op een boekhouding. */
  let meetTransactie = null;
  function koppelKosten(fn) { meetTransactie = typeof fn === 'function' ? fn : null; }

  /* De eigen bank als eerste dekking: is de RTG Bank live en heeft het lid
     daar een betaalrekening met ruimte, dan komt een saldotekort DAAR vandaan
     (eigen rails) in plaats van via de kaart-naad. De koppeling komt na het
     opstarten binnen (de bank bouwt op pay, dus late binding). */

  /* De herstart-reconcile in motorstand: ./reconcile.js. */
  const reconcileVanMotor = require('./reconcile')({ geldModus, motorklant, d, save });

  const { zorgSaldo, dekVooraf, alBijgeladen, koppelBank } = require("./autoladen")({ saldoVan, rekLid, plafondFout, OPLAAD_MIN, MAX_CENTEN, AUTOLAAD_STAP, laadOp, gestart, geldModus });

  /* De gids let niet op hoofdletters, een rekening wel. Wie boekt op wat er is GETYPT, zet geld
     op een rekening van niemand. Daarom komt hier de naam uit de gids terug, of null. */
  async function lidNaam(getypt) {
    try { const t = await keyVanCodenaam(getypt); return t ? t.codename || getypt : null; } catch (e) { return null; }
  }

  // eerst boeken, bij een tekort bijladen en met dezelfde sleutel opnieuw: ./dekking.js
  const betaalMetDekking = require('./dekking')({ boekAsync, zorgSaldo, dekVooraf, alBijgeladen, reserveerSleutel });
  return { laadOp, oplaadAfronden, koppelBank, koppelKosten, reconcileVanMotor, zorgSaldo, betaalMetDekking, lidNaam };
}

module.exports = { maakOpladen };
